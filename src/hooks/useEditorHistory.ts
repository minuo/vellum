import { useCallback, useEffect, useRef, useState } from 'react';

export interface EditorSnapshot {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

interface NoteHistoryStack {
  past: EditorSnapshot[];
  future: EditorSnapshot[];
  current: EditorSnapshot;
  lastTypedAt: number;
}

const MAX_HISTORY_ENTRIES = 150;
const TYPING_COALESCE_MS = 700;

interface UseEditorHistoryParams {
  noteId: string;
  content: string;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onUpdateContent: (nextContent: string) => void;
}

export function useEditorHistory({
  noteId,
  content,
  textareaRef,
  onUpdateContent,
}: UseEditorHistoryParams) {
  const stacksRef = useRef<Map<string, NoteHistoryStack>>(new Map());
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const getOrCreateStack = useCallback(
    (id: string, initialContent: string): NoteHistoryStack => {
      let stack = stacksRef.current.get(id);
      if (!stack) {
        stack = {
          past: [],
          future: [],
          current: {
            value: initialContent,
            selectionStart: 0,
            selectionEnd: 0,
          },
          lastTypedAt: 0,
        };
        stacksRef.current.set(id, stack);
      }
      return stack;
    },
    []
  );

  const syncFlags = useCallback((stack: NoteHistoryStack) => {
    setCanUndo(stack.past.length > 0);
    setCanRedo(stack.future.length > 0);
  }, []);

  // Reconcile external content updates (e.g. Preview checkbox toggles, backup restore) or note switching
  useEffect(() => {
    const stack = getOrCreateStack(noteId, content);
    if (stack.current.value !== content) {
      stack.past.push({ ...stack.current });
      if (stack.past.length > MAX_HISTORY_ENTRIES) {
        stack.past.shift();
      }
      stack.future = [];
      stack.current = {
        value: content,
        selectionStart: Math.min(stack.current.selectionStart, content.length),
        selectionEnd: Math.min(stack.current.selectionEnd, content.length),
      };
      stack.lastTypedAt = 0;
    }
    syncFlags(stack);
  }, [noteId, content, getOrCreateStack, syncFlags]);

  const applySelection = useCallback(
    (start: number, end: number) => {
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(start, end);
      });
    },
    [textareaRef]
  );

  const recordTypingChange = useCallback(
    (nextValue: string, nextSelectionStart: number, nextSelectionEnd: number) => {
      const stack = getOrCreateStack(noteId, content);
      const now = Date.now();
      const prev = stack.current;
      const lengthDelta = Math.abs(nextValue.length - prev.value.length);

      const isWordBoundary =
        nextValue.length > prev.value.length &&
        /[\s\n]/.test(nextValue.slice(Math.max(0, nextSelectionStart - 1), nextSelectionStart));

      const shouldPushSnapshot =
        stack.past.length === 0 ||
        stack.lastTypedAt === 0 ||
        now - stack.lastTypedAt > TYPING_COALESCE_MS ||
        lengthDelta > 8 ||
        isWordBoundary;

      if (shouldPushSnapshot && prev.value !== nextValue) {
        stack.past.push({ ...prev });
        if (stack.past.length > MAX_HISTORY_ENTRIES) {
          stack.past.shift();
        }
      }

      stack.future = [];
      stack.current = {
        value: nextValue,
        selectionStart: nextSelectionStart,
        selectionEnd: nextSelectionEnd,
      };
      stack.lastTypedAt = now;
      syncFlags(stack);
      onUpdateContent(nextValue);
    },
    [noteId, content, getOrCreateStack, syncFlags, onUpdateContent]
  );

  const applyProgrammaticEdit = useCallback(
    (
      nextValue: string,
      nextSelectionStart: number,
      nextSelectionEnd: number,
      beforeSelection?: { start: number; end: number }
    ) => {
      const stack = getOrCreateStack(noteId, content);
      const el = textareaRef.current;
      const prevStart = beforeSelection?.start ?? el?.selectionStart ?? stack.current.selectionStart;
      const prevEnd = beforeSelection?.end ?? el?.selectionEnd ?? stack.current.selectionEnd;

      if (stack.current.value !== nextValue) {
        stack.past.push({
          value: stack.current.value,
          selectionStart: prevStart,
          selectionEnd: prevEnd,
        });
        if (stack.past.length > MAX_HISTORY_ENTRIES) {
          stack.past.shift();
        }
        stack.future = [];
        stack.current = {
          value: nextValue,
          selectionStart: nextSelectionStart,
          selectionEnd: nextSelectionEnd,
        };
        stack.lastTypedAt = 0;
        syncFlags(stack);
        onUpdateContent(nextValue);
      }

      applySelection(nextSelectionStart, nextSelectionEnd);
    },
    [noteId, content, textareaRef, getOrCreateStack, syncFlags, onUpdateContent, applySelection]
  );

  const undo = useCallback((): boolean => {
    const stack = getOrCreateStack(noteId, content);
    const previous = stack.past.pop();
    if (!previous) return false;

    const el = textareaRef.current;
    stack.future.push({
      value: stack.current.value,
      selectionStart: el?.selectionStart ?? stack.current.selectionStart,
      selectionEnd: el?.selectionEnd ?? stack.current.selectionEnd,
    });
    stack.current = { ...previous };
    stack.lastTypedAt = 0;
    syncFlags(stack);
    onUpdateContent(previous.value);
    applySelection(previous.selectionStart, previous.selectionEnd);
    return true;
  }, [noteId, content, textareaRef, getOrCreateStack, syncFlags, onUpdateContent, applySelection]);

  const redo = useCallback((): boolean => {
    const stack = getOrCreateStack(noteId, content);
    const next = stack.future.pop();
    if (!next) return false;

    const el = textareaRef.current;
    stack.past.push({
      value: stack.current.value,
      selectionStart: el?.selectionStart ?? stack.current.selectionStart,
      selectionEnd: el?.selectionEnd ?? stack.current.selectionEnd,
    });
    stack.current = { ...next };
    stack.lastTypedAt = 0;
    syncFlags(stack);
    onUpdateContent(next.value);
    applySelection(next.selectionStart, next.selectionEnd);
    return true;
  }, [noteId, content, textareaRef, getOrCreateStack, syncFlags, onUpdateContent, applySelection]);

  return {
    canUndo,
    canRedo,
    recordTypingChange,
    applyProgrammaticEdit,
    undo,
    redo,
  };
}
