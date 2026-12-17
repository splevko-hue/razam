import { useState } from 'react';
import { Lock } from 'lucide-react';
import { verifyPin } from '../lib/api';
import { setSavedPin } from '../lib/storage';

interface PinGateProps {
  onUnlocked: () => void;
}

export function PinGate({ onUnlocked }: PinGateProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pin.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    const res = await verifyPin(trimmed);
    setSubmitting(false);
    if (res.ok) {
      setSavedPin(trimmed);
      onUnlocked();
    } else {
      setError(res.error || 'Няправільны PIN-код');
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0d0f14] px-5">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xs space-y-5 rounded-2xl border border-white/[0.08] bg-[#151923] p-6 shadow-2xl"
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold text-zinc-100">Razam</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Увядзі сямейны код доступу
          </p>
        </div>

        <input
          type="password"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN-код"
          className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#0d0f14] px-3.5 text-center text-base tracking-widest text-zinc-100 placeholder:tracking-normal placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
        />

        {error && (
          <p className="text-center text-xs text-red-400">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting || !pin.trim()}
          className="h-11 w-full rounded-xl bg-amber-500 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-40"
        >
          {submitting ? 'Правяраю...' : 'Увайсьці'}
        </button>
      </form>
    </div>
  );
}
