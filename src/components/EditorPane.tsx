import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bold,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Code,
  FileText,
  Folder as FolderIcon,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  LayoutTemplate,
  Link as LinkIcon,
  Minus,
  Plus,
  Quote,
  Redo2,
  Replace,
  Search,
  Star,
  Table,
  Target,
  Undo2,
  X,
} from 'lucide-react';
import { useEditorHistory } from '../hooks/useEditorHistory';
import { Folder, NoteDoc, SaveStatus } from '../types/workspace';
import { isSupportedImageFile, saveImageFile } from '../utils/imageStore';
import { computeDocumentStats, getFolderPath } from '../utils/markdown';

interface EditorPaneProps {
  note: NoteDoc;
  allNotes?: NoteDoc[];
  folders: Folder[];
  onUpdateTitle: (title: string) => void;
  onUpdateContent: (content: string) => void;
  onMoveNote: (folderId: string | null) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onSaveAsTemplate: () => void;
  onTogglePinned?: () => void;
  onUpdateTargetWordCount: (targetWordCount: number | null) => void;
  onNotify?: (message: string) => void;
  saveStatus: SaveStatus;
  externalTextareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  onEditorScroll?: () => void;
  scrollSyncEnabled?: boolean;
  onToggleScrollSync?: () => void;
}

interface WikiLinkTrigger {
  startOffset: number;
  cursorPos: number;
  query: string;
}



function detectWikiLinkTrigger(value: string, cursorPos: number): WikiLinkTrigger | null {
  const lineStart = value.lastIndexOf('\n', cursorPos - 1) + 1;
  const lineSlice = value.slice(lineStart, cursorPos);
  const openIdx = lineSlice.lastIndexOf('[[');
  if (openIdx === -1) return null;
  const afterOpen = lineSlice.slice(openIdx + 2);
  if (afterOpen.includes(']]') || afterOpen.includes('|')) return null;
  return {
    startOffset: lineStart + openIdx + 2,
    cursorPos,
    query: afterOpen,
  };
}

function computeListContinuation(
  value: string,
  pos: number
): { nextValue: string; nextCursor: number } | null {
  const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
  const lineUpToCursor = value.slice(lineStart, pos);
  const restOfLine = value.slice(pos).split('\n')[0] ?? '';

  // Task list item: - [ ] text or - [x] text
  const taskMatch = lineUpToCursor.match(/^([ \t]*)([-*+])\s+\[[ xX]\]\s(.*)$/);
  if (taskMatch) {
    const [, indent, bullet, body] = taskMatch;
    if (body.trim() === '' && restOfLine.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(pos);
      return { nextValue, nextCursor: lineStart };
    }
    const insertion = `\n${indent}${bullet} [ ] `;
    const nextValue = value.slice(0, pos) + insertion + value.slice(pos);
    return { nextValue, nextCursor: pos + insertion.length };
  }

  // Unordered list item: - text, * text, + text
  const ulMatch = lineUpToCursor.match(/^([ \t]*)([-*+])\s(.*)$/);
  if (ulMatch) {
    const [, indent, bullet, body] = ulMatch;
    if (body.trim() === '' && restOfLine.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(pos);
      return { nextValue, nextCursor: lineStart };
    }
    const insertion = `\n${indent}${bullet} `;
    const nextValue = value.slice(0, pos) + insertion + value.slice(pos);
    return { nextValue, nextCursor: pos + insertion.length };
  }

  // Ordered list item: 1. text or 1) text
  const olMatch = lineUpToCursor.match(/^([ \t]*)(\d+)([.)])\s(.*)$/);
  if (olMatch) {
    const [, indent, numStr, punct, body] = olMatch;
    if (body.trim() === '' && restOfLine.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(pos);
      return { nextValue, nextCursor: lineStart };
    }
    const nextNum = Number.parseInt(numStr, 10) + 1;
    const insertion = `\n${indent}${nextNum}${punct} `;
    const nextValue = value.slice(0, pos) + insertion + value.slice(pos);
    return { nextValue, nextCursor: pos + insertion.length };
  }

  // Blockquote line: > text
  const quoteMatch = lineUpToCursor.match(/^([ \t]*>\s?)(.*)$/);
  if (quoteMatch) {
    const [, prefix, body] = quoteMatch;
    if (body.trim() === '' && restOfLine.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(pos);
      return { nextValue, nextCursor: lineStart };
    }
    const normalizedPrefix = prefix.endsWith(' ') ? prefix : `${prefix} `;
    const insertion = `\n${normalizedPrefix}`;
    const nextValue = value.slice(0, pos) + insertion + value.slice(pos);
    return { nextValue, nextCursor: pos + insertion.length };
  }

  return null;
}

