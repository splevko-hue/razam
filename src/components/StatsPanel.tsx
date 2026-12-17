import { useEffect, useMemo, useState } from 'react';
import { Check, Cloud, Copy, Cpu, Gauge, RefreshCw } from 'lucide-react';
import type { HistoryItem, ServerLogEntry } from '../../shared/types';
import { fetchServerStats } from '../lib/api';

interface StatsPanelProps {
  items: HistoryItem[];
  selectedModel: string;
  onSelectModel: (model: string) => void;
}

const MODEL_OPTIONS = [
  { id: '', label: 'Аўта (fallback)', desc: '3.5-flash-lite → 3-flash → 3.1-lite' },
  { id: 'gemini-3.5-flash-lite', label: '3.5 Flash-Lite', desc: 'Найхутчэйшая (1–2s)' },
  { id: 'gemini-3-flash-preview', label: '3 Flash Preview', desc: 'Стабільная (3–5s)' },
  { id: 'gemini-3.1-flash-lite', label: '3.1 Flash-Lite', desc: 'Лёгкая запасная' },
  { id: 'gemini-3.8-flash', label: '3.8 Flash', desc: 'Найноўшы Flash' },
  { id: 'gemini-4-hydrogen', label: '4 Hydrogen', desc: 'Хуткая Gemini 4' },
];

