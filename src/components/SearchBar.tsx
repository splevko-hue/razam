import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, Square, X } from 'lucide-react';
import { VoiceRecorder, type RecordedAudio } from '../lib/audio';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmitText: (text: string) => void;
  onSubmitAudio: (audio: RecordedAudio) => void;
  onVoiceError: (message: string) => void;
  loading: boolean;
  autoFocus?: boolean;
}

export function SearchBar({
  value,
  onChange,
  onSubmitText,
  onSubmitAudio,
  onVoiceError,
  loading,
  autoFocus = true,
}: SearchBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  // Auto-grow textarea up to 4 lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  // Recording timer
  useEffect(() => {
    if (!recording) {
      setSeconds(0);
      return;
    }
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Clean up recorder on unmount
  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
    };
  }, []);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    onSubmitText(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const startRecording = async () => {
    if (loading || recording) return;
    try {
      const recorder = new VoiceRecorder();
      recorderRef.current = recorder;
      await recorder.start();
      setRecording(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Няма доступу да мікрафона';
      onVoiceError(message);
    }
  };

  const stopAndSendRecording = async () => {
    if (!recording || !recorderRef.current) return;
    setRecording(false);
    try {
      const audio = await recorderRef.current.stop();
      onSubmitAudio(audio);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не ўдалося запісаць голас';
      onVoiceError(message);
    }
  };

  const cancelRecording = () => {
    recorderRef.current?.cancel();
    setRecording(false);
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (recording) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-[#151923] px-4 py-3 shadow-lg shadow-amber-500/5">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-500" />
          </span>
          <div>
            <div className="text-sm font-medium text-zinc-100">
              Слухаю... {formatTime(seconds)}
            </div>
            <div className="text-xs text-zinc-400">
              Гавары па-расейску, па-беларуску ці ўперамешку
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Скасаваць запіс"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/90 text-zinc-400 transition active:scale-95 hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={stopAndSendRecording}
            aria-label="Спыніць і адправіць"
            className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-sm font-semibold text-zinc-950 transition active:scale-95 hover:bg-amber-400"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Гатова
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#151923] p-2 shadow-lg shadow-black/30 focus-within:border-amber-500/45 transition-colors">
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
          placeholder="Слова, фраза ці сказ..."
          className="max-h-[120px] min-h-[42px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[16px] leading-snug text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-60"
        />

        {value.trim().length > 0 && !loading && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              textareaRef.current?.focus();
            }}
            aria-label="Ачысьціць"
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-white/[0.05] hover:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={startRecording}
          disabled={loading}
          aria-label="Галасавы ўвод"
          className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 transition active:scale-95 hover:bg-white/[0.1] hover:text-amber-300 disabled:opacity-40"
        >
          <Mic className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={loading || !value.trim()}
          aria-label="Перакласьці"
          className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-zinc-950 transition active:scale-95 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-600"
        >
          <ArrowUp className="h-5 w-5 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}
