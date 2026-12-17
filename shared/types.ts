export type QueryMode = 'word' | 'phrase' | 'check';

export interface Alternative {
  text: string;
  stressHighlight?: string;
  tag: string;
  hint?: string;
}

export interface Example {
  be: string;
  ru?: string;
}

export interface TranslationCard {
  mode: QueryMode;
  detectedInput: string;
  main: string;
  stressHighlight?: string;
  verdict?: string;
  grammar?: string;
  alternatives: Alternative[];
  examples: Example[];
  note?: string;
}

export interface TranslateRequest {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  model?: string;
  followUp?: string;
  previousContext?: {
    input: string;
    main: string;
  };
}

export interface AttemptTiming {
  model: string;
  status: number;
  durationMs: number;
  ok: boolean;
  error?: string;
}

export interface RequestMetrics {
  model: string;
  totalServerMs: number;
  totalClientMs?: number;
  networkMs?: number;
  attempts: AttemptTiming[];
  promptTokens?: number;
  outputTokens?: number;
  thoughtsTokens?: number;
}

export interface HistoryItem {
  id: string;
  createdAt: number;
  favorite: boolean;
  card: TranslationCard;
  metrics?: RequestMetrics;
}

export interface ServerLogEntry {
  id: number;
  ts: string;
  ok: boolean;
  inputType: 'text' | 'audio' | 'followUp';
  inputLen: number;
  mode?: string;
  requestedModel?: string;
  model?: string;
  totalServerMs: number;
  promptTokens?: number;
  outputTokens?: number;
  thoughtsTokens?: number;
  attempts: AttemptTiming[];
  error?: string;
}

export interface ServerStatsResponse {
  connected: boolean;
  logs: ServerLogEntry[];
}
