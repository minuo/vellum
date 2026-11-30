import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FileText,
  HardDrive,
  LayoutTemplate,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  PenLine,
  Search,
  Star,
  Sun,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Folder, NoteDoc, ThemeMode, ViewMode } from '../types/workspace';
import { getFolderPath } from '../utils/markdown';

export interface QuickActionItem {
  id: string;
  label: string;
  keywords: string[];
  category: 'Notes' | 'Appearance' | 'Navigation' | 'Export' | 'View' | 'Folders' | 'Data' | 'Timer';
  hint?: string;
  icon: React.ReactNode;
  disabled?: boolean;
  run: () => void;
}

export interface QuickSwitcherModalProps {
  open: boolean;
  notes: NoteDoc[];
  folders: Folder[];
  activeNote?: NoteDoc | null;
  activeNoteId: string | null;
  viewMode: ViewMode;
  theme: ThemeMode;
  focusMode: boolean;
  sidebarOpen?: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onSelectNote: (noteId: string) => void;
  onCreateNoteWithTitle: (title: string) => void;
  onOpenTemplates: () => void;
  onOpenDataModal: () => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onToggleFocusMode: () => void;
  onToggleTheme: () => void;
  onToggleSidebar?: () => void;
  onExportMarkdown?: () => void;
  onExportHtml?: () => void;
  onCopyCurrentNote?: () => void;
  onTogglePinCurrentNote?: () => void;
  onDeleteCurrentNote?: () => void;
  onGoBack?: () => void;
  onGoForward?: () => void;
  onExpandAllFolders?: () => void;
  onCollapseAllFolders?: () => void;
  onStartFocusTimer: (minutes?: number, phase?: 'focus' | 'break') => void;
  onToggleTimerRunPause?: () => void;
  onResetTimer?: () => void;
  timerIsRunning?: boolean;
  onClose: () => void;
}

export type ActionEntry = { kind: 'action'; id: string; action: QuickActionItem; category: string };
export type NoteEntry = { kind: 'note'; id: string; note: NoteDoc; folderPath: string; category: string };
export type CreateEntry = { kind: 'create'; id: string; title: string; category: string };
export type SwitcherEntry = ActionEntry | NoteEntry | CreateEntry;

type FilterTab = 'all' | 'commands' | 'notes';

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length === 0) return <>{text}</>;
  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className="bg-blue-100 text-blue-900 dark:bg-blue-900/60 dark:text-blue-100 font-semibold rounded-xs px-0.5"
          >
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

