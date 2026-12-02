import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateAnalysisInputs } from './src/utils/validation.ts';
import {
  type StructuredLLMGenerator,
  createGeminiStructuredGenerator,
  runInternPilotPipeline,
  MODEL_NAME,
} from './server/agents/orchestrator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppConfigOptions {
  maxRequestsPerWindow?: number;
  rateWindowMs?: number;
  requestTimeoutMs?: number;
  trustedOrigins?: string[];
  productionMode?: boolean;
  customGeneratorFactory?: () => StructuredLLMGenerator;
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

  if (scrubbed.includes('PERMISSION_DENIED') || scrubbed.includes('API_KEY_INVALID') || scrubbed.includes('403')) {
    return {
      userMessage:
        'Gemini API authentication failed. Please verify or select a valid API key in the Settings > Secrets panel.',
      code: 'AUTH_ERROR',
      status: 503,
    };
  }
  if (scrubbed.includes('RESOURCE_EXHAUSTED') || scrubbed.includes('429')) {
    return {
      userMessage:
        'Gemini API rate limit or quota reached (429). Please wait a moment and retry, or upgrade your API key quota in Settings > Secrets.',
      code: 'QUOTA_EXCEEDED',
      status: 429,
    };
  }
  if (scrubbed.includes('timed out')) {
    return {
      userMessage: 'Analysis request timed out. Please retry.',
      code: 'REQUEST_TIMEOUT',
      status: 504,
    };
  }
  if (scrubbed.includes('cancelled by client')) {
    return {
      userMessage: 'Analysis request was cancelled.',
      code: 'REQUEST_CANCELLED',
      status: 499,
    };
  }

  return {
    userMessage: scrubbed,
    code: 'ANALYSIS_ERROR',
    status: 500,
  };
}

/**
 * Builds the normalized set of explicitly configured trusted origins from options and environment variables.
 * Never trusts wildcard suffixes like *.run.app or *.google.com.
 */
function buildConfiguredTrustedOrigins(options: AppConfigOptions): Set<string> {
  const rawList: string[] = [...(options.trustedOrigins || [])];
  if (process.env.TRUSTED_ORIGINS) {
    rawList.push(...process.env.TRUSTED_ORIGINS.split(',').map((s) => s.trim()));
  }
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    rawList.push(process.env.APP_URL.trim());
  }
  if (process.env.SHARED_APP_URL && process.env.SHARED_APP_URL !== 'MY_SHARED_APP_URL') {
    rawList.push(process.env.SHARED_APP_URL.trim());
  }

  const trustedSet = new Set<string>();
  for (const item of rawList) {
    if (!item) continue;
    try {
      const parsed = new URL(item);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        trustedSet.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed env placeholder
    }
  }
  return trustedSet;
}

/**
 * Strictly validates the Origin header on /api/* requests:
 * - State-changing requests (POST/PUT/PATCH/DELETE) require a non-empty, well-formed Origin header.
 * - Rejects missing, "null", or malformed Origin headers.
 * - Never trusts arbitrary *.run.app or *.google.com suffix wildcards.
 * - Trusts only explicitly configured origins, exact same-origin Host matches, or local loopback in non-production.
 */
function validateRequestOrigin(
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

  if (typeof rawOrigin !== 'string' || !rawOrigin.trim() || rawOrigin.trim().toLowerCase() === 'null') {
    return { valid: false, reason: 'MALFORMED_ORIGIN' };
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(rawOrigin.trim());
  } catch {
    return { valid: false, reason: 'MALFORMED_ORIGIN' };
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return { valid: false, reason: 'MALFORMED_ORIGIN' };
  }

  const normalizedOrigin = parsedOrigin.origin.toLowerCase();
  if (trustedOrigins.has(normalizedOrigin)) {
    return { valid: true };
  }

  // Exact same-origin Host match (host includes hostname:port)
  const reqHostHeader = (req.headers.host || '').trim().toLowerCase();
  if (reqHostHeader && parsedOrigin.host.toLowerCase() === reqHostHeader) {
    return { valid: true };
  }

  // In non-production development only, allow local loopback origins
  const originHostname = parsedOrigin.hostname.toLowerCase();
  if (!isProduction && (originHostname === 'localhost' || originHostname === '127.0.0.1' || originHostname === '0.0.0.0')) {
    return { valid: true };
  }

  return { valid: false, reason: 'UNTRUSTED_ORIGIN' };
}