function formatMs(ms?: number): string {
  if (ms == null || Number.isNaN(ms)) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

interface NormalizedRow {
  id: string;
  ts: string;
  label: string;
  ok: boolean;
  model: string;
  durationMs: number;
  serverMs: number;
  thinkTokens: number;
  promptTokens?: number;
  outputTokens?: number;
  attempts: ServerLogEntry['attempts'];
  error?: string;
}

export function StatsPanel({
  items,
  selectedModel,
  onSelectModel,
}: StatsPanelProps) {
  const [copied, setCopied] = useState(false);
  const [serverConnected, setServerConnected] = useState<boolean | null>(null);
  const [serverLogs, setServerLogs] = useState<ServerLogEntry[]>([]);
  const [loadingServer, setLoadingServer] = useState(false);

  const loadServer = async () => {
    setLoadingServer(true);
    try {
      const data = await fetchServerStats();
      setServerConnected(data.connected);
      setServerLogs(data.logs || []);
    } catch {
      setServerConnected(false);
      setServerLogs([]);
    } finally {
      setLoadingServer(false);
    }
  };

  useEffect(() => {
    void loadServer();
  }, []);

  const rows: NormalizedRow[] = useMemo(() => {
    if (serverConnected) {
      return serverLogs.map((log) => ({
        id: String(log.id),
        ts: log.ts,
        label: `${log.inputType} (${log.inputLen}ch)${log.mode ? ` · ${log.mode}` : ''}`,
        ok: log.ok,
        model: log.model || log.requestedModel || 'unknown',
        durationMs: log.totalServerMs,
        serverMs: log.totalServerMs,
        thinkTokens: log.thoughtsTokens ?? 0,
        promptTokens: log.promptTokens,
        outputTokens: log.outputTokens,
        attempts: log.attempts || [],
        error: log.error,
      }));
    }

    return items
      .filter((i) => i.metrics)
      .map((item) => {
        const m = item.metrics!;
        return {
          id: item.id,
          ts: new Date(item.createdAt).toISOString(),
          label: item.card.detectedInput,
          ok: true,
          model: m.model,
          durationMs: m.totalClientMs ?? m.totalServerMs,
          serverMs: m.totalServerMs,
          thinkTokens: m.thoughtsTokens ?? 0,
          promptTokens: m.promptTokens,
          outputTokens: m.outputTokens,
          attempts: m.attempts || [],
        };
      });
  }, [serverConnected, serverLogs, items]);

  const summary = useMemo(() => {
    const okRows = rows.filter((r) => r.ok);
    const times = okRows.map((r) => r.durationMs);
    const fallbackOrErrCount = rows.filter(
      (r) => !r.ok || r.attempts.length > 1
    ).length;

    const byModel = new Map<
      string,
      {
        model: string;
        count: number;
        errors: number;
        times: number[];
        thinkTokens: number[];
        retries: number;
      }
    >();

    for (const row of rows) {
      const entry = byModel.get(row.model) || {
        model: row.model,
        count: 0,
        errors: 0,
        times: [],
        thinkTokens: [],
        retries: 0,
      };
      entry.count += 1;
      if (!row.ok) {
        entry.errors += 1;
      } else {
        entry.times.push(row.durationMs);
        entry.thinkTokens.push(row.thinkTokens);
      }
      if (row.attempts.length > 1) entry.retries += 1;
      byModel.set(row.model, entry);
    }

    const models = Array.from(byModel.values())
      .map((entry) => ({
        model: entry.model,
        count: entry.count,
        errors: entry.errors,
        p50: median(entry.times),
        avg:
          entry.times.length > 0
            ? Math.round(entry.times.reduce((a, b) => a + b, 0) / entry.times.length)
            : 0,
        avgThink:
          entry.thinkTokens.length > 0
            ? Math.round(
                entry.thinkTokens.reduce((a, b) => a + b, 0) / entry.thinkTokens.length
              )
            : 0,
        retries: entry.retries,
      }))
      .sort((a, b) => (a.p50 || 999999) - (b.p50 || 999999));

    return {
      count: rows.length,
      p50: median(times),
      avg:
        times.length > 0
          ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
          : 0,
      fallbackOrErrCount,
      models,
    };
  }, [rows]);

  const copyReport = async () => {
    const payload = {
      source: serverConnected ? 'cloudflare-d1' : 'local-browser',
      selectedModel: selectedModel || 'auto',
      summary: {
        count: summary.count,
        p50Ms: summary.p50,
        avgMs: summary.avg,
        fallbackOrErrCount: summary.fallbackOrErrCount,
      },
      byModel: summary.models,
      recent: rows.slice(0, 50),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4">
      {/* Model selector */}
      <section className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#151923] p-4">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
          <Cpu className="h-3.5 w-3.5 text-amber-400" />
          Мадэль для запытаў
        </div>
        <div className="grid grid-cols-2 gap-2">
          {MODEL_OPTIONS.map((opt) => {
            const active = selectedModel === opt.id;
            return (
              <button
                key={opt.id || 'auto'}
                type="button"
                onClick={() => onSelectModel(opt.id)}
                className={`rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                  active
                    ? 'border-amber-500/60 bg-amber-500/12 text-zinc-100'
                    : 'border-white/[0.06] bg-white/[0.02] text-zinc-300 hover:border-white/[0.14]'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="mt-0.5 text-[11px] text-zinc-500">{opt.desc}</div>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-zinc-500">
          Калі выбрана канкрэтная мадэль (не «Аўта»), запыт ідзе строга ў яе без fallback — зручна для параўнаньня хуткасьці.
        </p>
      </section>

      {/* Latency summary */}
      <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#151923] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
            <Gauge className="h-3.5 w-3.5 text-amber-400" />
            Статыстыка ({summary.count})
            {serverConnected && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium normal-case text-emerald-300">
                <Cloud className="h-2.5 w-2.5" />
                сэрвэр D1
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadServer()}
              disabled={loadingServer}
              aria-label="Абнавіць"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 transition hover:bg-white/[0.1] disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingServer ? 'animate-spin' : ''}`} />
            </button>
            {summary.count > 0 && (
              <button
                type="button"
                onClick={copyReport}
                className="flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Скапіявана
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    JSON
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {serverConnected === false && (
          <p className="rounded-xl bg-white/[0.03] px-3 py-2 text-[11px] text-zinc-400">
            Сэрвэрная база D1 не падлучана — паказаны лакальныя запыты гэтага браўзэра.
          </p>
        )}

        {summary.count === 0 ? (
          <p className="py-4 text-center text-xs text-zinc-500">
            Зрабі некалькі запытаў у Пошуку — тут зьявіцца параўнаньне хуткасьці па мадэлях.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 font-mono">
              <div className="rounded-xl bg-black/25 p-2.5">
                <div className="text-[10px] uppercase text-zinc-500">Медыяна (p50)</div>
                <div className="mt-0.5 text-base font-semibold text-zinc-100">
                  {formatMs(summary.p50)}
                </div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5">
                <div className="text-[10px] uppercase text-zinc-500">Сярэдняе</div>
                <div className="mt-0.5 text-base font-semibold text-zinc-100">
                  {formatMs(summary.avg)}
                </div>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5">
                <div className="text-[10px] uppercase text-zinc-500">503 / Памылкі</div>
                <div className="mt-0.5 text-base font-semibold text-amber-300">
                  {summary.fallbackOrErrCount}
                </div>
              </div>
            </div>

            {/* Per-model breakdown */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-500">Па мадэлях</div>
              <div className="space-y-1.5 font-mono text-xs">
                {summary.models.map((m) => (
                  <div
                    key={m.model}
                    className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-zinc-200">{m.model}</div>
                      <div className="text-[10px] text-zinc-500">
                        n={m.count} · think≈{m.avgThink} · retries={m.retries}
                        {m.errors > 0 ? ` · err=${m.errors}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-semibold text-amber-300">p50 {formatMs(m.p50)}</div>
                      <div className="text-[10px] text-zinc-500">avg {formatMs(m.avg)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent requests log */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-500">Апошнія запыты</div>
              <ul className="space-y-1 font-mono text-[11px]">
                {rows.slice(0, 20).map((row) => (
                  <li
                    key={row.id}
                    className="rounded-xl bg-black/20 px-2.5 py-2 text-zinc-400"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate ${row.ok ? 'text-zinc-200' : 'text-red-300'}`}>
                        {row.label}
                      </span>
                      <span className="shrink-0 font-semibold text-zinc-100">
                        {formatMs(row.durationMs)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-zinc-500">
                      <span>{row.model}</span>
                      <span>think:{row.thinkTokens}</span>
                      {row.attempts.length > 1 && (
                        <span className="text-amber-400">
                          {row.attempts.map((a) => `${a.status}(${formatMs(a.durationMs)})`).join(' → ')}
                        </span>
                      )}
                      {row.error && (
                        <span className="truncate text-red-400">{row.error}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
