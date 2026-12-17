import { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Gauge } from 'lucide-react';
import type { HistoryItem } from '../../shared/types';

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

export function StatsPanel({
  items,
  selectedModel,
  onSelectModel,
}: StatsPanelProps) {
  const [copied, setCopied] = useState(false);

  const measured = useMemo(
    () => items.filter((i) => i.metrics),
    [items]
  );

  const summary = useMemo(() => {
    const clientTimes = measured.map(
      (i) => i.metrics!.totalClientMs ?? i.metrics!.totalServerMs
    );
    const serverTimes = measured.map((i) => i.metrics!.totalServerMs);
    const fallbackCount = measured.filter(
      (i) => (i.metrics?.attempts.length ?? 0) > 1
    ).length;

    const byModel = new Map<
      string,
      {
        model: string;
        count: number;
        times: number[];
        serverTimes: number[];
        thinkTokens: number[];
        retries: number;
      }
    >();

    for (const item of measured) {
      const m = item.metrics!;
      const entry = byModel.get(m.model) || {
        model: m.model,
        count: 0,
        times: [],
        serverTimes: [],
        thinkTokens: [],
        retries: 0,
      };
      entry.count += 1;
      entry.times.push(m.totalClientMs ?? m.totalServerMs);
      entry.serverTimes.push(m.totalServerMs);
      entry.thinkTokens.push(m.thoughtsTokens ?? 0);
      if (m.attempts.length > 1) entry.retries += 1;
      byModel.set(m.model, entry);
    }

    const models = Array.from(byModel.values())
      .map((entry) => ({
        model: entry.model,
        count: entry.count,
        p50: median(entry.times),
        avg: Math.round(entry.times.reduce((a, b) => a + b, 0) / entry.count),
        avgServer: Math.round(
          entry.serverTimes.reduce((a, b) => a + b, 0) / entry.count
        ),
        avgThink: Math.round(
          entry.thinkTokens.reduce((a, b) => a + b, 0) / entry.count
        ),
        retries: entry.retries,
      }))
      .sort((a, b) => a.p50 - b.p50);

    return {
      count: measured.length,
      p50: median(clientTimes),
      avg:
        clientTimes.length > 0
          ? Math.round(clientTimes.reduce((a, b) => a + b, 0) / clientTimes.length)
          : 0,
      avgServer:
        serverTimes.length > 0
          ? Math.round(serverTimes.reduce((a, b) => a + b, 0) / serverTimes.length)
          : 0,
      min: clientTimes.length > 0 ? Math.min(...clientTimes) : 0,
      max: clientTimes.length > 0 ? Math.max(...clientTimes) : 0,
      fallbackCount,
      models,
    };
  }, [measured]);

  const copyReport = async () => {
    const payload = {
      selectedModel: selectedModel || 'auto',
      summary: {
        count: summary.count,
        p50Ms: summary.p50,
        avgMs: summary.avg,
        avgServerMs: summary.avgServer,
        minMs: summary.min,
        maxMs: summary.max,
        fallbackCount: summary.fallbackCount,
      },
      byModel: summary.models,
      recent: measured.slice(0, 25).map((item) => ({
        ts: new Date(item.createdAt).toISOString(),
        mode: item.card.mode,
        inputLen: item.card.detectedInput.length,
        ...item.metrics,
      })),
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
            Статыстыка хуткасьці ({summary.count})
          </div>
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
                <div className="text-[10px] uppercase text-zinc-500">Fallback / 503</div>
                <div className="mt-0.5 text-base font-semibold text-amber-300">
                  {summary.fallbackCount}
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
                {measured.slice(0, 15).map((item) => {
                  const m = item.metrics!;
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl bg-black/20 px-2.5 py-2 text-zinc-400"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-zinc-200">
                          {item.card.detectedInput}
                        </span>
                        <span className="shrink-0 font-semibold text-zinc-100">
                          {formatMs(m.totalClientMs ?? m.totalServerMs)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-zinc-500">
                        <span>{m.model}</span>
                        <span>api:{formatMs(m.totalServerMs)}</span>
                        <span>think:{m.thoughtsTokens ?? 0}</span>
                        {m.attempts.length > 1 && (
                          <span className="text-amber-400">
                            {m.attempts.map((a) => `${a.status}(${formatMs(a.durationMs)})`).join(' → ')}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
