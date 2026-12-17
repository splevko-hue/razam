import type {
  RequestMetrics,
  ServerStatsResponse,
  TranslateRequest,
  TranslationCard,
} from '../../shared/types';
import { getSavedPin } from './storage';

export interface TranslationResponse {
  card: TranslationCard;
  metrics: RequestMetrics;
}

export async function fetchServerStats(): Promise<ServerStatsResponse> {
  const pin = getSavedPin();
  const res = await fetch('/api/stats?limit=200', {
    method: 'GET',
    headers: pin ? { 'x-razam-pin': pin } : {},
  });
  if (!res.ok) {
    return { connected: false, logs: [] };
  }
  return (await res.json()) as ServerStatsResponse;
}

export interface AuthStatus {
  pinRequired: boolean;
  authorized: boolean;
}

export async function checkAuth(): Promise<AuthStatus> {
  const pin = getSavedPin();
  const res = await fetch('/api/auth', {
    method: 'GET',
    headers: pin ? { 'x-razam-pin': pin } : {},
  });
  if (!res.ok) {
    return { pinRequired: false, authorized: true };
  }
  return (await res.json()) as AuthStatus;
}

export async function verifyPin(pin: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Няправільны PIN-код' };
  }
  return { ok: true };
}

export async function requestTranslation(
  payload: TranslateRequest
): Promise<TranslationResponse> {
  const pin = getSavedPin();
  const t0 = performance.now();
  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(pin ? { 'x-razam-pin': pin } : {}),
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    card?: TranslationCard;
    metrics?: RequestMetrics;
    error?: string;
  };

  if (res.status === 401) {
    const err = new Error(data.error || 'Патрабуецца PIN-код');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }

  if (!res.ok || !data.card) {
    throw new Error(data.error || 'Не ўдалося атрымаць адказ. Паспрабуй яшчэ раз.');
  }

  const totalClientMs = Math.round(performance.now() - t0);
  const serverMs = data.metrics?.totalServerMs ?? totalClientMs;
  const metrics: RequestMetrics = {
    model: data.metrics?.model || 'unknown',
    totalServerMs: serverMs,
    totalClientMs,
    networkMs: Math.max(0, totalClientMs - serverMs),
    attempts: data.metrics?.attempts || [],
    promptTokens: data.metrics?.promptTokens,
    outputTokens: data.metrics?.outputTokens,
    thoughtsTokens: data.metrics?.thoughtsTokens,
  };

  return { card: data.card, metrics };
}