export function EditorPane({
  note,
  allNotes = [],
  folders,
  onUpdateTitle,
  onUpdateContent,
  onMoveNote,
  onAddTag,
  onRemoveTag,
  onSaveAsTemplate,
  onTogglePinned,
  onUpdateTargetWordCount,
  onNotify,
  saveStatus,
  externalTextareaRef,
  onEditorScroll,
  scrollSyncEnabled,
  onToggleScrollSync,
}: EditorPaneProps) {
  const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = externalTextareaRef ?? internalTextareaRef;
  const findInputRef = useRef<HTMLInputElement>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const latestContentRef = useRef(note.content);
  latestContentRef.current = note.content;

  const [isDraggingImage, setIsDraggingImage] = useState(false);

  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');

  // In-note Find & Replace state
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  // In-note find matches
  const findMatches = useMemo(() => {
    if (!findOpen || !findQuery) return [];
    const haystack = caseSensitive ? note.content : note.content.toLowerCase();
    const needle = caseSensitive ? findQuery : findQuery.toLowerCase();
    if (!needle) return [];

    const results: { start: number; end: number }[] = [];
    let pos = haystack.indexOf(needle);
    while (pos !== -1) {
      results.push({ start: pos, end: pos + needle.length });
      pos = haystack.indexOf(needle, pos + needle.length);
      if (results.length >= 2000) break;
    }
    return results;
  }, [findOpen, findQuery, caseSensitive, note.content]);



  // [[Wiki-link]] autocomplete state
  const [wikiTrigger, setWikiTrigger] = useState<WikiLinkTrigger | null>(null);
  const [wikiSelectedIndex, setWikiSelectedIndex] = useState(0);

  const { canUndo, canRedo, recordTypingChange, applyProgrammaticEdit, undo, redo } =
    useEditorHistory({
      noteId: note.id,
      content: note.content,
      textareaRef,
      onUpdateContent,
    });

  useEffect(() => {
    setEditingGoal(false);
    setAddingTag(false);
    setWikiTrigger(null);
    setActiveMatchIndex(0);
  }, [note.id]);

  const stats = useMemo(() => computeDocumentStats(note.content), [note.content]);

  const sortedFolders = useMemo(() => {
    return folders
      .map((f) => ({
        id: f.id,
        label: getFolderPath(f.id, folders),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [folders]);

  const applyWrap = useCallback(
    (prefix: string, suffix: string, placeholder: string) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = note.content;
      const selected = value.slice(start, end) || placeholder;
      const nextValue = value.slice(0, start) + prefix + selected + suffix + value.slice(end);
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      applyProgrammaticEdit(nextValue, cursorStart, cursorEnd, { start, end });
    },
    [textareaRef, note.content, applyProgrammaticEdit]
  );

  const applyLinePrefix = useCallback(
    (prefix: string) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = note.content;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const nextValue = value.slice(0, lineStart) + prefix + value.slice(lineStart);
      const nextPos = start + prefix.length;
      applyProgrammaticEdit(nextValue, nextPos, end + prefix.length, { start, end });
    },
    [textareaRef, note.content, applyProgrammaticEdit]
  );

  const insertSnippet = useCallback(
    (snippet: string) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = note.content;
      const needsLeadingNewline = start > 0 && value[start - 1] !== '\n' ? '\n\n' : '';
      const insertion = needsLeadingNewline + snippet;
      const nextValue = value.slice(0, start) + insertion + value.slice(end);
      const pos = start + insertion.length;
      applyProgrammaticEdit(nextValue, pos, pos, { start, end });
    },
    [textareaRef, note.content, applyProgrammaticEdit]
  );

  const insertImageFiles = useCallback(
    async (files: File[], range?: { start: number; end: number }) => {
      const imageFiles = files.filter(isSupportedImageFile);
      if (imageFiles.length === 0) return false;

      const el = textareaRef.current;
      const initialContent = latestContentRef.current;
      const start = range?.start ?? el?.selectionStart ?? initialContent.length;
      const end = range?.end ?? el?.selectionEnd ?? initialContent.length;

      try {
        const saved = await Promise.all(imageFiles.map((file) => saveImageFile(file)));
        const markdownBlock = saved
          .map((rec) => `![${rec.name}](vellum-img://${rec.id})`)
          .join('\n\n');

        const current = latestContentRef.current;
        const safeStart = Math.min(start, current.length);
        const safeEnd = Math.min(Math.max(end, safeStart), current.length);
        const prefix = safeStart > 0 && current[safeStart - 1] !== '\n' ? '\n' : '';
        const suffix = safeEnd < current.length && current[safeEnd] !== '\n' ? '\n' : '';
        const insertion = `${prefix}${markdownBlock}${suffix}`;
        const nextValue = current.slice(0, safeStart) + insertion + current.slice(safeEnd);
        const nextPos = safeStart + insertion.length;

        applyProgrammaticEdit(nextValue, nextPos, nextPos, {
          start: safeStart,
          end: safeEnd,
        });
        onNotify?.(
          saved.length === 1 ? 'Image embedded locally' : `${saved.length} images embedded locally`
        );
        return true;
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Unable to embed image');
        return false;
      }
    },
    [textareaRef, applyProgrammaticEdit, onNotify]
  );

  const handleIndent = useCallback(
    (outdent: boolean) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = note.content;

      // Single-cursor indent inserts 2 spaces directly
      if (!outdent && start === end) {
        const nextValue = value.slice(0, start) + '  ' + value.slice(end);
        applyProgrammaticEdit(nextValue, start + 2, start + 2, { start, end });
        return;
      }

      const blockStart = value.lastIndexOf('\n', start - 1) + 1;
      const nextNewline = value.indexOf('\n', end);
      const blockEnd = nextNewline === -1 ? value.length : nextNewline;
      const selectedBlock = value.slice(blockStart, blockEnd);
      const lines = selectedBlock.split('\n');

      if (!outdent) {
        const indented = lines.map((line) => `  ${line}`).join('\n');
        const nextValue = value.slice(0, blockStart) + indented + value.slice(blockEnd);
        const nextStart = start + 2;
        const nextEnd = end + lines.length * 2;
        applyProgrammaticEdit(nextValue, nextStart, nextEnd, { start, end });
        return;
      }

      let removedFromFirstLine = 0;
      let totalRemoved = 0;
      const outdentedLines = lines.map((line, index) => {
        let removed = 0;
        let nextLine = line;
        if (line.startsWith('  ')) {
          nextLine = line.slice(2);
          removed = 2;
        } else if (line.startsWith(' ') || line.startsWith('\t')) {
          nextLine = line.slice(1);
          removed = 1;
        }
        if (index === 0) removedFromFirstLine = removed;
        totalRemoved += removed;
        return nextLine;
      });

      if (totalRemoved === 0) return;

      const outdented = outdentedLines.join('\n');
      const nextValue = value.slice(0, blockStart) + outdented + value.slice(blockEnd);
      const nextStart = Math.max(blockStart, start - removedFromFirstLine);
      const nextEnd = Math.max(nextStart, end - totalRemoved);
      applyProgrammaticEdit(nextValue, nextStart, nextEnd, { start, end });
    },
    [textareaRef, note.content, applyProgrammaticEdit]
  );

  const wikiSuggestions = useMemo(() => {
    if (!wikiTrigger) return [];
    const q = wikiTrigger.query.trim().toLowerCase();
    return allNotes
      .filter((candidate) => candidate.id !== note.id)
      .filter((candidate) => {
        if (!q) return true;
        return (candidate.title || 'Untitled Note').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aTitle = (a.title || '').toLowerCase();
        const bTitle = (b.title || '').toLowerCase();
        if (q) {
          const aStarts = aTitle.startsWith(q) ? 0 : 1;
          const bStarts = bTitle.startsWith(q) ? 0 : 1;
          if (aStarts !== bStarts) return aStarts - bStarts;
        }
        return b.updatedAt - a.updatedAt;
      })
      .slice(0, 7);
  }, [wikiTrigger, allNotes, note.id]);

  useEffect(() => {
    setWikiSelectedIndex((prev) => {
      if (wikiSuggestions.length === 0) return 0;
      return Math.min(prev, wikiSuggestions.length - 1);
    });
  }, [wikiSuggestions.length]);

  const applyWikiSuggestion = useCallback(
    (targetTitle: string) => {
      if (!wikiTrigger) return;
      const value = note.content;
      const { startOffset, cursorPos } = wikiTrigger;
      const hasClosing = value.slice(cursorPos, cursorPos + 2) === ']]';
      const insertion = hasClosing ? targetTitle : `${targetTitle}]]`;
      const nextValue = value.slice(0, startOffset) + insertion + value.slice(cursorPos);
      const nextCursor = startOffset + targetTitle.length + 2;
      setWikiTrigger(null);
      applyProgrammaticEdit(nextValue, nextCursor, nextCursor, {
        start: startOffset,
        end: cursorPos,
      });
    },
    [wikiTrigger, note.content, applyProgrammaticEdit]
  );

  useEffect(() => {
    setActiveMatchIndex((prev) => {
      if (findMatches.length === 0) return 0;
      return Math.min(prev, findMatches.length - 1);
    });
  }, [findMatches.length]);

  const scrollToAndSelectRange = useCallback(
    (start: number, end: number, focusTextarea = false) => {
      const el = textareaRef.current;
      if (!el) return;

      const totalLines = Math.max(1, note.content.split('\n').length);
      const lineBefore = note.content.slice(0, start).split('\n').length - 1;
      const ratio = lineBefore / totalLines;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (maxScroll > 0) {
        el.scrollTop = Math.max(0, ratio * el.scrollHeight - el.clientHeight * 0.35);
      }

      if (focusTextarea) {
        el.focus();
      }
      el.setSelectionRange(start, end);
    },
    [textareaRef, note.content]
  );

  const openFindBar = useCallback(
    (withReplace: boolean) => {
      const el = textareaRef.current;
      if (el) {
        const selected = note.content.slice(el.selectionStart, el.selectionEnd);
        if (selected && !selected.includes('\n') && selected.length <= 80) {
          setFindQuery(selected);
        }
      }
      setFindOpen(true);
      if (withReplace) setReplaceOpen(true);
      requestAnimationFrame(() => {
        findInputRef.current?.focus();
        findInputRef.current?.select();
      });
    },
    [textareaRef, note.content]
  );

  const stepMatch = useCallback(
    (delta: 1 | -1) => {
      if (findMatches.length === 0) return;
      const nextIdx = (activeMatchIndex + delta + findMatches.length) % findMatches.length;
      setActiveMatchIndex(nextIdx);
      const match = findMatches[nextIdx];
      scrollToAndSelectRange(match.start, match.end, false);
    },
    [findMatches, activeMatchIndex, scrollToAndSelectRange]
  );

  const handleReplaceCurrent = useCallback(() => {
    if (findMatches.length === 0) return;
    const match = findMatches[activeMatchIndex] ?? findMatches[0];
    const nextValue =
      note.content.slice(0, match.start) + replaceQuery + note.content.slice(match.end);
    const cursorEnd = match.start + replaceQuery.length;
    applyProgrammaticEdit(nextValue, match.start, cursorEnd, {
      start: match.start,
      end: match.end,
    });
    requestAnimationFrame(() => findInputRef.current?.focus());
  }, [findMatches, activeMatchIndex, note.content, replaceQuery, applyProgrammaticEdit]);

  const handleReplaceAll = useCallback(() => {
    if (findMatches.length === 0 || !findQuery) return;
    let nextValue = '';
    let cursor = 0;
    for (const match of findMatches) {
      nextValue += note.content.slice(cursor, match.start) + replaceQuery;
      cursor = match.end;
    }
    nextValue += note.content.slice(cursor);
    applyProgrammaticEdit(nextValue, 0, 0, { start: 0, end: 0 });
    requestAnimationFrame(() => findInputRef.current?.focus());
  }, [findMatches, findQuery, note.content, replaceQuery, applyProgrammaticEdit]);

  const updateWikiTriggerFromCursor = useCallback((value: string, cursorPos: number) => {
    const trigger = detectWikiLinkTrigger(value, cursorPos);
    setWikiTrigger(trigger);
    if (!trigger) setWikiSelectedIndex(0);
  }, []);

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Handle [[wiki-link]] autocomplete navigation first when open
    if (wikiTrigger && wikiSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setWikiSelectedIndex((prev) => (prev + 1) % wikiSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setWikiSelectedIndex(
          (prev) => (prev - 1 + wikiSuggestions.length) % wikiSuggestions.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const selected = wikiSuggestions[wikiSelectedIndex];
        if (selected) {
          applyWikiSuggestion(selected.title || 'Untitled Note');
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setWikiTrigger(null);
        return;
      }
    }

    // Smart Markdown list & blockquote Enter continuation
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const el = e.currentTarget;
      if (el.selectionStart === el.selectionEnd) {
        const result = computeListContinuation(note.content, el.selectionStart);
        if (result) {
          e.preventDefault();
          applyProgrammaticEdit(result.nextValue, result.nextCursor, result.nextCursor, {
            start: el.selectionStart,
            end: el.selectionEnd,
          });
          return;
        }
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      handleIndent(e.shiftKey);
      return;
    }

    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;

    const key = e.key.toLowerCase();

    // Find & Replace inside editor: Cmd/Ctrl + F / H
    if (key === 'f' && !e.shiftKey) {
      e.preventDefault();
      openFindBar(false);
      return;
    }
    if (key === 'h' && !e.shiftKey) {
      e.preventDefault();
      openFindBar(true);
      return;
    }

    // Undo: Cmd/Ctrl + Z
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }

    // Redo: Cmd/Ctrl + Shift + Z or Ctrl + Y
    if ((key === 'z' && e.shiftKey) || (key === 'y' && e.ctrlKey && !e.metaKey)) {
      e.preventDefault();
      redo();
      return;
    }

    if (!e.shiftKey) {
      if (key === 'b') {
        e.preventDefault();
        applyWrap('**', '**', 'bold text');
      } else if (key === 'i') {
        e.preventDefault();
        applyWrap('*', '*', 'italic text');
      } else if (key === 'l') {
        e.preventDefault();
        applyWrap('[', '](https://)', 'link text');
      }
    }
  };

  const commitTag = () => {
    const cleaned = tagDraft.trim();
    if (cleaned) {
      onAddTag(cleaned);
    }
    setTagDraft('');
    setAddingTag(false);
  };

  const openGoalEditor = () => {
    setGoalDraft(note.targetWordCount ? String(note.targetWordCount) : '500');
    setEditingGoal(true);
  };

  const commitGoal = () => {
    const parsed = Number.parseInt(goalDraft.trim(), 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      onUpdateTargetWordCount(parsed);
    } else if (goalDraft.trim() === '' || parsed <= 0) {
      onUpdateTargetWordCount(null);
    }
    setEditingGoal(false);
  };

  const targetCount = note.targetWordCount && note.targetWordCount > 0 ? note.targetWordCount : null;
  const goalPercent = targetCount ? Math.min(100, Math.round((stats.words / targetCount) * 100)) : 0;
  const isGoalReached = targetCount !== null && stats.words >= targetCount;

  return (
    <div className="h-full flex flex-col bg-[#FAFAFA] dark:bg-[#0D1117]">
      {/* Document Title + Folder + Tag Metadata */}
      <div className="px-6 sm:px-8 pt-6 pb-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117]">
        <div className="flex items-center justify-between gap-3">
          <input
            type="text"
            value={note.title}
            onChange={(e) => onUpdateTitle(e.target.value)}
            placeholder="Untitled Note"
            aria-label="Document title"
            className="w-full min-w-0 bg-transparent text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            {onTogglePinned && (
              <button
                type="button"
                onClick={onTogglePinned}
                aria-pressed={Boolean(note.pinned)}
                title={note.pinned ? 'Unpin note' : 'Pin note to top of sidebar'}
                aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                className={`p-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                  note.pinned
                    ? 'border-amber-300/80 bg-amber-50 text-amber-600 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${note.pinned ? 'fill-current' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onSaveAsTemplate}
              title="Save this note as a reusable template"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save as template</span>
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          {/* Folder selector */}
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <FolderIcon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="sr-only">Move to folder</span>
            <select
              value={note.folderId ?? ''}
              onChange={(e) => onMoveNote(e.target.value || null)}
              aria-label="Document folder"
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 focus:outline-none cursor-pointer pr-1"
            >
              <option value="" className="bg-white dark:bg-[#161B22]">
                Workspace (Root)
              </option>
              {sortedFolders.map((folder) => (
                <option
                  key={folder.id}
                  value={folder.id}
                  className="bg-white dark:bg-[#161B22]"
                >
                  {folder.label}
                </option>
              ))}
            </select>
          </label>

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            /
          </span>

          {/* Inline unboxed tags */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {note.tags.map((tag) => (
              <span
                key={tag}
                className="group inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                <span>#{tag}</span>
                <button
                  type="button"
                  onClick={() => onRemoveTag(tag)}
                  aria-label={`Remove tag ${tag}`}
                  className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            {addingTag ? (
              <input
                type="text"
                autoFocus
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    commitTag();
                  } else if (e.key === 'Escape') {
                    setTagDraft('');
                    setAddingTag(false);
                  }
                }}
                onBlur={commitTag}
                placeholder="tag-name"
                aria-label="New tag name"
                className="w-24 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            ) : (
              <button
                type="button"
                onClick={() => setAddingTag(true)}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add tag</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div
        className="px-6 sm:px-8 py-1.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#FAFAFA] dark:bg-[#0D1117] flex items-center justify-between gap-2 overflow-x-auto"
        role="toolbar"
        aria-label="Markdown formatting"
      >
        <div className="flex items-center gap-1 shrink-0">
          <ToolbarButton
            label="Undo (Cmd/Ctrl + Z)"
            onClick={undo}
            disabled={!canUndo}
            icon={<Undo2 className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Redo (Cmd/Ctrl + Shift + Z)"
            onClick={redo}
            disabled={!canRedo}
            icon={<Redo2 className="h-3.5 w-3.5" />}
          />
          <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />
          <ToolbarButton
            label="Heading 1"
            onClick={() => applyLinePrefix('# ')}
            icon={<Heading1 className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Heading 2"
            onClick={() => applyLinePrefix('## ')}
            icon={<Heading2 className="h-3.5 w-3.5" />}
          />
          <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />
          <ToolbarButton
            label="Bold (Cmd/Ctrl + B)"
            onClick={() => applyWrap('**', '**', 'bold text')}
            icon={<Bold className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Italic (Cmd/Ctrl + I)"
            onClick={() => applyWrap('*', '*', 'italic text')}
            icon={<Italic className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Inline Code"
            onClick={() => applyWrap('`', '`', 'code')}
            icon={<Code className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Link (Cmd/Ctrl + L)"
            onClick={() => applyWrap('[', '](https://)', 'link text')}
            icon={<LinkIcon className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Insert Image (or paste / drop)"
            onClick={() => imageInputRef.current?.click()}
            icon={<ImagePlus className="h-3.5 w-3.5" />}
          />
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) {
                void insertImageFiles(files);
              }
              e.target.value = '';
            }}
          />
          <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />
          <ToolbarButton
            label="Blockquote"
            onClick={() => applyLinePrefix('> ')}
            icon={<Quote className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Task Checkbox"
            onClick={() => applyLinePrefix('- [ ] ')}
            icon={<CheckSquare className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Insert Table"
            onClick={() =>
              insertSnippet(
                '| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |\n'
              )
            }
            icon={<Table className="h-3.5 w-3.5" />}
          />
          <ToolbarButton
            label="Horizontal Divider"
            onClick={() => insertSnippet('---\n')}
            icon={<Minus className="h-3.5 w-3.5" />}
          />
          <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />
          <ToolbarButton
            label="Find & Replace (Cmd/Ctrl + F)"
            onClick={() => {
              if (findOpen) {
                setFindOpen(false);
                textareaRef.current?.focus();
              } else {
                openFindBar(false);
              }
            }}
            icon={<Search className="h-3.5 w-3.5" />}
          />
        </div>

        {onToggleScrollSync && (
          <button
            type="button"
            onClick={onToggleScrollSync}
            aria-pressed={Boolean(scrollSyncEnabled)}
            title={
              scrollSyncEnabled
                ? 'Scroll sync enabled between editor and preview'
                : 'Enable synchronized scrolling between editor and preview'
            }
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              scrollSyncEnabled
                ? 'text-blue-700 bg-blue-50/80 dark:text-blue-400 dark:bg-blue-950/50'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <ArrowUpDown className="h-3 w-3 shrink-0" />
            <span>Sync scroll</span>
          </button>
        )}
      </div>

      {/* In-Note Find & Replace Bar */}
      {findOpen && (
        <div
          role="search"
          aria-label="Find and replace in note"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setFindOpen(false);
              const current = findMatches[activeMatchIndex];
              if (current) {
                scrollToAndSelectRange(current.start, current.end, true);
              } else {
                textareaRef.current?.focus();
              }
            }
          }}
          className="px-6 sm:px-8 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] space-y-1.5"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative flex items-center flex-1 min-w-[160px] max-w-xs">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={findInputRef}
                type="text"
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setActiveMatchIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    stepMatch(e.shiftKey ? -1 : 1);
                  }
                }}
                placeholder="Find in note..."
                aria-label="Find query"
                className="w-full pl-8 pr-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums px-1 min-w-[46px] text-center">
              {findQuery
                ? findMatches.length > 0
                  ? `${activeMatchIndex + 1} / ${findMatches.length}`
                  : '0 / 0'
                : '—'}
            </span>

            <button
              type="button"
              onClick={() => setCaseSensitive((prev) => !prev)}
              aria-pressed={caseSensitive}
              title="Match case"
              className={`px-1.5 py-1 rounded text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                caseSensitive
                  ? 'border-blue-500/50 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Aa
            </button>

            <button
              type="button"
              onClick={() => stepMatch(-1)}
              disabled={findMatches.length === 0}
              title="Previous match (Shift + Enter)"
              aria-label="Previous match"
              className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => stepMatch(1)}
              disabled={findMatches.length === 0}
              title="Next match (Enter)"
              aria-label="Next match"
              className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setReplaceOpen((prev) => !prev)}
              aria-expanded={replaceOpen}
              title="Toggle replace"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-medium transition-colors cursor-pointer ${
                replaceOpen
                  ? 'border-blue-500/50 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Replace className="h-3 w-3" />
              <span>Replace</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFindOpen(false);
                textareaRef.current?.focus();
              }}
              aria-label="Close find bar"
              className="ml-auto p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {replaceOpen && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleReplaceCurrent();
                  }
                }}
                placeholder="Replace with..."
                aria-label="Replacement text"
                className="flex-1 min-w-[160px] max-w-xs px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleReplaceCurrent}
                disabled={findMatches.length === 0}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                disabled={findMatches.length === 0}
                className="px-2.5 py-1 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Replace all
              </button>
            </div>
          )}
        </div>
      )}

      {/* Markdown Source Textarea + [[Wiki-Link]] Autocomplete + Backdrop Search Highlights + Local Image Drop */}
      <div
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            setIsDraggingImage(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDraggingImage(false);
          }
        }}
        onDrop={(e) => {
          setIsDraggingImage(false);
          const droppedFiles = Array.from(e.dataTransfer.files ?? []);
          const imageFiles = droppedFiles.filter(isSupportedImageFile);
          if (imageFiles.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            const el = textareaRef.current;
            const range = el
              ? { start: el.selectionStart, end: el.selectionEnd }
              : undefined;
            void insertImageFiles(imageFiles, range);
          }
        }}
        className={`relative flex-1 min-h-0 overflow-hidden flex justify-center transition-colors ${
          isDraggingImage ? 'bg-blue-50/40 dark:bg-blue-950/20 ring-2 ring-inset ring-blue-500/40' : ''
        }`}
      >
        {wikiTrigger && wikiSuggestions.length > 0 && (
          <div
            role="listbox"
            aria-label="Link to note suggestions"
            className="absolute left-6 sm:left-8 top-2 z-30 w-72 max-w-[calc(100%-3rem)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] p-1.5 shadow-xl"
          >
            <div className="px-2 py-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Link to note (↑↓ Enter)
            </div>
            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {wikiSuggestions.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={idx === wikiSelectedIndex}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyWikiSuggestion(item.title || 'Untitled Note');
                  }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                    idx === wikiSelectedIndex
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 font-medium'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{item.title || 'Untitled Note'}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={note.content}
          onChange={(e) => {
            const val = e.target.value;
            const selStart = e.target.selectionStart;
            const selEnd = e.target.selectionEnd;
            recordTypingChange(val, selStart, selEnd);
            updateWikiTriggerFromCursor(val, selStart);
          }}
          onPaste={(e) => {
            const clipboardFiles: File[] = [];
            if (e.clipboardData.files && e.clipboardData.files.length > 0) {
              clipboardFiles.push(...Array.from(e.clipboardData.files));
            } else if (e.clipboardData.items) {
              for (const item of Array.from(e.clipboardData.items)) {
                if (item.kind === 'file') {
                  const f = item.getAsFile();
                  if (f) clipboardFiles.push(f);
                }
              }
            }
            const imageFiles = clipboardFiles.filter(isSupportedImageFile);
            if (imageFiles.length > 0) {
              e.preventDefault();
              const range = {
                start: e.currentTarget.selectionStart,
                end: e.currentTarget.selectionEnd,
              };
              void insertImageFiles(imageFiles, range);
            }
          }}
          onClick={(e) =>
            updateWikiTriggerFromCursor(e.currentTarget.value, e.currentTarget.selectionStart)
          }
          onKeyUp={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              updateWikiTriggerFromCursor(e.currentTarget.value, e.currentTarget.selectionStart);
            }
          }}
          onKeyDown={handleTextareaKeyDown}
          onScroll={onEditorScroll}
          placeholder="Start writing in Markdown..."
          aria-label="Markdown editor"
          spellCheck={true}
          className="w-full h-full max-w-[78ch] resize-none bg-transparent px-6 sm:px-8 py-6 font-mono text-[14.5px] leading-[1.72] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none"
        />
      </div>

      {/* Quiet Document Statistics & Word Count Goal Footer */}
      <footer
        aria-label="Document statistics"
        className="px-6 sm:px-8 py-2 border-t border-slate-200/80 dark:border-slate-800/80 bg-[#FAFAFA] dark:bg-[#0D1117] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {stats.words.toLocaleString()} {stats.words === 1 ? 'word' : 'words'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {stats.characters.toLocaleString()}{' '}
            {stats.characters === 1 ? 'character' : 'characters'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{stats.readingMinutes} min read</span>
        </div>

        <div className="flex items-center gap-3">
          {editingGoal ? (
            <div className="flex items-center gap-1.5">
              <label htmlFor="word-goal-input" className="text-slate-500 dark:text-slate-400">
                Goal:
              </label>
              <input
                id="word-goal-input"
                type="number"
                min={1}
                step={50}
                autoFocus
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitGoal();
                  } else if (e.key === 'Escape') {
                    setEditingGoal(false);
                  }
                }}
                onBlur={commitGoal}
                placeholder="500"
                aria-label="Target word count"
                className="w-20 px-2 py-0.5 rounded border border-blue-500 bg-white dark:bg-[#161B22] text-xs text-slate-900 dark:text-slate-100 focus:outline-none tabular-nums"
              />
              <span className="text-slate-400 dark:text-slate-500">words</span>
            </div>
          ) : targetCount !== null ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openGoalEditor}
                title="Edit target word count"
                className="inline-flex items-center gap-1.5 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                {isGoalReached ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Target className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                )}
                <span className={isGoalReached ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                  {stats.words.toLocaleString()} / {targetCount.toLocaleString()} ({goalPercent}%)
                </span>
              </button>

              <div
                role="progressbar"
                aria-label="Word count goal progress"
                aria-valuenow={Math.min(stats.words, targetCount)}
                aria-valuemin={0}
                aria-valuemax={targetCount}
                className="w-20 sm:w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
              >
                <div
                  style={{ width: `${goalPercent}%` }}
                  className={`h-full transition-all duration-200 ${
                    isGoalReached
                      ? 'bg-emerald-600 dark:bg-emerald-500'
                      : 'bg-blue-600 dark:bg-blue-500'
                  }`}
                />
              </div>

              <button
                type="button"
                onClick={() => onUpdateTargetWordCount(null)}
                title="Clear word count goal"
                aria-label="Clear word count goal"
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openGoalEditor}
              title="Set a target word count goal for this note"
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <Target className="h-3.5 w-3.5" />
              <span>Set goal</span>
            </button>
          )}

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span
            className={
              saveStatus === 'error' ? 'text-red-600 dark:text-red-400 font-medium' : undefined
            }
            title={
              saveStatus === 'error'
                ? 'Local storage is full or unavailable. Export a backup to avoid data loss.'
                : undefined
            }
          >
            {saveStatus === 'saving'
              ? 'Saving...'
              : saveStatus === 'error'
                ? 'Save failed — storage full'
                : 'Saved locally'}
          </span>
        </div>
      </footer>
    </div>
  );
}

interface ToolbarButtonProps {
  label: string;
  onClick: () => void;
  icon: React.ReactNode;
  disabled?: boolean;
}

function ToolbarButton({ label, onClick, icon, disabled = false }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 cursor-pointer"
    >
      {icon}
    </button>
  );
}
