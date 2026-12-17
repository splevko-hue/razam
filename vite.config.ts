import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { translateWithGemini } from './shared/gemini';
import type { TranslateRequest } from './shared/types';

function loadDevVars(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const filename of ['.dev.vars', '.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (key && !(key in vars)) vars[key] = value;
    }
  }
  return vars;
}

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? (JSON.parse(raw) as T) : ({} as T));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function appendRequestLog(entry: Record<string, unknown>) {
  try {
    const logDir = path.resolve(process.cwd(), 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(
      path.join(logDir, 'requests.jsonl'),
      `${JSON.stringify(entry)}\n`,
      'utf-8'
    );
  } catch {
    // ignore local logging errors
  }
}

/**
 * Local dev middleware mirroring Cloudflare Pages Functions (/api/auth and /api/translate)
 * so `npm run dev` works out of the box with `.dev.vars`.
 */
function localApiPlugin(): Plugin {
  return {
    name: 'razam-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();

        const env = { ...loadDevVars(), ...process.env };
        const requiredPin = env.APP_PIN?.trim() || '';

        if (req.url === '/api/auth') {
          if (req.method === 'GET') {
            if (!requiredPin) {
              return sendJson(res, 200, { pinRequired: false, authorized: true });
            }
            const provided = String(req.headers['x-razam-pin'] || '').trim();
            return sendJson(res, 200, {
              pinRequired: true,
              authorized: provided === requiredPin,
            });
          }
          if (req.method === 'POST') {
            if (!requiredPin) return sendJson(res, 200, { ok: true });
            const body = await readJsonBody<{ pin?: string }>(req).catch(() => ({ pin: '' }));
            if ((body.pin || '').trim() !== requiredPin) {
              return sendJson(res, 401, { ok: false, error: 'Няправільны PIN-код' });
            }
            return sendJson(res, 200, { ok: true });
          }
        }

        if (req.url === '/api/translate' && req.method === 'POST') {
          if (requiredPin) {
            const provided = String(req.headers['x-razam-pin'] || '').trim();
            if (provided !== requiredPin) {
              return sendJson(res, 401, { error: 'Няправільны PIN-код' });
            }
          }

          const apiKey = env.GEMINI_API_KEY?.trim();
          if (!apiKey) {
            return sendJson(res, 500, {
              error: 'Дадай GEMINI_API_KEY у файл .dev.vars (гл. .dev.vars.example)',
            });
          }

          let body: TranslateRequest = {};
          const reqStart = Date.now();
          try {
            body = await readJsonBody<TranslateRequest>(req);
            const result = await translateWithGemini(body, {
              apiKey,
              model: env.GEMINI_MODEL,
            });
            appendRequestLog({
              ts: new Date().toISOString(),
              ok: true,
              inputType: body.audioBase64 ? 'audio' : body.followUp ? 'followUp' : 'text',
              inputLen: body.text?.length ?? body.followUp?.length ?? body.audioBase64?.length ?? 0,
              mode: result.card.mode,
              configuredModel: env.GEMINI_MODEL?.trim() || null,
              ...result.metrics,
            });
            return sendJson(res, 200, result);
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Невядомая памылка';
            appendRequestLog({
              ts: new Date().toISOString(),
              ok: false,
              inputType: body.audioBase64 ? 'audio' : body.followUp ? 'followUp' : 'text',
              configuredModel: env.GEMINI_MODEL?.trim() || null,
              totalServerMs: Date.now() - reqStart,
              error: message,
            });
            return sendJson(res, 502, { error: message });
          }
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localApiPlugin()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
  },
});
