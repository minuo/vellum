import { useCallback, useEffect, useRef, useState } from 'react';

export type TimerPhase = 'focus' | 'break';

interface StoredTimerState {
  phase: TimerPhase;
  durationSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  isActivated: boolean;
  endTimestampMs: number | null;
  completedSessions: number;
}

const STORAGE_KEY = 'vellum_pomodoro_timer_v1';
const DEFAULT_FOCUS_MINUTES = 25;
const DEFAULT_BREAK_MINUTES = 5;

const DEFAULT_STATE: StoredTimerState = {
  phase: 'focus',
  durationSeconds: DEFAULT_FOCUS_MINUTES * 60,
  remainingSeconds: DEFAULT_FOCUS_MINUTES * 60,
  isRunning: false,
  isActivated: false,
  endTimestampMs: null,
  completedSessions: 0,
};

interface InitialTimerResult {
  state: StoredTimerState;
  expiredWhileClosedPhase: TimerPhase | null;
}

function readInitialTimerState(): InitialTimerResult {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: DEFAULT_STATE, expiredWhileClosedPhase: null };
    const parsed = JSON.parse(raw) as Partial<StoredTimerState>;

    const phase: TimerPhase = parsed.phase === 'break' ? 'break' : 'focus';
    const durationSeconds =
      typeof parsed.durationSeconds === 'number' && parsed.durationSeconds > 0
        ? parsed.durationSeconds
        : DEFAULT_FOCUS_MINUTES * 60;
    const completedSessions =
      typeof parsed.completedSessions === 'number' && parsed.completedSessions >= 0
        ? parsed.completedSessions
        : 0;
    const isActivated = Boolean(parsed.isActivated);

    if (parsed.isRunning && typeof parsed.endTimestampMs === 'number') {
      const remaining = Math.max(0, Math.ceil((parsed.endTimestampMs - Date.now()) / 1000));
      if (remaining === 0) {
        return {
          state: {
            phase,
            durationSeconds,
            remainingSeconds: 0,
            isRunning: false,
            isActivated: true,
            endTimestampMs: null,
            completedSessions: phase === 'focus' ? completedSessions + 1 : completedSessions,
          },
          expiredWhileClosedPhase: phase,
        };
      }
      return {
        state: {
          phase,
          durationSeconds,
          remainingSeconds: remaining,
          isRunning: true,
          isActivated: true,
          endTimestampMs: parsed.endTimestampMs,
          completedSessions,
        },
        expiredWhileClosedPhase: null,
      };
    }

    const remainingSeconds =
      typeof parsed.remainingSeconds === 'number' && parsed.remainingSeconds >= 0
        ? parsed.remainingSeconds
        : durationSeconds;

    return {
      state: {
        phase,
        durationSeconds,
        remainingSeconds,
        isRunning: false,
        isActivated,
        endTimestampMs: null,
        completedSessions,
      },
      expiredWhileClosedPhase: null,
    };
  } catch {
    return { state: DEFAULT_STATE, expiredWhileClosedPhase: null };
  }
}

