import type { HistoryItem, RequestMetrics, TranslationCard } from '../../shared/types';

const HISTORY_KEY = 'razam_history_v1';
const PIN_KEY = 'razam_pin_v1';
const MODEL_KEY = 'razam_model_v1';
const MAX_HISTORY = 150;

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // ignore storage quota errors
  }
}

export function addCardToHistory(
  current: HistoryItem[],
  card: TranslationCard,
  metrics?: RequestMetrics
): { item: HistoryItem; next: HistoryItem[] } {
  const normalizedMain = card.main.trim().toLowerCase();
  const existing = current.find(
    (entry) =>
      entry.card.main.trim().toLowerCase() === normalizedMain &&
      entry.card.detectedInput.trim().toLowerCase() === card.detectedInput.trim().toLowerCase()
  );

  const item: HistoryItem = {
    id: existing?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    favorite: existing?.favorite ?? false,
    card,
    metrics,
  };

  const filtered = current.filter((entry) => entry.id !== item.id);
  const next = [item, ...filtered].slice(0, MAX_HISTORY);
  saveHistory(next);
  return { item, next };
}

export function toggleFavoriteInHistory(
  current: HistoryItem[],
  id: string
): HistoryItem[] {
  const next = current.map((entry) =>
    entry.id === id ? { ...entry, favorite: !entry.favorite } : entry
  );
  saveHistory(next);
  return next;
}

export function removeFromHistory(
  current: HistoryItem[],
  id: string
): HistoryItem[] {
  const next = current.filter((entry) => entry.id !== id);
  saveHistory(next);
  return next;
}

export function getSavedPin(): string {
  try {
    return localStorage.getItem(PIN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedPin(pin: string): void {
  try {
    if (pin) {
      localStorage.setItem(PIN_KEY, pin);
    } else {
      localStorage.removeItem(PIN_KEY);
    }
  } catch {
    // ignore
  }
}

export function getSelectedModel(): string {
  try {
    return localStorage.getItem(MODEL_KEY) || '';
  } catch {
    return '';
  }
}

export function setSelectedModel(model: string): void {
  try {
    if (model) {
      localStorage.setItem(MODEL_KEY, model);
    } else {
      localStorage.removeItem(MODEL_KEY);
    }
  } catch {
    // ignore
  }
}
