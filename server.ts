import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateAnalysisInputs } from './src/utils/validation.ts';
import {
  createGeminiStructuredGenerator,
  runInternPilotPipeline,
  MODEL_NAME,
} from './server/agents/orchestrator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Simple in-memory rate limiter per IP (30 analyze requests per 5 minutes)
  const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
  const RATE_WINDOW_MS = 5 * 60 * 1000;
  const MAX_REQUESTS_PER_WINDOW = 30;

  function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    const record = rateLimitMap.get(ip);
    if (!record || now > record.resetAt) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return { allowed: true };
    }
    if (record.count >= MAX_REQUESTS_PER_WINDOW) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((record.resetAt - now) / 1000),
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

  // Streaming NDJSON 8-Agent Analysis Endpoint (provides live timeline updates + final report)
  app.post('/api/analyze/stream', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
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

    let generator;
    try {
      generator = createGeminiStructuredGenerator();
    } catch (err) {
      res.status(503).json({
        error: (err as Error).message,
        code: 'API_KEY_MISSING',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const writeEvent = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(JSON.stringify(payload) + '\n');
      }
    };

    try {
      const report = await runInternPilotPipeline({
        cvText: cvText.trim(),
        jobDescriptionText: jobDescriptionText.trim(),
        generator,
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
      res.end();
    } catch (err) {
      const rawMessage = String((err as Error)?.message || err);
      let userMessage = rawMessage;
      let code = 'EXECUTION_FAILED';

      if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('403')) {
        userMessage =
          'Gemini API authentication failed. Please verify or select a valid API key in the Settings > Secrets panel.';
        code = 'AUTH_ERROR';
      } else if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
        userMessage =
          'Gemini API rate limit or quota reached (429). Please wait a moment and retry, or upgrade your API key quota in Settings > Secrets.';
        code = 'QUOTA_EXCEEDED';
      }

      writeEvent({
        type: 'error',
        error: userMessage,
        code,
      });
      res.end();
    }
  });

  // Standard JSON POST /api/analyze endpoint for programmatic / test verification
  app.post('/api/analyze', async (req: Request, res: Response) => {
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

    try {
      const generator = createGeminiStructuredGenerator();
      const report = await runInternPilotPipeline({
        cvText: cvText.trim(),
        jobDescriptionText: jobDescriptionText.trim(),
        generator,
      });
      res.json(report);
    } catch (err) {
      const rawMessage = String((err as Error)?.message || err);
      const status = rawMessage.includes('429') ? 429 : rawMessage.includes('not configured') ? 503 : 500;
      res.status(status).json({
        error: rawMessage,
        code: 'ANALYSIS_ERROR',
      });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;
  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const useProductionStatic =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndex) && !process.env.VITE_DEV);

  if (!useProductionStatic && process.env.NODE_ENV !== 'production') {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InternPilot AI full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

// Only bind port if executed directly (allows importing createApp in tests)
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  startServer();
}