export function CommandPaletteModal({
  open,
  notes,
  folders,
  activeNote,
  activeNoteId,
  viewMode,
  theme,
  focusMode,
  sidebarOpen = true,
  canGoBack = false,
  canGoForward = false,
  onSelectNote,
  onCreateNoteWithTitle,
  onOpenTemplates,
  onOpenDataModal,
  onChangeViewMode,
  onToggleFocusMode,
  onToggleTheme,
  onToggleSidebar,
  onExportMarkdown,
  onExportHtml,
  onCopyCurrentNote,
  onTogglePinCurrentNote,
  onDeleteCurrentNote,
  onGoBack,
  onGoForward,
  onExpandAllFolders,
  onCollapseAllFolders,
  onStartFocusTimer,
  onToggleTimerRunPause,
  onResetTimer,
  timerIsRunning = false,
  onClose,
}: QuickSwitcherModalProps) {
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setFilterTab('all');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const currentNote = useMemo(() => {
    if (activeNote) return activeNote;
    if (activeNoteId) return notes.find((n) => n.id === activeNoteId) ?? null;
    return null;
  }, [activeNote, activeNoteId, notes]);

  const actions = useMemo<QuickActionItem[]>(() => {
    const list: QuickActionItem[] = [
      // Primary Actions explicitly requested: 'Create Note', 'Change Theme', 'Toggle Sidebar', 'Export Current'
      {
        id: 'act-create-note',
        label: 'Create Note',
        hint: 'Ctrl+N',
        keywords: [
          'create note',
          'create',
          'new note',
          'new',
          'blank',
          'add note',
          'document',
          'draft',
        ],
        category: 'Notes',
        icon: <FilePlus2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
        run: () => onCreateNoteWithTitle('Untitled Note'),
      },
      {
        id: 'act-change-theme',
        label: `Change Theme: Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`,
        hint: theme === 'dark' ? 'Light' : 'Dark',
        keywords: [
          'change theme',
          'theme',
          'toggle theme',
          'dark',
          'light',
          'mode',
          'appearance',
          'color',
        ],
        category: 'Appearance',
        icon:
          theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-500" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-500" />
          ),
        run: onToggleTheme,
      },
      ...(onToggleSidebar
        ? [
            {
              id: 'act-toggle-sidebar',
              label: `Toggle Sidebar: ${sidebarOpen ? 'Collapse' : 'Expand'} sidebar navigation`,
              hint: 'Ctrl+\\',
              keywords: [
                'toggle sidebar',
                'sidebar',
                'navigation',
                'hide sidebar',
                'show sidebar',
                'collapse sidebar',
                'expand sidebar',
                'panel',
              ],
              category: 'Navigation' as const,
              icon: <PanelLeft className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onToggleSidebar,
            },
          ]
        : []),
      ...(onExportMarkdown && currentNote
        ? [
            {
              id: 'act-export-current-md',
              label: `Export Current: Download Markdown (.md)`,
              hint: currentNote.title || 'Untitled',
              keywords: [
                'export current',
                'export',
                'markdown',
                'download md',
                'export current note',
                'save as md',
              ],
              category: 'Export' as const,
              icon: <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
              run: onExportMarkdown,
            },
          ]
        : []),
      ...(onExportHtml && currentNote
        ? [
            {
              id: 'act-export-current-html',
              label: `Export Current: Download HTML (.html)`,
              hint: 'Standalone HTML',
              keywords: [
                'export current',
                'export',
                'html',
                'download html',
                'export current note',
                'web',
              ],
              category: 'Export' as const,
              icon: <FileCode2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
              run: onExportHtml,
            },
          ]
        : []),
      ...(onCopyCurrentNote && currentNote
        ? [
            {
              id: 'act-copy-current',
              label: 'Copy Current: Copy note content to clipboard',
              hint: 'Clipboard',
              keywords: ['copy current', 'copy', 'clipboard', 'copy note', 'share'],
              category: 'Export' as const,
              icon: <Copy className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onCopyCurrentNote,
            },
          ]
        : []),
      ...(onTogglePinCurrentNote && currentNote
        ? [
            {
              id: 'act-pin-current',
              label: currentNote.pinned ? 'Unpin current note' : 'Pin current note to top',
              hint: currentNote.pinned ? 'Pinned' : undefined,
              keywords: ['pin', 'unpin', 'star', 'favorite', 'pin current note'],
              category: 'Notes' as const,
              icon: (
                <Star
                  className={`h-4 w-4 ${
                    currentNote.pinned
                      ? 'text-amber-500 fill-current'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
              ),
              run: onTogglePinCurrentNote,
            },
          ]
        : []),
      ...(onDeleteCurrentNote && currentNote
        ? [
            {
              id: 'act-delete-current',
              label: `Delete current note: "${currentNote.title || 'Untitled Note'}"`,
              hint: 'Trash',
              keywords: ['delete', 'remove', 'trash', 'delete current note'],
              category: 'Notes' as const,
              icon: <Trash2 className="h-4 w-4 text-red-500" />,
              run: onDeleteCurrentNote,
            },
          ]
        : []),

      // Templates & Data
      {
        id: 'act-templates',
        label: 'Create note from template...',
        hint: 'Templates',
        keywords: ['template', 'templates', 'create note from template', 'preset'],
        category: 'Notes',
        icon: <LayoutTemplate className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
        run: onOpenTemplates,
      },
      {
        id: 'act-data-backup',
        label: 'Import Markdown or Backup workspace...',
        hint: 'Backup & Restore',
        keywords: [
          'import',
          'backup',
          'restore',
          'json',
          'export workspace',
          'data',
          'download backup',
        ],
        category: 'Data',
        icon: <HardDrive className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
        run: onOpenDataModal,
      },

      // View Modes
      {
        id: 'act-view-edit',
        label: 'Switch to Edit view',
        hint: viewMode === 'edit' ? 'Active' : undefined,
        keywords: ['edit view', 'editor', 'markdown editor', 'write mode'],
        category: 'View',
        icon: <PenLine className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
        run: () => onChangeViewMode('edit'),
      },
      {
        id: 'act-view-split',
        label: 'Switch to Split view',
        hint: viewMode === 'split' ? 'Active' : undefined,
        keywords: ['split view', 'side by side', 'live preview', 'dual pane'],
        category: 'View',
        icon: <Columns2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
        run: () => onChangeViewMode('split'),
      },
      {
        id: 'act-view-preview',
        label: 'Switch to Preview view',
        hint: viewMode === 'preview' ? 'Active' : undefined,
        keywords: ['preview view', 'read view', 'rendered', 'reading mode'],
        category: 'View',
        icon: <Eye className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
        run: () => onChangeViewMode('preview'),
      },
      {
        id: 'act-focus-mode',
        label: focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode',
        hint: 'Ctrl+Shift+F',
        keywords: ['focus mode', 'zen mode', 'distraction free', 'fullscreen'],
        category: 'View',
        icon: focusMode ? (
          <Minimize2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        ) : (
          <Maximize2 className="h-4 w-4 text-slate-500 dark:text-slate-400" />
        ),
        run: onToggleFocusMode,
      },

      // History navigation
      ...(onGoBack && canGoBack
        ? [
            {
              id: 'act-nav-back',
              label: 'History: Go back to previous note',
              hint: 'Alt+Left',
              keywords: ['back', 'previous note', 'history back', 'undo note navigation'],
              category: 'Navigation' as const,
              icon: <ArrowLeft className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onGoBack,
            },
          ]
        : []),
      ...(onGoForward && canGoForward
        ? [
            {
              id: 'act-nav-forward',
              label: 'History: Go forward to next note',
              hint: 'Alt+Right',
              keywords: ['forward', 'next note', 'history forward'],
              category: 'Navigation' as const,
              icon: <ArrowRight className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onGoForward,
            },
          ]
        : []),

      // Folder management
      ...(onExpandAllFolders
        ? [
            {
              id: 'act-expand-folders',
              label: 'Expand all folders in sidebar',
              keywords: ['expand all folders', 'expand folders', 'open folders', 'tree'],
              category: 'Folders' as const,
              icon: <ChevronsUpDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onExpandAllFolders,
            },
          ]
        : []),
      ...(onCollapseAllFolders
        ? [
            {
              id: 'act-collapse-folders',
              label: 'Collapse all folders in sidebar',
              keywords: ['collapse all folders', 'collapse folders', 'close folders', 'tree'],
              category: 'Folders' as const,
              icon: <ChevronsDownUp className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onCollapseAllFolders,
            },
          ]
        : []),

      // Focus Timer (Pomodoro)
      {
        id: 'act-timer-start-25',
        label: 'Focus Timer: Start 25-minute deep work session',
        hint: 'Pomodoro',
        keywords: ['focus timer', 'timer', 'pomodoro', 'start timer', '25 min', 'deep work'],
        category: 'Timer',
        icon: <Timer className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
        run: () => onStartFocusTimer(25, 'focus'),
      },
      {
        id: 'act-timer-break-5',
        label: 'Focus Timer: Start 5-minute short break',
        hint: 'Break',
        keywords: ['break timer', 'break', 'timer', '5 min break', 'short break'],
        category: 'Timer',
        icon: <Timer className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
        run: () => onStartFocusTimer(5, 'break'),
      },
      ...(onToggleTimerRunPause
        ? [
            {
              id: 'act-timer-toggle',
              label: timerIsRunning
                ? 'Focus Timer: Pause running session'
                : 'Focus Timer: Resume session',
              hint: timerIsRunning ? 'Pause' : 'Resume',
              keywords: ['pause timer', 'resume timer', 'toggle timer', 'stop timer'],
              category: 'Timer' as const,
              icon: <Timer className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
              run: onToggleTimerRunPause,
            },
          ]
        : []),
      ...(onResetTimer
        ? [
            {
              id: 'act-timer-reset',
              label: 'Focus Timer: Reset and stop timer',
              hint: 'Reset',
              keywords: ['reset timer', 'cancel timer', 'stop timer'],
              category: 'Timer' as const,
              icon: <Timer className="h-4 w-4 text-slate-400" />,
              run: onResetTimer,
            },
          ]
        : []),
    ];

    return list;
  }, [
    theme,
    sidebarOpen,
    viewMode,
    focusMode,
    currentNote,
    canGoBack,
    canGoForward,
    timerIsRunning,
    onCreateNoteWithTitle,
    onToggleTheme,
    onToggleSidebar,
    onExportMarkdown,
    onExportHtml,
    onCopyCurrentNote,
    onTogglePinCurrentNote,
    onDeleteCurrentNote,
    onOpenTemplates,
    onOpenDataModal,
    onChangeViewMode,
    onToggleFocusMode,
    onGoBack,
    onGoForward,
    onExpandAllFolders,
    onCollapseAllFolders,
    onStartFocusTimer,
    onToggleTimerRunPause,
    onResetTimer,
  ]);

  const effectiveFilter = useMemo<FilterTab>(() => {
    const trimmed = query.trim();
    if (trimmed.startsWith('>')) return 'commands';
    if (trimmed.startsWith('#')) return 'notes';
    return filterTab;
  }, [query, filterTab]);

  const cleanQuery = useMemo(() => {
    const trimmed = query.trim();
    if (trimmed.startsWith('>') || trimmed.startsWith('#')) {
      return trimmed.slice(1).trim();
    }
    return trimmed;
  }, [query]);

  const entries = useMemo<SwitcherEntry[]>(() => {
    const needle = cleanQuery.toLowerCase();

    // 1. Matched Actions
    const matchedActions: ActionEntry[] =
      effectiveFilter === 'notes'
        ? []
        : actions
            .map((action) => {
              if (!needle) {
                return { action, score: 10 };
              }
              const labelLower = action.label.toLowerCase();
              let score = 0;
              if (labelLower === needle) score += 200;
              else if (labelLower.startsWith(needle)) score += 120;
              else if (labelLower.includes(needle)) score += 80;

              for (const kw of action.keywords) {
                const kwLower = kw.toLowerCase();
                if (kwLower === needle) score = Math.max(score, 180);
                else if (kwLower.startsWith(needle)) score = Math.max(score, 100);
                else if (kwLower.includes(needle)) score = Math.max(score, 60);
              }

              if (action.hint && action.hint.toLowerCase().includes(needle)) {
                score = Math.max(score, 40);
              }

              return { action, score };
            })
            .filter((item) => item.score > 0)
            .sort((a, b) => b.score - a.score)
            .map(({ action }) => ({
              kind: 'action' as const,
              id: `act-${action.id}`,
              action,
              category: action.category,
            }));

    // 2. Matched Notes
    const matchedNotes: NoteEntry[] =
      effectiveFilter === 'commands'
        ? []
        : notes
            .map((note) => {
              const titleLower = (note.title || 'Untitled Note').toLowerCase();
              const folderPath = getFolderPath(note.folderId, folders);
              const folderLower = folderPath.toLowerCase();
              const tagsJoined = note.tags.join(' ').toLowerCase();

              if (!needle) {
                // If query is empty, show recently updated first, slight priority to pinned
                const score = (note.pinned ? 40 : 10) + (note.id === activeNoteId ? -5 : 0);
                return { note, folderPath, score };
              }

              let score = 0;
              if (titleLower === needle) score += 220;
              else if (titleLower.startsWith(needle)) score += 140;
              else if (titleLower.includes(needle)) score += 80;
              else if (tagsJoined.includes(needle)) score += 60;
              else if (folderLower.includes(needle)) score += 30;
              else if (note.content.toLowerCase().includes(needle)) score += 15;

              if (note.pinned) score += 20;

              return { note, folderPath, score };
            })
            .filter((item) => item.score > 0)
            .sort((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt)
            .slice(0, 15)
            .map(({ note, folderPath }) => ({
              kind: 'note' as const,
              id: `note-${note.id}`,
              note,
              folderPath,
              category: 'Notes',
            }));

    // 3. Matched Create Note option
    const createEntries: CreateEntry[] = [];
    if (effectiveFilter !== 'commands' && cleanQuery.length > 0) {
      const hasExactTitle = notes.some(
        (n) => (n.title || '').trim().toLowerCase() === cleanQuery.toLowerCase()
      );
      if (!hasExactTitle) {
        createEntries.push({
          kind: 'create',
          id: 'create-note-entry',
          title: cleanQuery,
          category: 'Create Note',
        });
      }
    }

    // Combine in logical priority order:
    // When searching a verb / command (e.g. "Create Note", "Change Theme", "Toggle Sidebar", "Export"),
    // actions appear first if they have strong match, otherwise notes + create note
    if (effectiveFilter === 'commands') {
      return matchedActions;
    }
    if (effectiveFilter === 'notes') {
      return [...matchedNotes, ...createEntries];
    }

    // In 'All' mode:
    // If the top action has a very strong score, place matched actions first, then notes, then create.
    const topActionMatchesDirectly =
      needle.length > 0 &&
      matchedActions.length > 0 &&
      matchedActions[0].action.label.toLowerCase().includes(needle);

    if (topActionMatchesDirectly) {
      return [...matchedActions, ...matchedNotes, ...createEntries];
    }

    // Otherwise show notes first (like traditional quick switcher) with commands below
    return [...matchedActions.slice(0, 4), ...matchedNotes, ...matchedActions.slice(4), ...createEntries];
  }, [cleanQuery, effectiveFilter, actions, notes, folders, activeNoteId]);

  useEffect(() => {
    setSelectedIndex((prev) => {
      if (entries.length === 0) return 0;
      return Math.min(prev, entries.length - 1);
    });
  }, [entries]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-entry-index="${selectedIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  const executeEntry = useCallback(
    (entry: SwitcherEntry | undefined) => {
      if (!entry) return;
      onClose();
      if (entry.kind === 'note') {
        onSelectNote(entry.note.id);
      } else if (entry.kind === 'action') {
        entry.action.run();
      } else {
        onCreateNoteWithTitle(entry.title);
      }
    },
    [onClose, onSelectNote, onCreateNoteWithTitle]
  );

  const cycleFilterTab = useCallback(() => {
    setFilterTab((prev) => {
      if (prev === 'all') return 'commands';
      if (prev === 'commands') return 'notes';
      return 'all';
    });
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (entries.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % entries.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (entries.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + entries.length) % entries.length);
      }
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      if (entries.length > 0) {
        setSelectedIndex((prev) => Math.min(entries.length - 1, prev + 5));
      }
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      if (entries.length > 0) {
        setSelectedIndex((prev) => Math.max(0, prev - 5));
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedIndex(Math.max(0, entries.length - 1));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      cycleFilterTab();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeEntry(entries[selectedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const dialogRef = useDialogFocus<HTMLDivElement>(open);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[12vh] bg-slate-950/45 backdrop-blur-[2px] p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] shadow-2xl overflow-hidden flex flex-col transition-all"
      >
        {/* Top Search Input Bar */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search notes... (e.g. 'Create Note', 'Change Theme')"
            aria-label="Command palette search input"
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1 text-[10px] font-mono font-medium text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
            <span>Ctrl</span>
            <span>+</span>
            <span>K</span>
          </div>
        </div>

        {/* Filter Mode Selector Strip */}
        <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#0D1117]/60 text-xs">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                effectiveFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('commands')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                effectiveFilter === 'commands'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Commands (&gt;)
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('notes')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                effectiveFilter === 'notes'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Notes (#)
            </button>
          </div>

          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
            {entries.length} {entries.length === 1 ? 'match' : 'matches'}
          </span>
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              <p className="font-medium text-slate-700 dark:text-slate-300">
                No matching commands or notes found
              </p>
              <p className="mt-1 text-slate-400 dark:text-slate-500">
                Try searching for “Create Note”, “Change Theme”, “Toggle Sidebar”, or “Export
                Current”.
              </p>
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isSelected = idx === selectedIndex;

              // Render Action Entry
              if (entry.kind === 'action') {
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-entry-index={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeEntry(entry)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="shrink-0">{entry.action.icon}</div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          <HighlightText text={entry.action.label} query={cleanQuery} />
                        </div>
                      </div>
                    </div>
                    {entry.action.hint && (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 px-1.5 py-0.5 rounded bg-slate-100/80 dark:bg-slate-800/70 font-mono whitespace-nowrap shrink-0">
                        {entry.action.hint}
                      </span>
                    )}
                  </button>
                );
              }

              // Render Note Entry
              if (entry.kind === 'note') {
                const isCurrent = entry.note.id === activeNoteId;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-entry-index={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeEntry(entry)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText
                        className={`h-4 w-4 shrink-0 ${
                          isSelected
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate flex items-center gap-1.5">
                          <HighlightText
                            text={entry.note.title || 'Untitled Note'}
                            query={cleanQuery}
                          />
                          {entry.note.pinned && (
                            <Star className="h-3 w-3 text-amber-500 fill-current shrink-0" />
                          )}
                          {isCurrent && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                              (current)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                          {entry.folderPath}
                          {entry.note.tags.length > 0 &&
                            ` · ${entry.note.tags.map((t) => `#${t}`).join(' ')}`}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                      Open
                    </span>
                  </button>
                );
              }

              // Render Create Note Entry
              return (
                <button
                  key={entry.id}
                  type="button"
                  data-entry-index={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeEntry(entry)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FilePlus2 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-xs font-medium truncate">
                      Create new note “{entry.title}”
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono whitespace-nowrap shrink-0">
                    ↵ Create
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Shortcut Navigation Bar */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1117] flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono text-[10px]">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-mono text-[10px]">↵</kbd> Select
            </span>
            <span>
              <kbd className="font-mono text-[10px]">Tab</kbd> Filter
            </span>
          </div>
          <div>
            <span>
              <kbd className="font-mono text-[10px]">Esc</kbd> Close
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const QuickSwitcherModal = CommandPaletteModal;
