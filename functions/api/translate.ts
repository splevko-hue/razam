import { translateWithGemini } from '../../shared/gemini';
import type { TranslateRequest } from '../../shared/types';

interface Env {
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

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const requiredPin = env.APP_PIN?.trim();
  if (requiredPin) {
    const providedPin = request.headers.get('x-razam-pin')?.trim() || '';
    if (providedPin !== requiredPin) {
      return json({ error: 'Няправільны PIN-код' }, 401);
    }
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return json(
      { error: 'GEMINI_API_KEY не наладжаны на сэрвэры' },
      500
    );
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
};