export function createApp(options: AppConfigOptions = {}) {
  const app = express();
  const isProduction = options.productionMode ?? process.env.NODE_ENV === 'production';
  const configuredTrustedOrigins = buildConfiguredTrustedOrigins(options);

  // Do NOT enable wildcard trust proxy; rely on socket remoteAddress to prevent X-Forwarded-For spoofing
  app.set('trust proxy', false);
  app.disable('x-powered-by');

  // Baseline security headers, strict Origin validation & Content-Type enforcement
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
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
        const contentType = (req.headers['content-type'] || '').toLowerCase();
        if (!contentType.includes('application/json')) {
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

  // Strict JSON body limit (150kb max — well above 2 x 35,000 char inputs, blocks multi-MB DoS payloads)
  app.use(express.json({ limit: '150kb' }));

  // Handle JSON parse errors and Payload Too Large (413) cleanly without leaking stack traces
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (err) {
      if (err.type === 'entity.too.large' || err.status === 413) {
        res.status(413).json({
          error: 'Request payload is too large (maximum 150KB allowed). Please shorten your CV or job description.',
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

  // Shared in-memory rate limiter across BOTH /api/analyze and /api/analyze/stream
  const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
  const RATE_WINDOW_MS = options.rateWindowMs ?? 5 * 60 * 1000;
  const MAX_REQUESTS_PER_WINDOW = options.maxRequestsPerWindow ?? 30;
  const REQUEST_TIMEOUT_MS = options.requestTimeoutMs ?? 90_000;

  function getSafeClientIp(req: Request): string {
    // Use socket.remoteAddress directly so untrusted X-Forwarded-For headers cannot bypass rate limits
    return req.socket?.remoteAddress || req.ip || 'local';
  }

  function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    if (rateLimitMap.size > 1000) {
      for (const [k, v] of rateLimitMap.entries()) {
        if (now > v.resetAt) rateLimitMap.delete(k);
      }
    }
    const record = rateLimitMap.get(ip);
    if (!record || now > record.resetAt) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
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

  // Health & Environment status endpoint (never leaks key values)
  app.get('/api/health', (_req: Request, res: Response) => {
    const rawKey = (process.env.GEMINI_API_KEY || '').trim();
    const configured = Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY');
    res.json({
      status: 'ok',
      geminiConfigured: configured,
      model: MODEL_NAME,
      timestamp: new Date().toISOString(),
    });
  });

  // Streaming NDJSON 8-Agent Analysis Endpoint
  app.post('/api/analyze/stream', async (req: Request, res: Response) => {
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

    const { cvText, jobDescriptionText } = req.body || {};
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
      return;
    }

    const abortController = new AbortController();
    // Standard Node.js http.IncomingMessage event is lowercase 'aborted'
    req.on('aborted', () => abortController.abort());
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const timeoutHandle = setTimeout(() => {
      abortController.abort();
    }, REQUEST_TIMEOUT_MS);

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const writeEvent = (payload: unknown) => {
      if (!res.writableEnded && !abortController.signal.aborted) {
        res.write(JSON.stringify(payload) + '\n');
      }
    };

    try {
      const report = await runInternPilotPipeline({
        cvText: cvText.trim(),
        jobDescriptionText: jobDescriptionText.trim(),
        generator,
        abortSignal: abortController.signal,
        onTimelineUpdate: (stepEvent, fullTimeline) => {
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
      const sanitized = sanitizeErrorMessage(String((err as Error)?.message || err));
      writeEvent({
        type: 'error',
        error: sanitized.userMessage,
        code: sanitized.code,
      });
      res.end();
    } finally {
      clearTimeout(timeoutHandle);
    }
  });

  // Standard JSON POST /api/analyze endpoint
  app.post('/api/analyze', async (req: Request, res: Response) => {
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

    const { cvText, jobDescriptionText } = req.body || {};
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

    const abortController = new AbortController();
    // Standard Node.js http.IncomingMessage event is lowercase 'aborted'
    req.on('aborted', () => abortController.abort());
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const timeoutHandle = setTimeout(() => {
      abortController.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const generator = options.customGeneratorFactory
        ? options.customGeneratorFactory()
        : createGeminiStructuredGenerator();
      const report = await runInternPilotPipeline({
        cvText: cvText.trim(),
        jobDescriptionText: jobDescriptionText.trim(),
        generator,
        abortSignal: abortController.signal,
      });
      if (!res.writableEnded) {
        res.json(report);
      }
    } catch (err) {
      if (res.writableEnded) return;
      const sanitized = sanitizeErrorMessage(String((err as Error)?.message || err));
      res.status(sanitized.status).json({
        error: sanitized.userMessage,
        code: sanitized.code,
      });
    } finally {
      clearTimeout(timeoutHandle);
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
