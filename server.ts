import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AgentId } from './src/types/internpilot.ts';
import { getSafeProviderFailureMetadata } from './server/diagnostics.ts';
import { validateAnalysisInputs } from './src/utils/validation.ts';
import {
  type StructuredLLMGenerator,
  createGeminiStructuredGenerator,
  runInternPilotPipeline,
  resolveGeminiCredentialPools,
  getConfiguredModelName,
  normalizeCommunicationTone,
} from './server/agents/orchestrator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppConfigOptions {
  maxRequestsPerWindow?: number;
  rateWindowMs?: number;
  maxTrackedClients?: number;
  maxConcurrentAnalyses?: number;
  requestTimeoutMs?: number;
  trustedOrigins?: string[];
  productionMode?: boolean;
  trustProxyHops?: number;
  customGeneratorFactory?: () => StructuredLLMGenerator;
  verifyAccessToken?: (token: string) => Promise<{ userId: string } | null>;
}

export function resolveTrustProxyHops(options: AppConfigOptions = {}): number {
  if (typeof options.trustProxyHops === 'number' && Number.isFinite(options.trustProxyHops)) {
    const floored = Math.floor(options.trustProxyHops);
    return floored > 0 ? floored : 0;
  }
  const rawEnv = (process.env.TRUST_PROXY_HOPS || '').trim();
  if (!rawEnv) return 0;
  // Fail closed: do not let parseInt silently accept values such as "1abc" or "1.5".
  if (!/^\d+$/.test(rawEnv)) return 0;
  const parsed = Number(rawEnv);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return 0;
  return parsed;
}

/**
 * Sanitizes outgoing error messages so API keys, tokens, or stack traces
 * are never leaked to clients or logs.
 */
