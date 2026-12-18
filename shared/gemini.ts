import { RESPONSE_SCHEMA, SYSTEM_PROMPT } from './prompt';
import type {
  AttemptTiming,
  RequestMetrics,
  TranslateRequest,
  TranslationCard,
} from './types';

export interface ProviderConfig {
  apiKey: string;
  model?: string;
}

export interface TranslateResult {
  card: TranslationCard;
  metrics: RequestMetrics;
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_AUDIO_MODEL = 'gemini-3-flash-preview';
const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
];
const AUDIO_FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];
const REQUEST_TIMEOUT_MS = 8000;
const SAFE_MODEL_RE = /^(gemini|gemma)-[a-z0-9.-]+$/i;

interface SingleModelSuccess {
  ok: true;
  card: TranslationCard;
  durationMs: number;
  status: number;
  promptTokens?: number;
  outputTokens?: number;
  thoughtsTokens?: number;
}

interface SingleModelFailure {
  ok: false;
  status: number;
  durationMs: number;
  message: string;
  retryable: boolean;
}

async function callSingleModel(
  model: string,
  parts: Array<Record<string, unknown>>,
  apiKey: string
): Promise<SingleModelSuccess | SingleModelFailure> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const t0 = Date.now();

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 2400,
          thinkingConfig: {
            thinkingLevel: 'minimal',
          },
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Timeout';
    return {
      ok: false,
      status: 504,
      durationMs: Date.now() - t0,
      message,
      retryable: true,
    };
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let message = `Gemini API error (${response.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    const retryable =
      response.status === 503 || response.status === 429 || response.status === 404;
    return {
      ok: false,
      status: response.status,
      durationMs: Date.now() - t0,
      message,
      retryable,
    };
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      finishReason?: string;
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
    };
  };

  const durationMs = Date.now() - t0;
  const candidate = data.candidates?.[0];
  const rawText = candidate?.content?.parts?.[0]?.text;
  if (!rawText) {
    return {
      ok: false,
      status: 502,
      durationMs,
      message: `Model returned an empty response (${candidate?.finishReason || 'unknown'})`,
      retryable: true,
    };
  }

  let parsedCard: TranslationCard;
  try {
    parsedCard = JSON.parse(rawText) as TranslationCard;
  } catch (parseErr) {
    const reason = candidate?.finishReason || 'JSON_PARSE';
    const detail = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
    return {
      ok: false,
      status: 502,
      durationMs,
      message: `Абрэзаны або няпоўны адказ мадэлі (${reason}, out:${data.usageMetadata?.candidatesTokenCount ?? '?'}): ${detail}`,
      retryable: true,
    };
  }

  return {
    ok: true,
    card: parsedCard,
    durationMs,
    status: response.status,
    promptTokens: data.usageMetadata?.promptTokenCount,
    outputTokens: data.usageMetadata?.candidatesTokenCount,
    thoughtsTokens: data.usageMetadata?.thoughtsTokenCount,
  };
}

/**
 * Provider adapter for Google Gemini REST API with automatic fallback on 503/429/timeout
 * and per-attempt timing & token metrics.
 */
export async function translateWithGemini(
  req: TranslateRequest,
  config: ProviderConfig
): Promise<TranslateResult> {
  const serverStart = Date.now();
  const parts: Array<Record<string, unknown>> = [];

  if (req.previousContext && req.followUp) {
    parts.push({
      text:
        `Папярэдні запыт: "${req.previousContext.input}"\n` +
        `Папярэдні галоўны варыянт: "${req.previousContext.main}"\n` +
        `Удакладненьне карыстальніка: "${req.followUp}"\n` +
        `Дай абноўленую картку з улікам удакладненьня.`,
    });
  } else if (req.audioBase64) {
    parts.push({
      text:
        'Праслухай аўдыёзапыт. У detectedInput запішы дакладную транскрыпцыю на той мове, на якой гаварыў карыстальнік (калі па-беларуску — па-беларуску). ' +
        'У main, alternatives і examples ЗАЎСЁДЫ адказвай ТОЛЬКІ па-беларуску (тарашкевіцай) — ніколі не перакладай на расейскую. ' +
        'Калі карыстальнік гаварыў па-беларуску, выкарыстоўвай mode="check".',
    });
    parts.push({
      inlineData: {
        mimeType: req.audioMimeType || 'audio/webm',
        data: req.audioBase64,
      },
    });
  } else if (req.text?.trim()) {
    parts.push({
      text: req.text.trim(),
    });
  } else {
    throw new Error('Empty request: provide text, audio, or followUp');
  }

  const isAudio = Boolean(req.audioBase64);
  const requestedModel =
    req.model?.trim() && SAFE_MODEL_RE.test(req.model.trim())
      ? req.model.trim()
      : undefined;
  const fallbackChain = isAudio ? AUDIO_FALLBACK_MODELS : FALLBACK_MODELS;
  const primary =
    requestedModel ||
    config.model?.trim() ||
    (isAudio ? DEFAULT_AUDIO_MODEL : DEFAULT_MODEL);
  const candidates = requestedModel
    ? [primary]
    : [primary, ...fallbackChain.filter((m) => m !== primary)];

  const attempts: AttemptTiming[] = [];
  let lastError = 'Не ўдалося атрымаць адказ ад Gemini';
  let success: (SingleModelSuccess & { model: string }) | null = null;

  for (const model of candidates) {
    const result = await callSingleModel(model, parts, config.apiKey);
    if (result.ok) {
      attempts.push({
        model,
        status: result.status,
        durationMs: result.durationMs,
        ok: true,
      });
      success = { ...result, model };
      break;
    }

    attempts.push({
      model,
      status: result.status,
      durationMs: result.durationMs,
      ok: false,
      error: result.message.slice(0, 120),
    });
    lastError = result.message;
    if (!result.retryable) {
      break;
    }
  }

  if (!success) {
    console.warn(
      `[razam] FAILED in ${Date.now() - serverStart}ms | attempts=${attempts
        .map((a) => `${a.model}:${a.status}(${a.durationMs}ms)`)
        .join(', ')}`
    );
    throw new Error(lastError);
  }

  const card = success.card;
  const totalServerMs = Date.now() - serverStart;

  const metrics: RequestMetrics = {
    model: success.model,
    totalServerMs,
    attempts,
    promptTokens: success.promptTokens,
    outputTokens: success.outputTokens,
    thoughtsTokens: success.thoughtsTokens,
  };

  console.log(
    `[razam] ${totalServerMs}ms | ${success.model} | in:${success.promptTokens ?? '-'} out:${success.outputTokens ?? '-'} think:${success.thoughtsTokens ?? 0} | attempts:${attempts.length}`
  );

  return {
    card: {
      mode: card.mode || 'phrase',
      detectedInput: (card.detectedInput || req.text || '').trim(),
      main: (card.main || '').trim(),
      stressHighlight: card.stressHighlight?.trim() || undefined,
      verdict: card.verdict?.trim() || undefined,
      grammar: card.grammar?.trim() || undefined,
      alternatives: Array.isArray(card.alternatives) ? card.alternatives.filter((a) => a?.text) : [],
      examples: Array.isArray(card.examples) ? card.examples.filter((e) => e?.be) : [],
      note: card.note?.trim() || undefined,
    },
    metrics,
  };
}