function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Gentle C5 -> E5 -> G5 soft harmonic chime
    playTone(523.25, 0, 0.55);
    playTone(659.25, 0.22, 0.6);
    playTone(783.99, 0.44, 0.85);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useFocusTimer() {
  const initialRef = useRef<InitialTimerResult | null>(null);
  if (initialRef.current === null) {
    initialRef.current = readInitialTimerState();
  }

  const [state, setState] = useState<StoredTimerState>(() => initialRef.current!.state);
  const [completedAlertPhase, setCompletedAlertPhase] = useState<TimerPhase | null>(
    () => initialRef.current!.expiredWhileClosedPhase
  );
  const baseTitleRef = useRef<string>(
    typeof document !== 'undefined' ? document.title : 'Vellum'
  );

  // Play completion chime once on mount if a running timer expired while the tab was closed
  useEffect(() => {
    if (initialRef.current?.expiredWhileClosedPhase) {
      playCompletionChime();
      initialRef.current = { ...initialRef.current, expiredWhileClosedPhase: null };
    }
  }, []);

  // Persist timer state across notes & reloads
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Keep page title updated while timer is running
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (state.isRunning) {
      const prefix = state.phase === 'focus' ? 'Focus' : 'Break';
      document.title = `${formatTimerSeconds(state.remainingSeconds)} (${prefix}) — Vellum`;
    } else {
      document.title = baseTitleRef.current;
    }
    return () => {
      document.title = baseTitleRef.current;
    };
  }, [state.isRunning, state.remainingSeconds, state.phase]);

  // Drift-free interval tick while running (with immediate check on tab visibility restore)
  useEffect(() => {
    if (!state.isRunning || !state.endTimestampMs) return;

    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(0, Math.ceil((state.endTimestampMs! - now) / 1000));

      if (remaining <= 0) {
        playCompletionChime();
        setCompletedAlertPhase(state.phase);
        setState((prev) => ({
          ...prev,
          remainingSeconds: 0,
          isRunning: false,
          endTimestampMs: null,
          completedSessions:
            prev.phase === 'focus' ? prev.completedSessions + 1 : prev.completedSessions,
        }));
      } else {
        setState((prev) =>
          prev.remainingSeconds === remaining ? prev : { ...prev, remainingSeconds: remaining }
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };

    tick();
    const interval = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [state.isRunning, state.endTimestampMs, state.phase]);

  const startTimer = useCallback((customMinutes?: number, customPhase?: TimerPhase) => {
    setCompletedAlertPhase(null);
    setState((prev) => {
      const nextPhase = customPhase ?? prev.phase;
      const nextDuration =
        typeof customMinutes === 'number'
          ? customMinutes * 60
          : prev.remainingSeconds > 0 && !customPhase
            ? prev.durationSeconds
            : (nextPhase === 'focus' ? DEFAULT_FOCUS_MINUTES : DEFAULT_BREAK_MINUTES) * 60;
      const nextRemaining =
        typeof customMinutes === 'number' || customPhase
          ? nextDuration
          : prev.remainingSeconds > 0
            ? prev.remainingSeconds
            : nextDuration;

      return {
        ...prev,
        phase: nextPhase,
        durationSeconds: nextDuration,
        remainingSeconds: nextRemaining,
        isRunning: true,
        isActivated: true,
        endTimestampMs: Date.now() + nextRemaining * 1000,
      };
    });
  }, []);

  const pauseTimer = useCallback(() => {
    setState((prev) => {
      if (!prev.isRunning) return prev;
      const remaining = prev.endTimestampMs
        ? Math.max(0, Math.ceil((prev.endTimestampMs - Date.now()) / 1000))
        : prev.remainingSeconds;
      return {
        ...prev,
        remainingSeconds: remaining,
        isRunning: false,
        endTimestampMs: null,
      };
    });
  }, []);

  const toggleRunPause = useCallback(() => {
    if (state.isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  }, [state.isRunning, pauseTimer, startTimer]);

  const resetTimer = useCallback((deactivate = false) => {
    setCompletedAlertPhase(null);
    setState((prev) => ({
      ...prev,
      remainingSeconds: prev.durationSeconds,
      isRunning: false,
      isActivated: deactivate ? false : prev.isActivated,
      endTimestampMs: null,
    }));
  }, []);

  const selectPreset = useCallback((minutes: number, phase: TimerPhase) => {
    setCompletedAlertPhase(null);
    const secs = minutes * 60;
    setState((prev) => ({
      ...prev,
      phase,
      durationSeconds: secs,
      remainingSeconds: secs,
      isRunning: true,
      isActivated: true,
      endTimestampMs: Date.now() + secs * 1000,
    }));
  }, []);

  const dismissAlert = useCallback(() => {
    setCompletedAlertPhase(null);
  }, []);

  return {
    phase: state.phase,
    durationSeconds: state.durationSeconds,
    remainingSeconds: state.remainingSeconds,
    isRunning: state.isRunning,
    isActivated: state.isActivated,
    completedSessions: state.completedSessions,
    completedAlertPhase,
    startTimer,
    pauseTimer,
    toggleRunPause,
    resetTimer,
    selectPreset,
    dismissAlert,
  };
}