export function sanitizeErrorMessage(rawMessage: string): { userMessage: string; code: string; status: number } {
  const raw = rawMessage || 'Internal analysis error.';
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      userMessage: 'GEMINI_API_KEY is not configured. Please check or select your API key in the Settings > Secrets panel.',
      code: 'API_KEY_MISSING',
      status: 503,
    };
  }

  const scrubbed = raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/(?:api[_-]?key|token|secret)[=:\s]+[^\s&"']+/gi, '[REDACTED_CREDENTIAL]');

  if (
    /not found|NOT_FOUND|\b404\b|does not exist/i.test(scrubbed)
  ) {
    return {
      userMessage: `Configured Gemini model (${getConfiguredModelName()}) was not found or is unavailable. Please verify GEMINI_MODEL.`,
      code: 'MODEL_UNAVAILABLE',
      status: 503,
    };
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|\b403\b/i.test(scrubbed)) {
    return {
      userMessage:
        'Gemini API authentication failed. Please verify or select a valid API key in the Settings > Secrets panel.',
      code: 'AUTH_ERROR',
      status: 503,
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(scrubbed)) {
    return {
      userMessage:
        "Gemini temporarily rejected this request with a rate-limit or quota response (429). Wait before retrying, then check the selected project's usage and model limits in Google AI Studio: https://aistudio.google.com/rate-limit. Multiple API keys from the same project share its limits.",
      code: 'QUOTA_EXCEEDED',
      status: 429,
    };
  }
  if (/\b(?:500|502|503|504)\b|UNAVAILABLE|SERVICE_UNAVAILABLE/i.test(scrubbed)) {
    return {
      userMessage: 'The AI service is temporarily unavailable. Your entries have not been changed; please retry in a moment.',
      code: 'PROVIDER_UNAVAILABLE',
      status: 503,
    };
  }
  if (/timed out/i.test(scrubbed)) {
    return {
      userMessage: 'Analysis request timed out. Please retry.',
      code: 'REQUEST_TIMEOUT',
      status: 504,
    };
  }
  if (/cancelled by client/i.test(scrubbed)) {
    return {
      userMessage: 'Analysis request was cancelled.',
      code: 'REQUEST_CANCELLED',
      status: 499,
    };
  }

  // Unknown upstream errors may contain prompt fragments, CV/JD excerpts, provider
  // diagnostics, or credentials that do not match known token formats. Never echo
  // arbitrary provider text to the browser; keep the public response deliberately generic.
  return {
    userMessage: 'Analysis could not be completed due to an unexpected server or provider error. Please retry.',
    code: 'ANALYSIS_ERROR',
    status: 500,
  };
}

/**
 * Parses and validates a strict RFC 6454 serialized HTTP Origin value.
 * - Rejects leading, trailing, or internal whitespace instead of silently trimming/normalizing it.
 * - Rejects empty values, "null", non-HTTP/HTTPS schemes, credentials (user:pass@),
 *   paths (including trailing slash), query strings (?x=1), fragments (#frag), and invalid ports.
 * - Preserves IPv6 literal hosts (e.g. "http://[::1]:3000") and default-port equivalence.
 * - Returns the canonical complete origin including scheme, lowercase hostname, and effective port
 *   (e.g., "https://trusted.example:443" or "http://localhost:3000"), or null if malformed.
 */
export function parseStrictSerializedOrigin(rawOrigin: string): {
  canonicalOrigin: string;
  protocol: 'http:' | 'https:';
  hostname: string;
  effectivePort: number;
} | null {
  if (typeof rawOrigin !== 'string' || rawOrigin.length === 0) return null;
  // Reject any leading, trailing, or internal whitespace (spaces, tabs, newlines)
  if (/\s/.test(rawOrigin)) return null;
  if (rawOrigin.toLowerCase() === 'null') return null;

  // A valid serialized ASCII Origin is strictly: scheme "://" host [ ":" port ]
  // It must NEVER contain credentials (@), path (/ after ://), query (?), fragment (#), or whitespace.
  const structuralMatch = /^(https?):\/\/([^/?#@\s]+)$/i.exec(rawOrigin);
  if (!structuralMatch) {
    return null;
  }

  const authority = structuralMatch[2];
  // Reject empty authority, leading colon, or trailing colon (e.g., "https://trusted.example:")
  if (!authority || authority.startsWith(':') || authority.endsWith(':')) {
    return null;
  }

  let hostPart = authority;
  const closeBracketIdx = authority.lastIndexOf(']');
  if (authority.startsWith('[')) {
    // IPv6 literal authority: must close with ']' either at end of authority or immediately before ':port'
    if (closeBracketIdx <= 1) {
      return null;
    }
    if (closeBracketIdx !== authority.length - 1 && authority[closeBracketIdx + 1] !== ':') {
      return null;
    }
    hostPart = authority.slice(0, closeBracketIdx + 1);
  } else {
    if (closeBracketIdx !== -1 || authority.includes('[')) {
      return null;
    }
    const firstColon = authority.indexOf(':');
    const lastColon = authority.lastIndexOf(':');
    if (firstColon !== lastColon) {
      // Multiple colons in a non-bracketed host are invalid
      return null;
    }
    hostPart = firstColon === -1 ? authority : authority.slice(0, firstColon);
    if (!hostPart || hostPart.startsWith('.') || hostPart.endsWith('.') || hostPart.includes('..')) {
      return null;
    }
  }

  // If an explicit port is present after hostname or IPv6 literal, validate integer 1..65535 without leading zeros
  const colonIdx = authority.lastIndexOf(':');
  if (colonIdx > closeBracketIdx) {
    const portStr = authority.slice(colonIdx + 1);
    if (!/^[1-9]\d{0,4}$/.test(portStr)) {
      return null;
    }
    const portNum = Number(portStr);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(rawOrigin);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  if (parsed.pathname !== '/' || parsed.search !== '' || parsed.hash !== '') {
    return null;
  }
  // Ensure WHATWG URL parsing did not silently alter or normalize an invalid host syntax
  if (parsed.hostname.toLowerCase() !== hostPart.toLowerCase()) {
    return null;
  }

  const effectivePort = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
  const hostname = parsed.hostname.toLowerCase();
  const protocol = parsed.protocol.toLowerCase() as 'http:' | 'https:';

  return {
    canonicalOrigin: `${protocol}//${hostname}:${effectivePort}`,
    protocol,
    hostname,
    effectivePort,
  };
}

/**
 * Validates that a Content-Type header is strictly "application/json"
 * with optional well-formed RFC 9110 parameters (such as "charset=utf-8").
 * Rejects substring matches like "application/jsonp", "text/plain", missing headers, or malformed parameters.
 */
export function isValidJsonContentType(rawContentType: string | undefined): boolean {
  if (typeof rawContentType !== 'string') return false;
  const trimmed = rawContentType.trim();
  if (!trimmed) return false;

  const segments = trimmed.split(';');
  const essence = segments[0].trim().toLowerCase();
  if (essence !== 'application/json') {
    return false;
  }

  for (let i = 1; i < segments.length; i++) {
    const param = segments[i].trim();
    if (!param) {
      // Dangling semicolon or empty parameter segment
      return false;
    }
    const paramMatch = /^([a-z0-9!#$%&'*+.^_`|~-]+)=(?:([a-z0-9!#$%&'*+.^_`|~-]+)|"([^"\\]*)")$/i.exec(param);
    if (!paramMatch) {
      return false;
    }
    const paramName = paramMatch[1].toLowerCase();
    const paramValue = (paramMatch[2] ?? paramMatch[3] ?? '').toLowerCase();
    if (paramName === 'charset' && paramValue !== 'utf-8' && paramValue !== 'utf8') {
      return false;
    }
  }

  return true;
}

/**
 * Builds the normalized set of explicitly configured trusted origins (scheme + hostname + effective port)
 * from options and documented environment variables ("TRUSTED_ORIGINS", "APP_URL", "SHARED_APP_URL").
 * - Uses parseStrictSerializedOrigin() as the ONLY parser for configured trusted origins.
 * - Does not trim or fall back to permissive new URL() parsing, so a configured URL containing
 *   whitespace, credentials, paths, query strings, or fragments is rejected rather than broadened into a trusted origin.
 * - Never trusts wildcard suffixes (e.g., *.run.app or *.google.com) or attacker-controlled Host headers.
 */
export function buildConfiguredTrustedOrigins(options: AppConfigOptions): Set<string> {
  const rawList: string[] = [];
  if (options.trustedOrigins !== undefined) {
    rawList.push(...options.trustedOrigins);
  } else {
    if (process.env.TRUSTED_ORIGINS) {
      rawList.push(...process.env.TRUSTED_ORIGINS.split(','));
    }
    if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
      const appUrl = process.env.APP_URL;
      const parsedAppOrigin = parseStrictSerializedOrigin(appUrl);
      if (parsedAppOrigin) {
        rawList.push(appUrl);
        if (!process.env.SHARED_APP_URL && appUrl.startsWith('https://ais-dev-')) {
          rawList.push(appUrl.replace('https://ais-dev-', 'https://ais-pre-'));
        }
      }
    }
    if (process.env.SHARED_APP_URL && process.env.SHARED_APP_URL !== 'MY_SHARED_APP_URL') {
      rawList.push(process.env.SHARED_APP_URL);
    }
  }

  const trustedSet = new Set<string>();
  for (const item of rawList) {
    if (!item) continue;
    const strictParsed = parseStrictSerializedOrigin(item);
    if (strictParsed) {
      trustedSet.add(strictParsed.canonicalOrigin);
    }
  }
  return trustedSet;
}

/**
 * Strictly validates the Origin header on /api/* requests:
 * - State-changing requests (POST/PUT/PATCH/DELETE) require a non-empty, well-formed serialized Origin header.
 * - Rejects missing, "null", non-HTTP(S), or malformed Origin headers containing credentials, paths, queries, or fragments.
 * - Compares complete canonical origin (scheme + hostname + effective port).
 * - Never trusts attacker-controlled Host headers, forwarded headers, or wildcard domain suffixes.
 * - Trusts only explicitly configured origins (or local loopback in non-production mode).
 */
export function validateRequestOrigin(
  req: Request,
  trustedOrigins: Set<string>,
  isProduction: boolean
): { valid: boolean; reason?: 'MISSING_ORIGIN' | 'MALFORMED_ORIGIN' | 'UNTRUSTED_ORIGIN' } {
  const isStateChanging = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
  const rawOrigin = req.headers.origin;

  if (rawOrigin === undefined) {
    if (isStateChanging) {
      return { valid: false, reason: 'MISSING_ORIGIN' };
    }
    return { valid: true };
  }

  if (typeof rawOrigin !== 'string') {
    return { valid: false, reason: 'MALFORMED_ORIGIN' };
  }

  const parsedOrigin = parseStrictSerializedOrigin(rawOrigin);
  if (!parsedOrigin) {
    return { valid: false, reason: 'MALFORMED_ORIGIN' };
  }

  if (trustedOrigins.has(parsedOrigin.canonicalOrigin)) {
    return { valid: true };
  }

  // In non-production development only, allow local loopback origins
  if (
    !isProduction &&
    (parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1' ||
      parsedOrigin.hostname === '0.0.0.0')
  ) {
    return { valid: true };
  }

  return { valid: false, reason: 'UNTRUSTED_ORIGIN' };
}

async function verifySupabaseAccessToken(token: string): Promise<{ userId: string } | null> {
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();

  if (!url || !key) {
    throw new Error('SUPABASE_AUTH_NOT_CONFIGURED');
  }

  // Create a stateless server client for this verification; never share user sessions.
  const supabase = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);

  if (error) {
    const status = (error as { status?: number }).status;
    if (status === 401 || status === 403) return null;
    throw new Error('SUPABASE_AUTH_UNAVAILABLE');
  }

  if (!data.user?.id) return null;
  return { userId: data.user.id };
}

export function createApp(options: AppConfigOptions = {}) {
  const app = express();
  const isProduction = options.productionMode ?? process.env.NODE_ENV === 'production';
  const configuredTrustedOrigins = buildConfiguredTrustedOrigins(options);
  const trustProxyHops = resolveTrustProxyHops(options);

  // Configure bounded proxy hop trust (default 0 disables proxy trust so spoofed X-Forwarded-For is ignored)
  if (trustProxyHops > 0) {
    app.set('trust proxy', trustProxyHops);
  } else {
    app.set('trust proxy', false);
  }
  app.disable('x-powered-by');

  // Baseline security headers, strict Origin validation & Content-Type enforcement
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (req.path.startsWith('/api/')) {
      const originCheck = validateRequestOrigin(req, configuredTrustedOrigins, isProduction);
      if (!originCheck.valid) {
        res.status(403).json({
          error: `Request rejected by Origin security policy (${originCheck.reason}).`,
          code: 'FORBIDDEN_ORIGIN',
          reason: originCheck.reason,
        });
        return;
      }

      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }

      if (req.method === 'POST') {
        const rawContentType = req.headers['content-type'];
        if (!isValidJsonContentType(typeof rawContentType === 'string' ? rawContentType : undefined)) {
          res.status(415).json({
            error: 'Unsupported Content-Type. API requests must use application/json.',
            code: 'UNSUPPORTED_MEDIA_TYPE',
          });
          return;
        }
      }
    }
    next();
  });

  // Bound raw JSON bytes while allowing the full 35,000-character CV and JD limits in UTF-8/escaped JSON.
  // 512KB remains a hard ceiling for the complete request body, including requirement decisions.
  app.use(express.json({ limit: '512kb' }));

  // Handle JSON parse errors and Payload Too Large (413) cleanly without leaking stack traces
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (err) {
      if (err.type === 'entity.too.large' || err.status === 413) {
        res.status(413).json({
          error: 'Request payload is too large (maximum 512KB allowed). Please shorten your CV or job description.',
          code: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }
      if (err instanceof SyntaxError || err.type === 'entity.parse.failed' || err.status === 400) {
        res.status(400).json({
          error: 'Malformed JSON in request body.',
          code: 'MALFORMED_JSON_BODY',
        });
        return;
      }
      res.status(500).json({
        error: 'Unexpected server request error.',
        code: 'SERVER_ERROR',
      });
      return;
    }
    next();
  });

  // Separate bounded IP and authenticated-user quotas across both analysis endpoints.
  const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
  const userRateLimitMap = new Map<string, { count: number; resetAt: number }>();
  const RATE_WINDOW_MS = options.rateWindowMs ?? 5 * 60 * 1000;
  const MAX_REQUESTS_PER_WINDOW = options.maxRequestsPerWindow ?? 30;
  // Hard cap prevents unique-IP churn from growing the process-local limiter without bound.
  const requestedMaxTrackedClients = options.maxTrackedClients ?? 10_000;
  const MAX_TRACKED_CLIENTS = Number.isFinite(requestedMaxTrackedClients)
    ? Math.max(1, Math.floor(requestedMaxTrackedClients))
    : 10_000;
  // Allow the full multi-stage Gemini workflow to finish; streaming heartbeats keep proxies from idling out.
  const REQUEST_TIMEOUT_MS = options.requestTimeoutMs ?? 240_000;
  // Bound expensive in-flight pipelines across both endpoints within this Node process.
  const requestedMaxConcurrentAnalyses = options.maxConcurrentAnalyses ?? 3;
  const MAX_CONCURRENT_ANALYSES = Number.isFinite(requestedMaxConcurrentAnalyses)
    ? Math.min(1000, Math.max(1, Math.floor(requestedMaxConcurrentAnalyses)))
    : 3;
  let activeAnalyses = 0;

  function reserveAnalysisCapacity(res: Response): boolean {
    if (activeAnalyses >= MAX_CONCURRENT_ANALYSES) {
      res.setHeader('Retry-After', '5');
      res.status(429).json({
        error: 'Analysis capacity is temporarily full. Please wait a few seconds and retry.',
        code: 'ANALYSIS_CAPACITY',
      });
      return false;
    }
    activeAnalyses += 1;
    return true;
  }

  function releaseAnalysisCapacity(): void {
    activeAnalyses = Math.max(0, activeAnalyses - 1);
  }

  function getSafeClientIp(req: Request): string {
    if (trustProxyHops > 0) {
      return req.ip || req.socket?.remoteAddress || 'local';
    }
    // Default (trustProxyHops === 0): use socket.remoteAddress directly so untrusted X-Forwarded-For headers cannot bypass rate limits
    return req.socket?.remoteAddress || req.ip || 'local';
  }

  function checkRateLimitInMap(
    targetMap: Map<string, { count: number; resetAt: number }>,
    key: string
  ): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();

    if (targetMap.size > 1000) {
      for (const [storedKey, value] of targetMap.entries()) {
        if (now > value.resetAt) targetMap.delete(storedKey);
      }
    }

    const record = targetMap.get(key);
    if (!record || now > record.resetAt) {
      if (!record && targetMap.size >= MAX_TRACKED_CLIENTS) {
        // Never evict an active counter to make room for an attacker-controlled key.
        for (const [storedKey, value] of targetMap.entries()) {
          if (now > value.resetAt) targetMap.delete(storedKey);
        }

        if (targetMap.size >= MAX_TRACKED_CLIENTS) {
          const earliestResetAt = Math.min(
            ...Array.from(targetMap.values(), (entry) => entry.resetAt)
          );
          return {
            allowed: false,
            retryAfterSec: Math.max(1, Math.ceil((earliestResetAt - now) / 1000)),
          };
        }
      }

      targetMap.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return { allowed: true };
    }

    if (record.count >= MAX_REQUESTS_PER_WINDOW) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
      };
    }

    record.count += 1;
    return { allowed: true };
  }

  function checkRateLimit(ip: string) {
    return checkRateLimitInMap(rateLimitMap, ip);
  }

  function checkUserRateLimit(userId: string) {
    return checkRateLimitInMap(userRateLimitMap, userId);
  }

  const tokenVerifier = options.verifyAccessToken ?? verifySupabaseAccessToken;

  async function authenticateRequest(req: Request, res: Response): Promise<string | null> {
    const authorization = req.headers.authorization || '';
    const match = /^Bearer (\S+)$/i.exec(authorization);

    if (!match) {
      res.status(401).json({
        error: 'Authentication is required. Please sign in and retry.',
        code: 'AUTH_REQUIRED',
      });
      return null;
    }

    try {
      const verified = await tokenVerifier(match[1]);
      if (!verified?.userId) {
        res.status(401).json({
          error: 'Your session is invalid or expired. Please sign in again.',
          code: 'AUTH_INVALID',
        });
        return null;
      }
      return verified.userId;
    } catch {
      res.status(503).json({
        error: 'Authentication service is temporarily unavailable. Please retry.',
        code: 'AUTH_SERVICE_UNAVAILABLE',
      });
      return null;
    }
  }

  // Health & Environment status endpoint (never leaks key values)
  app.get('/api/health', (_req: Request, res: Response) => {
    const configured = resolveGeminiCredentialPools().length > 0;
    res.json({
      status: 'ok',
      geminiConfigured: configured,
      model: getConfiguredModelName(),
      timestamp: new Date().toISOString(),
    });
  });

  // Streaming NDJSON 8-Agent Analysis Endpoint
  app.post('/api/analyze/stream', async (req: Request, res: Response) => {
    const userId = await authenticateRequest(req, res);
    if (!userId) return;

    const clientIp = getSafeClientIp(req);
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec || 60));
      res.status(429).json({
        error: `Rate limit exceeded. Please wait ${rate.retryAfterSec} seconds before starting another analysis.`,
        code: 'RATE_LIMITED',
      });
      return;
    }

    const userRate = checkUserRateLimit(userId);
    if (!userRate.allowed) {
      res.setHeader('Retry-After', String(userRate.retryAfterSec || 60));
      res.status(429).json({
        error: `Your analysis limit has been reached. Please wait ${userRate.retryAfterSec} seconds and retry.`,
        code: 'USER_RATE_LIMITED',
      });
      return;
    }

    const { cvText, jobDescriptionText, tone, requirementDecisions } = req.body || {};
    const validation = validateAnalysisInputs(
      typeof cvText === 'string' ? cvText : '',
      typeof jobDescriptionText === 'string' ? jobDescriptionText : ''
    );

    if (!validation.valid) {
      res.status(400).json({
        error: validation.errors.cv || validation.errors.jobDescription || 'Invalid input.',
        validationErrors: validation.errors,
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    if (!reserveAnalysisCapacity(res)) return;

    let generator: StructuredLLMGenerator;
    try {
      generator = options.customGeneratorFactory
        ? options.customGeneratorFactory()
        : createGeminiStructuredGenerator();
    } catch (err) {
      const sanitized = sanitizeErrorMessage((err as Error).message);
      res.status(sanitized.status).json({
        error: sanitized.userMessage,
        code: sanitized.code,
      });
      releaseAnalysisCapacity();
      return;
    }

    const abortController = new AbortController();
    // Standard Node.js http.IncomingMessage event is lowercase 'aborted'
    req.on('aborted', () => abortController.abort());
    const timeoutHandle = setTimeout(() => {
      abortController.abort();
      if (!res.writableEnded) {
        res.write(JSON.stringify({
          type: 'error',
          error: 'Analysis request timed out. Please retry.',
          code: 'REQUEST_TIMEOUT',
        }) + '\n');
        res.end();
      }
    }, REQUEST_TIMEOUT_MS);

    res.on('close', () => {
      clearTimeout(timeoutHandle);
      if (!res.writableEnded) {
        abortController.abort();
      }
    });
    // Keep the streaming connection active while an individual Gemini stage is running.
    // Heartbeats are transport-only and do not alter pipeline state or candidate data.
    const heartbeatHandle = setInterval(() => {
      if (!res.writableEnded && !res.destroyed && !abortController.signal.aborted) {
        res.write('{"type":"heartbeat"}\n');
      }
    }, 15_000);
    res.on('close', () => clearInterval(heartbeatHandle));

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const writeEvent = (payload: unknown) => {
      if (!res.writableEnded && !abortController.signal.aborted) {
        res.write(JSON.stringify(payload) + '\n');
      }
    };
    const analysisStartedAt = Date.now();
    let failedAgentId: AgentId | undefined;

    try {
      const report = await runInternPilotPipeline({
        cvText: cvText.trim(),
        jobDescriptionText: jobDescriptionText.trim(),
        generator,
        tone: normalizeCommunicationTone(tone),
        requirementDecisions: requirementDecisions && typeof requirementDecisions === 'object' && !Array.isArray(requirementDecisions) ? requirementDecisions : {},
        abortSignal: abortController.signal,
        onTimelineUpdate: (stepEvent, fullTimeline) => {
          if (stepEvent.status === 'failed') failedAgentId = stepEvent.agentId;
          writeEvent({
            type: 'timeline',
            step: stepEvent,
            timeline: fullTimeline,
          });
        },
      });

      writeEvent({
        type: 'complete',
        report,
      });
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (abortController.signal.aborted || res.writableEnded) {
        return;
      }
      const diagnostic = getSafeProviderFailureMetadata(err);
      console.error(JSON.stringify({
        event: 'analysis_failure',
        route: 'stream',
        agentId: failedAgentId ?? 'unknown',
        category: diagnostic.category,
        providerStatus: diagnostic.status ?? null,
        durationMs: Date.now() - analysisStartedAt,
      }));
      const sanitized = sanitizeErrorMessage(String((err as Error)?.message || err));
      writeEvent({
        type: 'error',
        error: sanitized.userMessage,
        code: sanitized.code,
      });
      res.end();
    } finally {
      clearTimeout(timeoutHandle);
      clearInterval(heartbeatHandle);
      releaseAnalysisCapacity();
    }
  });

  // Standard JSON POST /api/analyze endpoint
  app.post('/api/analyze', async (req: Request, res: Response) => {
    const userId = await authenticateRequest(req, res);
    if (!userId) return;

    const clientIp = getSafeClientIp(req);
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec || 60));
      res.status(429).json({
        error: `Rate limit exceeded. Please wait ${rate.retryAfterSec} seconds before starting another analysis.`,
        code: 'RATE_LIMITED',
      });
      return;
    }

    const userRate = checkUserRateLimit(userId);
    if (!userRate.allowed) {
      res.setHeader('Retry-After', String(userRate.retryAfterSec || 60));
      res.status(429).json({
        error: `Your analysis limit has been reached. Please wait ${userRate.retryAfterSec} seconds and retry.`,
        code: 'USER_RATE_LIMITED',
      });
      return;
    }

    const { cvText, jobDescriptionText, tone, requirementDecisions } = req.body || {};
    const validation = validateAnalysisInputs(
      typeof cvText === 'string' ? cvText : '',
      typeof jobDescriptionText === 'string' ? jobDescriptionText : ''
    );

    if (!validation.valid) {
      res.status(400).json({
        error: validation.errors.cv || validation.errors.jobDescription || 'Invalid input.',
        validationErrors: validation.errors,
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    if (!reserveAnalysisCapacity(res)) return;

    const abortController = new AbortController();
    // Standard Node.js http.IncomingMessage event is lowercase 'aborted'
    req.on('aborted', () => abortController.abort());
    const timeoutHandle = setTimeout(() => {
      abortController.abort();
      if (!res.writableEnded) {
        res.status(504).json({
          error: 'Analysis request timed out. Please retry.',
          code: 'REQUEST_TIMEOUT',
        });
      }
    }, REQUEST_TIMEOUT_MS);

    res.on('close', () => {
      clearTimeout(timeoutHandle);
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const analysisStartedAt = Date.now();
    let failedAgentId: AgentId | undefined;
    try {
      const generator = options.customGeneratorFactory
        ? options.customGeneratorFactory()
        : createGeminiStructuredGenerator();
      const report = await runInternPilotPipeline({
        cvText: cvText.trim(),
        jobDescriptionText: jobDescriptionText.trim(),
        generator,
        tone: normalizeCommunicationTone(tone),
        requirementDecisions: requirementDecisions && typeof requirementDecisions === 'object' && !Array.isArray(requirementDecisions) ? requirementDecisions : {},
        onTimelineUpdate: (stepEvent) => {
          if (stepEvent.status === 'failed') failedAgentId = stepEvent.agentId;
        },
        abortSignal: abortController.signal,
      });
      if (!res.writableEnded) {
        res.json(report);
      }
    } catch (err) {
      // A disconnected client aborts the request without necessarily setting writableEnded.
      // Do not attempt to write a JSON error to a destroyed response socket.
      if (abortController.signal.aborted || res.writableEnded || res.destroyed) return;
      const diagnostic = getSafeProviderFailureMetadata(err);
      console.error(JSON.stringify({
        event: 'analysis_failure',
        route: 'json',
        agentId: failedAgentId ?? 'unknown',
        category: diagnostic.category,
        providerStatus: diagnostic.status ?? null,
        durationMs: Date.now() - analysisStartedAt,
      }));
      const sanitized = sanitizeErrorMessage(String((err as Error)?.message || err));
      res.status(sanitized.status).json({
        error: sanitized.userMessage,
        code: sanitized.code,
      });
    } finally {
      clearTimeout(timeoutHandle);
      releaseAnalysisCapacity();
    }
  });

  return app;
}

export async function startServer(customPort?: number) {
  const app = createApp();
  const PORT = customPort ?? (Number(process.env.PORT) || 3000);
  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const useProductionStatic = process.env.NODE_ENV === 'production' && fs.existsSync(distIndex);

  if (!useProductionStatic) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  return new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`InternPilot AI full-stack server running on http://0.0.0.0:${PORT}`);
      resolve(server);
    });
  });
}

// Only bind port if executed directly (allows importing createApp in tests)
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  startServer();
}
