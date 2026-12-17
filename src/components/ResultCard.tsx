import { useState } from 'react';
import { Activity, Check, ChevronDown, Copy, Info, Send, Star } from 'lucide-react';
import type { RequestMetrics, TranslationCard } from '../../shared/types';

interface ResultCardProps {
  card: TranslationCard;
  metrics?: RequestMetrics;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onFollowUp: (question: string) => void;
  loading: boolean;
}

const MODE_LABELS: Record<TranslationCard['mode'], string> = {
  word: 'Слова',
  phrase: 'Фраза',
  check: 'Праверка',
};

const VOWEL_RE = /[аеёіоуыэюя]/gi;

/**
 * Renders text cleanly. When `enabled` and `stressHighlight` matches `text`
 * (e.g. "В[ы]ключы, кал[і] л[а]ска, сьвятл[о]"), gently highlights each stressed
 * vowel in warm amber without breaking words or adding noisy symbols.
 * Deterministically skips words with <= 1 vowel (што, сто, дом) or containing ё.
 */
function StressedText({
  text,
  stressHighlight,
  enabled = true,
}: {
  text: string;
  stressHighlight?: string;
  enabled?: boolean;
}) {
  if (!enabled || !stressHighlight) return <>{text}</>;

  const stripped = stressHighlight.replace(/\[([^\]]+)\]/g, '$1');
  if (stripped.toLowerCase() !== text.toLowerCase()) {
    return <>{text}</>;
  }

  // Split into word tokens (keeping brackets inside words) and non-word separators
  const tokens = stressHighlight.split(/([^\p{L}\[\]'’-]+)/u);

  return (
    <>
      {tokens.map((token, tIdx) => {
        if (!token.includes('[')) {
          return <span key={tIdx}>{token}</span>;
        }
        const cleanWord = token.replace(/\[([^\]]+)\]/g, '$1');
        const vowelCount = (cleanWord.match(VOWEL_RE) || []).length;
        const hasYo = /[ёЁ]/.test(cleanWord);

        if (vowelCount <= 1 || hasYo) {
          return <span key={tIdx}>{cleanWord}</span>;
        }

        const parts = token.split(/(\[[^\]]+\])/g);
        return (
          <span key={tIdx}>
            {parts.map((part, pIdx) => {
              if (part.startsWith('[') && part.endsWith(']')) {
                return (
                  <span
                    key={pIdx}
                    className="text-amber-300"
                    title="Націскная галосная"
                  >
                    {part.slice(1, -1)}
                  </span>
                );
              }
              return <span key={pIdx}>{part}</span>;
            })}
          </span>
        );
      })}
    </>
  );
}

