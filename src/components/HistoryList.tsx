import { useMemo, useState } from 'react';
import { Search, Star, Trash2 } from 'lucide-react';
import type { HistoryItem } from '../../shared/types';

interface HistoryListProps {
  items: HistoryItem[];
  onlyFavorites?: boolean;
  onSelect: (item: HistoryItem) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
}

export function HistoryList({
  items,
  onlyFavorites = false,
  onSelect,
  onToggleFavorite,
  onDelete,
}: HistoryListProps) {
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const base = onlyFavorites ? items.filter((i) => i.favorite) : items;
    const q = filter.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.card.main.toLowerCase().includes(q) ||
        item.card.detectedInput.toLowerCase().includes(q)
    );
  }, [items, onlyFavorites, filter]);

  if (items.length === 0 || (onlyFavorites && items.every((i) => !i.favorite))) {
    return (
      <div className="rounded-2xl border border-white/[0.06] bg-[#151923]/60 px-5 py-10 text-center">
        <p className="text-sm font-medium text-zinc-300">
          {onlyFavorites ? 'У слоўнічку пакуль пуста' : 'Гісторыя пакуль пустая'}
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          {onlyFavorites
            ? 'Націсьні зорачку на картцы, каб захаваць слова ці фразу для паўтору.'
            : 'Увядзі слова або фразу вышэй — усе запыты будуць захоўвацца тут.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.length > 5 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Фільтр па слове..."
            className="h-10 w-full rounded-xl border border-white/[0.07] bg-[#151923] pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/40 focus:outline-none"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">Нічога не знойдзена</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-[#151923] px-3.5 py-3 transition hover:border-white/[0.12]"
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-[15px] font-medium text-zinc-100">
                  {item.card.main}
                </div>
                <div className="mt-0.5 truncate text-xs text-zinc-500">
                  {item.card.detectedInput}
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(item.id)}
                  aria-label="Слоўнічак"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                    item.favorite
                      ? 'text-amber-400'
                      : 'text-zinc-600 hover:text-zinc-300'
                  }`}
                >
                  <Star className={`h-4 w-4 ${item.favorite ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  aria-label="Выдаліць"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 transition hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
