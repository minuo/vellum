import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function useDialogFocus<T extends HTMLElement = HTMLDivElement>(open: boolean) {
  const containerRef = useRef<T | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  // Capture the trigger before the modal commits and autofocus moves focus inside it.
  if (open && !wasOpenRef.current) {
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  wasOpenRef.current = open;

  useEffect(() => {
    if (!open) return;

    const container = containerRef.current;
    if (!container) return;

    const getFocusable = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.offsetParent !== null
      );

    const frame = window.requestAnimationFrame(() => {
      if (container.contains(document.activeElement)) return;
      const target =
        container.querySelector<HTMLElement>('[data-autofocus]') ?? getFocusable()[0];
      target?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;

      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!container.contains(active)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);

      const fallback = document.querySelector<HTMLElement>('[data-dialog-focus-fallback]');
      const previouslyFocused = previouslyFocusedRef.current;
      const canRestore =
        previouslyFocused !== null &&
        previouslyFocused !== document.body &&
        previouslyFocused !== document.documentElement &&
        !container.contains(previouslyFocused) &&
        document.contains(previouslyFocused);

      if (canRestore) {
        previouslyFocused.focus();
      } else {
        fallback?.focus();
      }
    };
  }, [open]);

  return containerRef;
}
