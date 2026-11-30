import { useEffect, useRef, useState } from 'react';

/**
 * Returns a debounced copy of `value`. When `resetKey` changes (e.g. switching notes),
 * the value is applied immediately instead of waiting for the delay.
 */
export function useDebouncedValue<T>(value: T, delayMs: number, resetKey?: unknown): T {
  const [debouncedValue, setDebouncedValue] = useState(value);
  const lastResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      setDebouncedValue(value);
      return;
    }

    const timer = window.setTimeout(() => setDebouncedValue(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs, resetKey]);

  return debouncedValue;
}
