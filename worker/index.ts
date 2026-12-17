import { translateWithGemini } from '../shared/gemini';
import type { TranslateRequest } from '../shared/types';

interface Env {
  ASSETS: Fetcher;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  APP_PIN?: string;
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
  async fetch(request: Request, env: Env): Promise<Response> {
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

      try {
        const result = await translateWithGemini(body, {
          apiKey,
          model: env.GEMINI_MODEL,
        });
        return json(result, 200);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Невядомая памылка';
        return json({ error: message }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