export function ResultCard({
  card,
  metrics,
  isFavorite,
  onToggleFavorite,
  onFollowUp,
  loading,
}: ResultCardProps) {
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [followUpText, setFollowUpText] = useState('');
  const [showMetrics, setShowMetrics] = useState(false);
  const [showStress, setShowStress] = useState(true);

  const formatMs = (ms?: number) => {
    if (ms == null) return '—';
    return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(text);
      window.setTimeout(() => {
        setCopiedText((prev) => (prev === text ? null : prev));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const submitFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = followUpText.trim();
    if (!trimmed || loading) return;
    onFollowUp(trimmed);
    setFollowUpText('');
  };

  return (
    <article className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#151923] p-4 sm:p-5 shadow-xl shadow-black/30">
      {/* Top meta row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {MODE_LABELS[card.mode]}
            </span>
            {card.verdict && (
              <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                {card.verdict}
              </span>
            )}
          </div>
          {card.detectedInput && (
            <p className="truncate text-xs text-zinc-500">
              «{card.detectedInput}»
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {card.stressHighlight && (
            <button
              type="button"
              onClick={() => setShowStress((v) => !v)}
              title={showStress ? 'Схаваць націскі' : 'Паказаць націскі'}
              className={`flex h-9 items-center justify-center rounded-xl px-2.5 text-xs font-medium transition active:scale-95 ${
                showStress
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-white/[0.05] text-zinc-500 hover:bg-white/[0.09] hover:text-zinc-300'
              }`}
            >
              Нац<span className={showStress ? 'text-amber-200 underline underline-offset-2' : ''}>і</span>ск
            </button>
          )}
          <button
            type="button"
            onClick={() => copyText(card.main)}
            aria-label="Скапіяваць"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-400 transition active:scale-95 hover:bg-white/[0.09] hover:text-zinc-100"
          >
            {copiedText === card.main ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Прыбраць са слоўнічка' : 'Захаваць у слоўнічак'}
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition active:scale-95 ${
              isFavorite
                ? 'bg-amber-500/20 text-amber-400'
                : 'bg-white/[0.05] text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100'
            }`}
          >
            <Star className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Belarusian answer */}
      <div className="space-y-1.5">
        <h2 className="text-2xl sm:text-[26px] font-semibold leading-snug tracking-tight text-zinc-50">
          <StressedText
            text={card.main}
            stressHighlight={card.stressHighlight}
            enabled={showStress}
          />
        </h2>
        {card.grammar && (
          <p className="text-xs leading-relaxed text-zinc-400">{card.grammar}</p>
        )}
      </div>

      {/* Alternatives */}
      {card.alternatives.length > 0 && (
        <section className="space-y-2 border-t border-white/[0.06] pt-3.5">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Іншыя варыянты
          </h3>
          <div className="space-y-2">
            {card.alternatives.map((alt, idx) => (
              <button
                key={`${alt.text}-${idx}`}
                type="button"
                onClick={() => copyText(alt.text)}
                className="group flex w-full items-start justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 text-left transition hover:bg-white/[0.06] active:scale-[0.99]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-medium text-zinc-100">
                      <StressedText
                        text={alt.text}
                        stressHighlight={alt.stressHighlight}
                        enabled={showStress}
                      />
                    </span>
                    <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[11px] font-medium text-amber-300/90">
                      {alt.tag}
                    </span>
                  </div>
                  {alt.hint && (
                    <p className="text-xs text-zinc-400">{alt.hint}</p>
                  )}
                </div>
                <span className="mt-0.5 shrink-0 text-zinc-600 group-hover:text-zinc-400">
                  {copiedText === alt.text ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Examples */}
      {card.examples.length > 0 && (
        <section className="space-y-2 border-t border-white/[0.06] pt-3.5">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Прыклады
          </h3>
          <ul className="space-y-2">
            {card.examples.map((ex, idx) => (
              <li
                key={idx}
                className="border-l-2 border-amber-500/40 pl-3 text-[15px] leading-relaxed text-zinc-200"
              >
                <div>{ex.be}</div>
                {ex.ru && (
                  <div className="mt-0.5 text-xs text-zinc-500">{ex.ru}</div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Note */}
      {card.note && (
        <section className="flex items-start gap-2.5 rounded-xl border border-amber-500/15 bg-amber-500/[0.06] px-3 py-2.5 text-xs leading-relaxed text-amber-100/90">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>{card.note}</p>
        </section>
      )}

      {/* Quick follow-up */}
      <form
        onSubmit={submitFollowUp}
        className="flex items-center gap-2 border-t border-white/[0.06] pt-3"
      >
        <input
          type="text"
          value={followUpText}
          onChange={(e) => setFollowUpText(e.target.value)}
          disabled={loading}
          placeholder="Удакладніць (напр. мякчэй, у множным ліку)..."
          className="h-9 flex-1 rounded-xl bg-white/[0.04] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:bg-white/[0.07] focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={loading || !followUpText.trim()}
          aria-label="Удакладніць"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-200 transition hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-35"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {/* Per-request timing telemetry */}
      {metrics && (
        <div className="border-t border-white/[0.05] pt-2.5">
          <button
            type="button"
            onClick={() => setShowMetrics((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-[11px] font-mono text-zinc-500 transition hover:text-zinc-300"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Activity className="h-3 w-3 shrink-0" />
              <span>{formatMs(metrics.totalClientMs ?? metrics.totalServerMs)}</span>
              <span>·</span>
              <span className="truncate">{metrics.model}</span>
              {metrics.attempts.length > 1 && (
                <span className="rounded bg-amber-500/15 px-1 text-[10px] text-amber-300">
                  {metrics.attempts.length} спробы
                </span>
              )}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                showMetrics ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showMetrics && (
            <div className="mt-2 space-y-1.5 rounded-xl bg-black/25 p-2.5 font-mono text-[11px] text-zinc-400">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>Усяго: {formatMs(metrics.totalClientMs)}</span>
                <span>Сэрвэр/API: {formatMs(metrics.totalServerMs)}</span>
                <span>Сетка: {formatMs(metrics.networkMs)}</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-500">
                <span>in: {metrics.promptTokens ?? '—'} tok</span>
                <span>out: {metrics.outputTokens ?? '—'} tok</span>
                <span>think: {metrics.thoughtsTokens ?? 0} tok</span>
              </div>
              {metrics.attempts.length > 0 && (
                <div className="space-y-0.5 border-t border-white/[0.06] pt-1.5">
                  {metrics.attempts.map((a, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <span className={a.ok ? 'text-emerald-400/90' : 'text-amber-400/90'}>
                        {i + 1}. {a.model} → {a.status}
                      </span>
                      <span>{formatMs(a.durationMs)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
