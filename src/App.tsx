import { useEffect, useState } from 'react';
import { BarChart3, BookMarked, Clock, Search } from 'lucide-react';
import type { HistoryItem } from '../shared/types';
import { HistoryList } from './components/HistoryList';
import { PinGate } from './components/PinGate';
import { ResultCard } from './components/ResultCard';
import { SearchBar } from './components/SearchBar';
import { StatsPanel } from './components/StatsPanel';
import { checkAuth, requestTranslation } from './lib/api';
import type { RecordedAudio } from './lib/audio';
import {
  addCardToHistory,
  getSelectedModel,
  loadHistory,
  removeFromHistory,
  setSavedPin,
  setSelectedModel,
  toggleFavoriteInHistory,
} from './lib/storage';

type Tab = 'search' | 'favorites' | 'history' | 'stats';

const QUICK_EXAMPLES = [
  'поскользнулся',
  'выключи свет и закрой форточку',
  'мне сейчас некогда',
  'Я сёньня стаміўся, пайду спаць параньш',
];

function CardSkeleton() {
  return (
    <div className="animate-pulse space-y-4 rounded-2xl border border-white/[0.06] bg-[#151923] p-5">
      <div className="flex items-center justify-between">
        <div className="h-4 w-20 rounded bg-white/[0.07]" />
        <div className="flex gap-2">
          <div className="h-8 w-8 rounded-xl bg-white/[0.06]" />
          <div className="h-8 w-8 rounded-xl bg-white/[0.06]" />
        </div>
      </div>
      <div className="h-8 w-3/4 rounded-lg bg-white/[0.09]" />
      <div className="space-y-2 border-t border-white/[0.05] pt-4">
        <div className="h-11 w-full rounded-xl bg-white/[0.04]" />
        <div className="h-11 w-full rounded-xl bg-white/[0.04]" />
      </div>
      <div className="space-y-2 border-t border-white/[0.05] pt-4">
        <div className="h-4 w-5/6 rounded bg-white/[0.05]" />
        <div className="h-4 w-4/6 rounded bg-white/[0.05]" />
      </div>
    </div>
  );
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [locked, setLocked] = useState(false);

  const [tab, setTab] = useState<Tab>('search');
  const [query, setQuery] = useState('');
  const [selectedModel, setSelectedModelState] = useState<string>(() => getSelectedModel());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkAuth()
      .then((status) => {
        setLocked(status.pinRequired && !status.authorized);
      })
      .catch(() => {
        setLocked(false);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const activeItem = history.find((h) => h.id === activeId) ?? null;
  const favoritesCount = history.filter((h) => h.favorite).length;

  const handleApiError = (err: unknown) => {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      setSavedPin('');
      setLocked(true);
      return;
    }
    setError(err instanceof Error ? err.message : 'Нешта пайшло ня так');
  };

  const handleSelectModel = (model: string) => {
    setSelectedModelState(model);
    setSelectedModel(model);
  };

  const runTextQuery = async (text: string) => {
    setTab('search');
    setQuery(text);
    setError(null);
    setLoading(true);
    try {
      const { card, metrics } = await requestTranslation({
        text,
        model: selectedModel || undefined,
      });
      const { item, next } = addCardToHistory(history, card, metrics);
      setHistory(next);
      setActiveId(item.id);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  const runAudioQuery = async (audio: RecordedAudio) => {
    setTab('search');
    setError(null);
    setLoading(true);
    try {
      const { card, metrics } = await requestTranslation({
        audioBase64: audio.base64,
        audioMimeType: audio.mimeType,
        model: selectedModel || undefined,
      });
      setQuery(card.detectedInput);
      const { item, next } = addCardToHistory(history, card, metrics);
      setHistory(next);
      setActiveId(item.id);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  const runFollowUp = async (question: string) => {
    if (!activeItem) return;
    setError(null);
    setLoading(true);
    try {
      const { card, metrics } = await requestTranslation({
        followUp: question,
        model: selectedModel || undefined,
        previousContext: {
          input: activeItem.card.detectedInput,
          main: activeItem.card.main,
        },
      });
      const { item, next } = addCardToHistory(history, card, metrics);
      setHistory(next);
      setActiveId(item.id);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFavorite = (id: string) => {
    setHistory((prev) => toggleFavoriteInHistory(prev, id));
  };

  const handleDeleteItem = (id: string) => {
    setHistory((prev) => removeFromHistory(prev, id));
    if (activeId === id) setActiveId(null);
  };

  const handleSelectItem = (item: HistoryItem) => {
    setActiveId(item.id);
    setQuery(item.card.detectedInput);
    setError(null);
    setTab('search');
  };

  if (!authChecked) {
    return <div className="min-h-dvh bg-[#0d0f14]" />;
  }

  if (locked) {
    return <PinGate onUnlocked={() => setLocked(false)} />;
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 safe-top safe-bottom">
      {/* Compact Header */}
      <header className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setTab('search');
            setActiveId(null);
            setQuery('');
            setError(null);
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-base font-bold text-amber-400">
            Р
          </span>
          <div>
            <div className="text-base font-semibold leading-tight text-zinc-100">
              Razam
            </div>
            <div className="text-[11px] leading-tight text-zinc-500">
              тарашкевіца
            </div>
          </div>
        </button>

        {/* Navigation pills */}
        <nav className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#151923] p-1">
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tab === 'search'
                ? 'bg-white/[0.1] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Пошук
          </button>
          <button
            type="button"
            onClick={() => setTab('favorites')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tab === 'favorites'
                ? 'bg-white/[0.1] text-amber-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            Слоўнічак
            {favoritesCount > 0 && (
              <span className="rounded bg-amber-500/20 px-1 text-[10px] text-amber-300">
                {favoritesCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            aria-label="Гісторыя"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
              tab === 'history'
                ? 'bg-white/[0.1] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTab('stats')}
            aria-label="Статыстыка і мадэлі"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
              tab === 'stats'
                ? 'bg-white/[0.1] text-amber-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 space-y-4">
        {tab === 'search' && (
          <>
            <SearchBar
              value={query}
              onChange={setQuery}
              onSubmitText={runTextQuery}
              onSubmitAudio={runAudioQuery}
              onVoiceError={(msg) => setError(msg)}
              loading={loading}
            />

            {error && (
              <div className="rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}

            {loading && <CardSkeleton />}

            {!loading && activeItem && (
              <ResultCard
                card={activeItem.card}
                metrics={activeItem.metrics}
                isFavorite={activeItem.favorite}
                onToggleFavorite={() => handleToggleFavorite(activeItem.id)}
                onFollowUp={runFollowUp}
                loading={loading}
              />
            )}

            {!loading && !activeItem && (
              <div className="space-y-5 pt-2">
                {/* Quick examples */}
                <section className="space-y-2">
                  <h2 className="px-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Паспрабуй
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_EXAMPLES.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => runTextQuery(example)}
                        className="rounded-xl border border-white/[0.06] bg-[#151923] px-3 py-2 text-left text-xs text-zinc-300 transition hover:border-amber-500/35 hover:text-zinc-100 active:scale-[0.98]"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Recent 5 queries */}
                {history.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Апошнія запыты
                      </h2>
                      {history.length > 5 && (
                        <button
                          type="button"
                          onClick={() => setTab('history')}
                          className="text-xs text-amber-400/90 hover:text-amber-300"
                        >
                          Усе ({history.length})
                        </button>
                      )}
                    </div>
                    <HistoryList
                      items={history.slice(0, 5)}
                      onSelect={handleSelectItem}
                      onToggleFavorite={handleToggleFavorite}
                      onDelete={handleDeleteItem}
                    />
                  </section>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'favorites' && (
          <HistoryList
            items={history}
            onlyFavorites
            onSelect={handleSelectItem}
            onToggleFavorite={handleToggleFavorite}
            onDelete={handleDeleteItem}
          />
        )}

        {tab === 'history' && (
          <HistoryList
            items={history}
            onSelect={handleSelectItem}
            onToggleFavorite={handleToggleFavorite}
            onDelete={handleDeleteItem}
          />
        )}

        {tab === 'stats' && (
          <StatsPanel
            items={history}
            selectedModel={selectedModel}
            onSelectModel={handleSelectModel}
          />
        )}
      </main>
    </div>
  );
}
