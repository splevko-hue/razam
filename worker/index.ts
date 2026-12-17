import { translateWithGemini } from '../shared/gemini';
import type {
  AttemptTiming,
  ServerLogEntry,
  TranslateRequest,
} from '../shared/types';

interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  APP_PIN?: string;
}

const CREATE_LOGS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS request_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  ok INTEGER NOT NULL,
  input_type TEXT NOT NULL,
  input_len INTEGER NOT NULL,
  mode TEXT,
  requested_model TEXT,
  model TEXT,
  total_server_ms INTEGER NOT NULL,
  prompt_tokens INTEGER,
  output_tokens INTEGER,
  thoughts_tokens INTEGER,
  attempts_json TEXT,
  error TEXT
);`;

let tableReady = false;

async function ensureLogsTable(db: D1Database): Promise<void> {
  if (tableReady) return;
  await db.prepare(CREATE_LOGS_TABLE_SQL).run();
  tableReady = true;
}

async function writeLogToD1(
  db: D1Database,
  entry: Omit<ServerLogEntry, 'id'>
): Promise<void> {
  try {
    await ensureLogsTable(db);
    await db
      .prepare(
        `INSERT INTO request_logs
          (ts, ok, input_type, input_len, mode, requested_model, model, total_server_ms, prompt_tokens, output_tokens, thoughts_tokens, attempts_json, error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        entry.ts,
        entry.ok ? 1 : 0,
        entry.inputType,
        entry.inputLen,
        entry.mode ?? null,
        entry.requestedModel ?? null,
        entry.model ?? null,
        entry.totalServerMs,
        entry.promptTokens ?? null,
        entry.outputTokens ?? null,
        entry.thoughtsTokens ?? null,
        JSON.stringify(entry.attempts ?? []),
        entry.error ?? null
      )
      .run();
  } catch (err) {
    console.warn('[razam] D1 log write failed:', err);
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const requiredPin = env.APP_PIN?.trim() || '';

    if (url.pathname === '/api/auth') {
      if (request.method === 'GET') {
        if (!requiredPin) {
          return json({ pinRequired: false, authorized: true });
        }
        const providedPin = request.headers.get('x-razam-pin')?.trim() || '';
        return json({
          pinRequired: true,
          authorized: providedPin === requiredPin,
        });
      }

      if (request.method === 'POST') {
        if (!requiredPin) {
          return json({ ok: true });
        }
        let pin = '';
        try {
          const body = (await request.json()) as { pin?: string };
          pin = (body.pin || '').trim();
        } catch {
          return json({ ok: false, error: 'Некарэктны запыт' }, 400);
        }
        if (pin !== requiredPin) {
          return json({ ok: false, error: 'Няправільны PIN-код' }, 401);
        }
        return json({ ok: true });
      }
    }

    if (url.pathname === '/api/stats' && request.method === 'GET') {
      if (requiredPin) {
        const providedPin = request.headers.get('x-razam-pin')?.trim() || '';
        if (providedPin !== requiredPin) {
          return json({ error: 'Няправільны PIN-код' }, 401);
        }
      }

      if (!env.DB) {
        return json({ connected: false, logs: [] });
      }

      try {
        await ensureLogsTable(env.DB);
        const limit = Math.min(
          Math.max(Number(url.searchParams.get('limit') || 200), 1),
          500
        );
        const { results } = await env.DB.prepare(
          `SELECT id, ts, ok, input_type, input_len, mode, requested_model, model,
                  total_server_ms, prompt_tokens, output_tokens, thoughts_tokens,
                  attempts_json, error
           FROM request_logs
           ORDER BY id DESC
           LIMIT ?`
        )
          .bind(limit)
          .all<{
            id: number;
            ts: string;
            ok: number;
            input_type: 'text' | 'audio' | 'followUp';
            input_len: number;
            mode: string | null;
            requested_model: string | null;
            model: string | null;
            total_server_ms: number;
            prompt_tokens: number | null;
            output_tokens: number | null;
            thoughts_tokens: number | null;
            attempts_json: string | null;
            error: string | null;
          }>();

        const logs: ServerLogEntry[] = (results || []).map((row) => {
          let attempts: AttemptTiming[] = [];
          try {
            attempts = row.attempts_json ? JSON.parse(row.attempts_json) : [];
          } catch {
            attempts = [];
          }
          return {
            id: row.id,
            ts: row.ts,
            ok: row.ok === 1,
            inputType: row.input_type,
            inputLen: row.input_len,
            mode: row.mode ?? undefined,
            requestedModel: row.requested_model ?? undefined,
            model: row.model ?? undefined,
            totalServerMs: row.total_server_ms,
            promptTokens: row.prompt_tokens ?? undefined,
            outputTokens: row.output_tokens ?? undefined,
            thoughtsTokens: row.thoughts_tokens ?? undefined,
            attempts,
            error: row.error ?? undefined,
          };
        });

        return json({ connected: true, logs });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'D1 query failed';
        return json({ connected: false, logs: [], error: message }, 500);
      }
    }

    if (url.pathname === '/api/translate' && request.method === 'POST') {
      if (requiredPin) {
        const providedPin = request.headers.get('x-razam-pin')?.trim() || '';
        if (providedPin !== requiredPin) {
          return json({ error: 'Няправільны PIN-код' }, 401);
        }
      }

      const apiKey = env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return json({ error: 'GEMINI_API_KEY не наладжаны на сэрвэры' }, 500);
      }

      let body: TranslateRequest;
      try {
        body = (await request.json()) as TranslateRequest;
      } catch {
        return json({ error: 'Некарэктны JSON-запыт' }, 400);
      }

      const inputType: 'text' | 'audio' | 'followUp' = body.audioBase64
        ? 'audio'
        : body.followUp
          ? 'followUp'
          : 'text';
      const inputLen =
        body.text?.length ??
        body.followUp?.length ??
        body.audioBase64?.length ??
        0;
      const reqStart = Date.now();

      try {
        const result = await translateWithGemini(body, {
          apiKey,
          model: env.GEMINI_MODEL,
        });

        if (env.DB) {
          ctx.waitUntil(
            writeLogToD1(env.DB, {
              ts: new Date().toISOString(),
              ok: true,
              inputType,
              inputLen,
              mode: result.card.mode,
              requestedModel: body.model?.trim() || env.GEMINI_MODEL?.trim() || undefined,
              model: result.metrics.model,
              totalServerMs: result.metrics.totalServerMs,
              promptTokens: result.metrics.promptTokens,
              outputTokens: result.metrics.outputTokens,
              thoughtsTokens: result.metrics.thoughtsTokens,
              attempts: result.metrics.attempts,
            })
          );
        }

        return json(result, 200);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Невядомая памылка';

        if (env.DB) {
          ctx.waitUntil(
            writeLogToD1(env.DB, {
              ts: new Date().toISOString(),
              ok: false,
              inputType,
              inputLen,
              requestedModel: body.model?.trim() || env.GEMINI_MODEL?.trim() || undefined,
              totalServerMs: Date.now() - reqStart,
              attempts: [],
              error: message.slice(0, 240),
            })
          );
        }

        return json({ error: message }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
