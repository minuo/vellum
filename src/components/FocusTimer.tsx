import { useEffect, useRef, useState } from 'react';
import { Coffee, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { formatTimerSeconds, TimerPhase } from '../hooks/useFocusTimer';

interface FocusTimerProps {
  phase: TimerPhase;
  durationSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  isActivated: boolean;
  completedSessions: number;
  onStart: (minutes?: number, phase?: TimerPhase) => void;
  onToggleRunPause: () => void;
  onReset: (deactivate?: boolean) => void;
  onSelectPreset: (minutes: number, phase: TimerPhase) => void;
}

const FOCUS_PRESETS = [15, 25, 50];
const BREAK_PRESETS = [5, 15];

export function FocusTimer({
  phase,
  durationSeconds,
  remainingSeconds,
  isRunning,
  isActivated,
  completedSessions,
  onStart,
  onToggleRunPause,
  onReset,
  onSelectPreset,
}: FocusTimerProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(() =>
    String(Math.max(1, Math.round(durationSeconds / 60)))
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (popoverOpen) {
      setCustomMinutes(String(Math.max(1, Math.round(durationSeconds / 60))));
    }
  }, [popoverOpen, durationSeconds]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  const progressPercent =
    durationSeconds > 0
      ? Math.min(100, Math.max(0, ((durationSeconds - remainingSeconds) / durationSeconds) * 100))
      : 0;

  return (
    <div ref={containerRef} className="relative shrink-0">
      {!isActivated ? (
        <button
          type="button"
          onClick={() => setPopoverOpen((prev) => !prev)}
          title="Open Pomodoro focus timer"
          aria-expanded={popoverOpen}
          aria-label="Pomodoro focus timer"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Timer className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Timer</span>
        </button>
      ) : (
        <div
          className={`flex items-center rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            isRunning
              ? phase === 'focus'
                ? 'border-blue-500/40 bg-blue-50/70 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                : 'border-emerald-500/40 bg-emerald-50/70 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => setPopoverOpen((prev) => !prev)}
            title="Configure focus timer"
            aria-expanded={popoverOpen}
            className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 hover:opacity-80 transition-opacity cursor-pointer"
          >
            {phase === 'break' ? (
              <Coffee className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Timer className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="font-mono tabular-nums tracking-tight">
              {formatTimerSeconds(remainingSeconds)}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleRunPause}
            title={isRunning ? 'Pause timer' : 'Resume timer'}
            aria-label={isRunning ? 'Pause timer' : 'Resume timer'}
            className="p-1.5 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            {isRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>

          <button
            type="button"
            onClick={() => onReset(true)}
            title="Stop and close timer"
            aria-label="Stop and close timer"
            className="pr-2 pl-1 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 rounded-r-lg transition-colors cursor-pointer"
          >
            <X className="h-3 w-3 opacity-70" />
          </button>
        </div>
      )}

      {/* Timer Popover Controls */}
      {popoverOpen && (
        <div
          role="dialog"
          aria-label="Pomodoro timer settings"
          className="fixed right-3 top-14 sm:absolute sm:right-0 sm:top-auto sm:mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] p-4 shadow-xl z-50"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {phase === 'focus' ? 'Deep Work Timer' : 'Break Timer'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {completedSessions} {completedSessions === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          {/* Large Countdown Readout */}
          <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAFAFA] dark:bg-[#0D1117] px-3 py-3 text-center">
            <div className="font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {formatTimerSeconds(remainingSeconds)}
            </div>
            <div className="mt-2 h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${progressPercent}%` }}
                className={`h-full transition-all duration-300 ${
                  phase === 'focus' ? 'bg-blue-600' : 'bg-emerald-600'
                }`}
              />
            </div>
          </div>

          {/* Primary Play / Pause / Reset Actions */}
          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!isActivated) {
                  onStart(durationSeconds / 60, phase);
                } else {
                  onToggleRunPause();
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isRunning ? 'Pause' : isActivated && remainingSeconds > 0 ? 'Resume' : 'Start Focus'}</span>
            </button>
            <button
              type="button"
              onClick={() => onReset(false)}
              title="Reset current timer"
              aria-label="Reset timer"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Focus Duration Presets */}
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Start focus session
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {FOCUS_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    onSelectPreset(mins, 'focus');
                    setPopoverOpen(false);
                  }}
                  className={`px-2 py-1 rounded-md border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    phase === 'focus' && durationSeconds === mins * 60 && isActivated
                      ? 'border-blue-500/50 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>

            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-2.5 mb-1.5">
              Take a break
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BREAK_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    onSelectPreset(mins, 'break');
                    setPopoverOpen(false);
                  }}
                  className={`px-2 py-1 rounded-md border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    phase === 'break' && durationSeconds === mins * 60 && isActivated
                      ? 'border-emerald-500/50 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {mins}m break
                </button>
              ))}
            </div>

            {/* Custom Duration Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number.parseInt(customMinutes.trim(), 10);
                if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 180) {
                  onSelectPreset(parsed, 'focus');
                  setPopoverOpen(false);
                }
              }}
              className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center gap-1.5"
            >
              <label
                htmlFor="custom-focus-minutes"
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Custom
              </label>
              <input
                id="custom-focus-minutes"
                type="number"
                min={1}
                max={180}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                onFocus={(e) => e.target.select()}
                aria-label="Custom focus duration in minutes"
                className="w-14 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117] text-xs text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:border-blue-500"
              />
              <span className="text-[11px] text-slate-400 dark:text-slate-500">min</span>
              <button
                type="submit"
                className="ml-auto px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
