import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Coffee, FilePlus2, GripVertical, Timer, X } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { EditorPane } from './components/EditorPane';
import { PreviewPane } from './components/PreviewPane';
import { Sidebar } from './components/Sidebar';
import { WorkspaceHeader } from './components/WorkspaceHeader';
import { useFocusTimer } from './hooks/useFocusTimer';
import { STORAGE_KEYS, useWorkspace } from './hooks/useWorkspace';
import { Folder, NoteDoc, NoteMeta } from './types/workspace';
import { reuseNoteMetas } from './utils/noteMeta';
import {
  extractVellumImageIds,
  getAllImageRecords,
  getImageMap,
  pruneOrphanedImageRecords,
  restoreImageRecords,
} from './utils/imageStore';
import {
  buildStandaloneHtmlDocument,
  getFolderPath,
  slugifyFilename,
  triggerFileDownload,
} from './utils/markdown';

const QuickSwitcherModal = lazy(() =>
  import('./components/QuickSwitcherModal').then((module) => ({
    default: module.QuickSwitcherModal,
  }))
);

const TemplatesModal = lazy(() =>
  import('./components/TemplateModals').then((module) => ({
    default: module.TemplatesModal,
  }))
);

const SaveTemplateModal = lazy(() =>
  import('./components/TemplateModals').then((module) => ({
    default: module.SaveTemplateModal,
  }))
);

const DataPortabilityModal = lazy(() =>
  import('./components/DataPortabilityModal').then((module) => ({
    default: module.DataPortabilityModal,
  }))
);

type PendingConfirm =
  | { type: 'delete-folder'; folder: Folder; noteCount: number; subfolderCount: number }
  | { type: 'reset-workspace' }
  | null;

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function App() {
  const {
    folders,
    notes,
    templates,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    canGoBack,
    canGoForward,
    goBack,
    goForward,
    expandedFolderIds,
    toggleFolderExpanded,
    expandAllFolders,
    collapseAllFolders,
    createFolder,
    renameFolder,
    moveFolder,
    deleteFolder,
    restoreDeletedFolder,
    getDescendantFolderIds,
    createNote,
    updateNote,
    toggleNotePinned,
    deleteNote,
    restoreNote,
    addTagToNote,
    removeTagFromNote,
    saveNoteAsTemplate,
    createNoteFromTemplate,
    deleteTemplate,
    importMarkdownFiles,
    exportWorkspaceBackup,
    restoreWorkspaceBackup,
    tagCounts,
    selectedTag,
    setSelectedTag,
    searchQuery,
    setSearchQuery,
    searchResults,
    sortMode,
    setSortMode,
    viewMode,
    setViewMode,
    theme,
    toggleTheme,
    sidebarOpen,
    setSidebarOpen,
    focusMode,
    setFocusMode,
    splitRatio,
    setSplitRatio,
    saveStatus,
    resetToSampleWorkspace,
  } = useWorkspace();

  const focusTimer = useFocusTimer();

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const notesRef = useRef(notes);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const splitEditorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const splitPreviewScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollSyncLockRef = useRef<{ source: 'editor' | 'preview' | null; timer: number | null }>({
    source: null,
    timer: null,
  });

  const [scrollSyncEnabled, setScrollSyncEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('vellum_scroll_sync_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('vellum_scroll_sync_v1', String(scrollSyncEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [scrollSyncEnabled]);

  const handleSyncScroll = useCallback(
    (source: 'editor' | 'preview') => {
      if (!scrollSyncEnabled || viewMode !== 'split') return;
      const lock = scrollSyncLockRef.current;
      if (lock.source && lock.source !== source) return;

      const fromEl =
        source === 'editor' ? splitEditorTextareaRef.current : splitPreviewScrollRef.current;
      const toEl =
        source === 'editor' ? splitPreviewScrollRef.current : splitEditorTextareaRef.current;
      if (!fromEl || !toEl) return;

      const fromMax = fromEl.scrollHeight - fromEl.clientHeight;
      const toMax = toEl.scrollHeight - toEl.clientHeight;
      if (fromMax <= 0 || toMax <= 0) return;

      lock.source = source;
      if (lock.timer) {
        window.clearTimeout(lock.timer);
      }
      lock.timer = window.setTimeout(() => {
        lock.source = null;
        lock.timer = null;
      }, 90);

      const ratio = Math.min(1, Math.max(0, fromEl.scrollTop / fromMax));
      toEl.scrollTop = ratio * toMax;
    },
    [scrollSyncEnabled, viewMode]
  );

  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [noteToSaveAsTemplate, setNoteToSaveAsTemplate] = useState<NoteDoc | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Warn when another tab writes workspace data, so the last writer cannot silently win.
  const [externalUpdateDetected, setExternalUpdateDetected] = useState(false);
  useEffect(() => {
    const watchedKeys = new Set<string>([
      STORAGE_KEYS.NOTES,
      STORAGE_KEYS.FOLDERS,
      STORAGE_KEYS.TEMPLATES,
    ]);
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return;
      if (event.key && watchedKeys.has(event.key) && event.newValue !== event.oldValue) {
        setExternalUpdateDetected(true);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Reclaim unreferenced images left behind by previous sessions. A grace period
  // protects recent uploads and in-memory undo history.
  const startupNotesRef = useRef(notes);
  const startupTemplatesRef = useRef(templates);
  useEffect(() => {
    const referencedIds = new Set<string>();
    for (const note of startupNotesRef.current) {
      for (const id of extractVellumImageIds(note.content)) referencedIds.add(id);
    }
    for (const template of startupTemplatesRef.current) {
      for (const id of extractVellumImageIds(template.content)) referencedIds.add(id);
    }
    void pruneOrphanedImageRecords(referencedIds);
  }, []);

  const backupReminderShownRef = useRef(false);

  const showToast = useCallback(
    (message: string, action?: { label: string; onAction: () => void }) => {
      setToast({
        message,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast(null);
        },
        action ? 5500 : 2400
      );
    },
    []
  );

  // Remind once per session when the workspace has never been backed up or is stale.
  useEffect(() => {
    if (backupReminderShownRef.current || notes.length === 0) return;
    backupReminderShownRef.current = true;

    let lastBackup = 0;
    let firstSeen = Date.now();
    try {
      lastBackup = Number(localStorage.getItem(STORAGE_KEYS.LAST_BACKUP) ?? 0) || 0;
      firstSeen = Number(localStorage.getItem(STORAGE_KEYS.FIRST_SEEN) ?? 0) || Date.now();
      if (!localStorage.getItem(STORAGE_KEYS.FIRST_SEEN)) {
        localStorage.setItem(STORAGE_KEYS.FIRST_SEEN, String(firstSeen));
      }
    } catch {
      lastBackup = 0;
    }

    const oneWeek = 7 * 24 * 60 * 60 * 1000;
    const isStale =
      lastBackup > 0
        ? Date.now() - lastBackup >= oneWeek
        : Date.now() - firstSeen >= oneWeek;
    if (!isStale) return;

    showToast(
      lastBackup > 0
        ? 'It has been over a week since your last workspace backup.'
        : 'Back up your workspace to keep your notes safe.',
      {
        label: 'Backup',
        onAction: () => setDataModalOpen(true),
      }
    );
  }, [notes.length, showToast]);

  const noteMetaCacheRef = useRef(new Map<string, NoteMeta>());
  const noteMetas = useMemo(
    () => reuseNoteMetas(notes, noteMetaCacheRef.current),
    [notes]
  );
  const tagFilteredNoteMetas = useMemo(
    () =>
      selectedTag
        ? noteMetas.filter((meta) => meta.tags.includes(selectedTag))
        : noteMetas,
    [noteMetas, selectedTag]
  );

  // Keep typing responsive: the sidebar can lag one frame behind the editor.
  const deferredNoteMetas = useDeferredValue(noteMetas);
  const deferredTagFilteredNoteMetas = useDeferredValue(tagFilteredNoteMetas);

  const activeFolderPath = useMemo(() => {
    if (!activeNote) return 'Workspace';
    return getFolderPath(activeNote.folderId, folders);
  }, [activeNote, folders]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl + K or Cmd/Ctrl + P -> open Command Palette
      if (mod && !e.shiftKey && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        setQuickSwitcherOpen((prev) => !prev);
        return;
      }

      // Cmd/Ctrl + \ -> toggle sidebar
      if (mod && e.key === '\\') {
        e.preventDefault();
        if (focusMode) {
          setFocusMode(false);
          setSidebarOpen(true);
        } else {
          setSidebarOpen((prev) => !prev);
        }
        return;
      }

      // Cmd/Ctrl + Shift + F -> toggle focus mode
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
        return;
      }

      // Alt + ArrowLeft / ArrowRight -> note history Back/Forward (when not editing text)
      if (e.altKey && !mod && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isTyping =
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable);
        if (!isTyping) {
          e.preventDefault();
          if (e.key === 'ArrowLeft') goBack();
          else goForward();
          return;
        }
      }

      // Escape dismisses timer alert or exits focus mode if no modal is open
      if (e.key === 'Escape') {
        if (focusTimer.completedAlertPhase) {
          focusTimer.dismissAlert();
          return;
        }
        if (
          focusMode &&
          !pendingConfirm &&
          !templatesModalOpen &&
          !dataModalOpen &&
          !quickSwitcherOpen &&
          !noteToSaveAsTemplate
        ) {
          setFocusMode(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    focusMode,
    pendingConfirm,
    templatesModalOpen,
    dataModalOpen,
    quickSwitcherOpen,
    noteToSaveAsTemplate,
    focusTimer.completedAlertPhase,
    focusTimer.dismissAlert,
    setFocusMode,
    setSidebarOpen,
    goBack,
    goForward,
  ]);

  // Resizable split-pane drag handler
  useEffect(() => {
    if (!isDraggingSplit) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = (e.clientX - rect.left) / rect.width;
      const clamped = Math.min(0.72, Math.max(0.28, ratio));
      setSplitRatio(clamped);
    };

    const handlePointerUp = () => {
      setIsDraggingSplit(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isDraggingSplit, setSplitRatio]);

  const handleExportMarkdown = useCallback(() => {
    if (!activeNote) return;
    const filename = `${slugifyFilename(activeNote.title)}.md`;
    triggerFileDownload(filename, activeNote.content, 'text/markdown;charset=utf-8');
    showToast(`Exported ${filename}`);
  }, [activeNote, showToast]);

  const handleExportHtml = useCallback(async () => {
    if (!activeNote) return;
    const filename = `${slugifyFilename(activeNote.title)}.html`;
    const imageIds = extractVellumImageIds(activeNote.content);
    const imageMap = imageIds.length > 0 ? await getImageMap(imageIds) : {};
    const htmlDoc = buildStandaloneHtmlDocument(activeNote, activeFolderPath, imageMap);
    triggerFileDownload(filename, htmlDoc, 'text/html;charset=utf-8');
    showToast(`Exported ${filename}`);
  }, [activeNote, activeFolderPath, showToast]);

  const handleImportMarkdownFiles = useCallback(
    (files: { name: string; content: string }[], folderId: string | null) => {
      const imported = importMarkdownFiles(files, folderId);
      if (imported.length > 0) {
        showToast(
          imported.length === 1
            ? `Imported "${imported[0].title}"`
            : `Imported ${imported.length} Markdown notes`
        );
      }
    },
    [importMarkdownFiles, showToast]
  );

  const handleDownloadBackup = useCallback(async () => {
    const backup = exportWorkspaceBackup();
    const referencedIds = new Set<string>();
    for (const note of notes) {
      for (const id of extractVellumImageIds(note.content)) referencedIds.add(id);
    }
    for (const template of templates) {
      for (const id of extractVellumImageIds(template.content)) referencedIds.add(id);
    }
    const images = (await getAllImageRecords()).filter((image) => referencedIds.has(image.id));
    const fullBackup = images.length > 0 ? { ...backup, images } : backup;
    const dateSlug = new Date().toISOString().slice(0, 10);
    const filename = `vellum-backup-${dateSlug}.json`;
    triggerFileDownload(
      filename,
      JSON.stringify(fullBackup, null, 2),
      'application/json;charset=utf-8'
    );
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_BACKUP, String(Date.now()));
    } catch {
      // Backup still downloaded successfully even if the timestamp cannot be stored
    }
    showToast(`Downloaded ${filename}`);
  }, [exportWorkspaceBackup, notes, templates, showToast]);

  const handleRequestDeleteFolder = useCallback(
    (folder: Folder) => {
      const descendantIds = new Set(getDescendantFolderIds(folder.id));
      const subfolderCount = Math.max(0, descendantIds.size - 1);
      const noteCount = notes.filter((n) => n.folderId && descendantIds.has(n.folderId)).length;
      setPendingConfirm({
        type: 'delete-folder',
        folder,
        noteCount,
        subfolderCount,
      });
    },
    [getDescendantFolderIds, notes]
  );

  const handleDeleteNoteWithUndo = useCallback(
    (noteId: string) => {
      const deleted = deleteNote(noteId);
      if (!deleted) return;
      showToast(`Deleted "${deleted.title || 'Untitled Note'}"`, {
        label: 'Undo',
        onAction: () => {
          restoreNote(deleted);
          showToast(`Restored "${deleted.title || 'Untitled Note'}"`);
        },
      });
    },
    [deleteNote, restoreNote, showToast]
  );

  const handleRequestSaveAsTemplate = useCallback((noteId: string) => {
    setNoteToSaveAsTemplate(notesRef.current.find((note) => note.id === noteId) ?? null);
  }, []);

  const handleMoveFolder = useCallback(
    (folderId: string, targetParentId: string | null) => {
      if (folderId === targetParentId) return;
      const descendantIds = new Set(getDescendantFolderIds(folderId));
      if (targetParentId && descendantIds.has(targetParentId)) {
        showToast('Cannot move a folder inside itself');
        return;
      }
      const moved = moveFolder(folderId, targetParentId);
      if (moved) {
        showToast(targetParentId ? 'Folder moved' : 'Moved folder to Workspace root');
      }
    },
    [getDescendantFolderIds, moveFolder, showToast]
  );

  const handleCreateLinkedNote = useCallback(
    (title: string, folderId: string | null) => {
      const created = createNote(folderId, title);
      showToast(`Created linked note "${created.title}"`);
    },
    [createNote, showToast]
  );

  const handleConfirmAction = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.type === 'delete-folder') {
      const snapshot = deleteFolder(pendingConfirm.folder.id);
      showToast(`Folder "${pendingConfirm.folder.name}" deleted`, {
        label: 'Undo',
        onAction: () => {
          restoreDeletedFolder(snapshot);
          showToast(`Restored folder "${pendingConfirm.folder.name}"`);
        },
      });
    } else if (pendingConfirm.type === 'reset-workspace') {
      resetToSampleWorkspace();
      showToast('Sample documentation restored');
    }
    setPendingConfirm(null);
  };

  const confirmDialogProps = useMemo(() => {
    if (!pendingConfirm) {
      return {
        open: false,
        title: '',
        description: '',
        confirmLabel: 'Confirm',
        destructive: true,
      };
    }

    if (pendingConfirm.type === 'delete-folder') {
      const parts: string[] = [];
      if (pendingConfirm.subfolderCount > 0) {
        parts.push(
          `${pendingConfirm.subfolderCount} ${
            pendingConfirm.subfolderCount === 1 ? 'subfolder' : 'subfolders'
          }`
        );
      }
      if (pendingConfirm.noteCount > 0) {
        parts.push(
          `${pendingConfirm.noteCount} ${pendingConfirm.noteCount === 1 ? 'note' : 'notes'}`
        );
      }
      const contentsText =
        parts.length > 0 ? ` along with ${parts.join(' and ')} inside it` : '';

      return {
        open: true,
        title: 'Delete folder',
        description: `Delete "${pendingConfirm.folder.name}"${contentsText}? You can undo this right after.`,
        confirmLabel: 'Delete Folder',
        destructive: true,
      };
    }

    return {
      open: true,
      title: 'Reset sample workspace',
      description:
        'Restore the default sample folders and documentation notes? Your current notes will be replaced.',
      confirmLabel: 'Restore Samples',
      destructive: false,
    };
  }, [pendingConfirm]);

  const showSidebar = sidebarOpen && !focusMode;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#FAFAFA] dark:bg-[#0D1117] text-slate-900 dark:text-slate-100">
      <WorkspaceHeader
        activeNote={activeNote}
        folderPath={activeFolderPath}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onExportMarkdown={handleExportMarkdown}
        onExportHtml={handleExportHtml}
        saveStatus={saveStatus}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onGoBack={goBack}
        onGoForward={goForward}
        focusTimer={{
          phase: focusTimer.phase,
          durationSeconds: focusTimer.durationSeconds,
          remainingSeconds: focusTimer.remainingSeconds,
          isRunning: focusTimer.isRunning,
          isActivated: focusTimer.isActivated,
          completedSessions: focusTimer.completedSessions,
          onStart: focusTimer.startTimer,
          onToggleRunPause: focusTimer.toggleRunPause,
          onReset: focusTimer.resetTimer,
          onSelectPreset: focusTimer.selectPreset,
        }}
      />

      {externalUpdateDetected && (
        <div
          role="status"
          className="shrink-0 px-3 sm:px-4 py-2 border-b border-amber-300/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Workspace data was changed in another tab. Reload to load the latest version;
            unsaved changes in this tab will be lost.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 transition-colors cursor-pointer"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={() => setExternalUpdateDetected(false)}
              className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div
        className="relative flex-1 min-h-0 flex overflow-hidden focus:outline-none"
        tabIndex={-1}
        data-dialog-focus-fallback
      >
        {/* Desktop Sidebar */}
        {showSidebar && (
          <div className="hidden lg:block h-full shrink-0">
            <Sidebar
              folders={folders}
              notes={deferredNoteMetas}
              activeNoteId={activeNoteId}
              expandedFolderIds={expandedFolderIds}
              tagCounts={tagCounts}
              selectedTag={selectedTag}
              tagFilteredNotes={deferredTagFilteredNoteMetas}
              searchQuery={searchQuery}
              searchResults={searchResults}
              searchInputRef={searchInputRef}
              onSelectNote={setActiveNoteId}
              onToggleFolder={toggleFolderExpanded}
              onCreateNote={(folderId) => createNote(folderId)}
              onCreateFolder={createFolder}
              onRenameFolder={renameFolder}
              onRequestDeleteFolder={handleRequestDeleteFolder}
              onRequestDeleteNote={handleDeleteNoteWithUndo}
              onMoveNote={(noteId, folderId) => updateNote(noteId, { folderId })}
              onMoveFolder={handleMoveFolder}
              onSelectTag={setSelectedTag}
              onSearchChange={setSearchQuery}
              onOpenTemplates={() => setTemplatesModalOpen(true)}
              onRequestSaveAsTemplate={handleRequestSaveAsTemplate}
              onOpenDataModal={() => setDataModalOpen(true)}
              onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
              sortMode={sortMode}
              onChangeSortMode={setSortMode}
              onTogglePinNote={toggleNotePinned}
              onExpandAllFolders={expandAllFolders}
              onCollapseAllFolders={collapseAllFolders}
              onDropMarkdownFiles={handleImportMarkdownFiles}
            />
          </div>
        )}

        {/* Mobile / Tablet Overlay Sidebar */}
        {showSidebar && (
          <div className="lg:hidden fixed inset-0 top-13 z-40 flex">
            <div className="h-full shadow-xl">
              <Sidebar
                folders={folders}
                notes={deferredNoteMetas}
                activeNoteId={activeNoteId}
                expandedFolderIds={expandedFolderIds}
                tagCounts={tagCounts}
                selectedTag={selectedTag}
                tagFilteredNotes={deferredTagFilteredNoteMetas}
                searchQuery={searchQuery}
                searchResults={searchResults}
                searchInputRef={searchInputRef}
                onSelectNote={(id) => {
                  setActiveNoteId(id);
                  setSidebarOpen(false);
                }}
                onToggleFolder={toggleFolderExpanded}
                onCreateNote={(folderId) => {
                  createNote(folderId);
                  setSidebarOpen(false);
                }}
                onCreateFolder={createFolder}
                onRenameFolder={renameFolder}
                onRequestDeleteFolder={handleRequestDeleteFolder}
                onRequestDeleteNote={handleDeleteNoteWithUndo}
                onMoveNote={(noteId, folderId) => updateNote(noteId, { folderId })}
                onMoveFolder={handleMoveFolder}
                onSelectTag={setSelectedTag}
                onSearchChange={setSearchQuery}
                onOpenTemplates={() => {
                  setSidebarOpen(false);
                  setTemplatesModalOpen(true);
                }}
                onRequestSaveAsTemplate={(noteId) => {
                  setSidebarOpen(false);
                  handleRequestSaveAsTemplate(noteId);
                }}
                onOpenDataModal={() => {
                  setSidebarOpen(false);
                  setDataModalOpen(true);
                }}
                onOpenQuickSwitcher={() => {
                  setSidebarOpen(false);
                  setQuickSwitcherOpen(true);
                }}
                sortMode={sortMode}
                onChangeSortMode={setSortMode}
                onTogglePinNote={toggleNotePinned}
                onExpandAllFolders={expandAllFolders}
                onCollapseAllFolders={collapseAllFolders}
                onDropMarkdownFiles={handleImportMarkdownFiles}
              />
            </div>
            <div
              className="flex-1 bg-slate-950/35"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
          </div>
        )}

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 h-full overflow-hidden">
          {!activeNote ? (
            <div className="h-full flex flex-col items-center justify-center px-6 text-center bg-white dark:bg-[#0D1117]">
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                No note selected
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                Create a new Markdown document or select an existing note from the folder tree.
              </p>
              <button
                type="button"
                onClick={() => createNote(null)}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Create New Note</span>
              </button>
            </div>
          ) : viewMode === 'edit' ? (
            <EditorPane
              note={activeNote}
              allNotes={notes}
              folders={folders}
              onUpdateTitle={(title) => updateNote(activeNote.id, { title })}
              onUpdateContent={(content) => updateNote(activeNote.id, { content })}
              onMoveNote={(folderId) => updateNote(activeNote.id, { folderId })}
              onAddTag={(tag) => addTagToNote(activeNote.id, tag)}
              onRemoveTag={(tag) => removeTagFromNote(activeNote.id, tag)}
              onSaveAsTemplate={() => setNoteToSaveAsTemplate(activeNote)}
              onTogglePinned={() => toggleNotePinned(activeNote.id)}
              onUpdateTargetWordCount={(targetWordCount) =>
                updateNote(activeNote.id, { targetWordCount })
              }
              onNotify={showToast}
              saveStatus={saveStatus}
            />
          ) : viewMode === 'preview' ? (
            <PreviewPane
              note={activeNote}
              allNotes={notes}
              folderPath={activeFolderPath}
              searchQuery={searchQuery}
              onUpdateContent={(content) => updateNote(activeNote.id, { content })}
              onSelectNote={setActiveNoteId}
              onCreateLinkedNote={handleCreateLinkedNote}
              onNotify={showToast}
            />
          ) : (
            <div
              ref={splitContainerRef}
              className={`h-full flex flex-col md:flex-row overflow-hidden ${
                isDraggingSplit ? 'select-none' : ''
              }`}
            >
              {/* Left: Editor Pane */}
              <div
                style={{ '--split-width': `${splitRatio * 100}%` } as React.CSSProperties}
                className="h-1/2 md:h-full w-full md:w-[var(--split-width)] min-w-0 overflow-hidden border-b md:border-b-0 border-slate-200 dark:border-slate-800"
              >
                <EditorPane
                  note={activeNote}
                  allNotes={notes}
                  folders={folders}
                  onUpdateTitle={(title) => updateNote(activeNote.id, { title })}
                  onUpdateContent={(content) => updateNote(activeNote.id, { content })}
                  onMoveNote={(folderId) => updateNote(activeNote.id, { folderId })}
                  onAddTag={(tag) => addTagToNote(activeNote.id, tag)}
                  onRemoveTag={(tag) => removeTagFromNote(activeNote.id, tag)}
                  onSaveAsTemplate={() => setNoteToSaveAsTemplate(activeNote)}
                  onTogglePinned={() => toggleNotePinned(activeNote.id)}
                  onUpdateTargetWordCount={(targetWordCount) =>
                    updateNote(activeNote.id, { targetWordCount })
                  }
                  onNotify={showToast}
                  saveStatus={saveStatus}
                  externalTextareaRef={splitEditorTextareaRef}
                  onEditorScroll={() => handleSyncScroll('editor')}
                  scrollSyncEnabled={scrollSyncEnabled}
                  onToggleScrollSync={() => setScrollSyncEnabled((prev) => !prev)}
                />
              </div>

              {/* Resizable Divider */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize editor and preview panes"
                onPointerDown={() => setIsDraggingSplit(true)}
                onDoubleClick={() => setSplitRatio(0.5)}
                title="Drag to resize · Double-click to reset"
                className={`hidden md:flex items-center justify-center w-1.5 shrink-0 cursor-col-resize border-x border-slate-200 dark:border-slate-800 transition-colors ${
                  isDraggingSplit
                    ? 'bg-blue-500/20'
                    : 'bg-slate-100/70 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800'
                }`}
              >
                <GripVertical className="h-3.5 w-3.5 text-slate-400 dark:text-slate-600" />
              </div>

              {/* Right: Live Preview Pane */}
              <div className="h-1/2 md:h-full flex-1 min-w-0 overflow-hidden">
                <PreviewPane
                  note={activeNote}
                  allNotes={notes}
                  folderPath={activeFolderPath}
                  searchQuery={searchQuery}
                  onUpdateContent={(content) => updateNote(activeNote.id, { content })}
                  onSelectNote={setActiveNoteId}
                  onCreateLinkedNote={handleCreateLinkedNote}
                  onNotify={showToast}
                  externalScrollRef={splitPreviewScrollRef}
                  onPreviewScroll={() => handleSyncScroll('preview')}
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDialogProps.open}
        title={confirmDialogProps.title}
        description={confirmDialogProps.description}
        confirmLabel={confirmDialogProps.confirmLabel}
        destructive={confirmDialogProps.destructive}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />

      {/* Save Note as Template Modal */}
      {noteToSaveAsTemplate && (
        <Suspense fallback={null}>
          <SaveTemplateModal
            note={noteToSaveAsTemplate}
        onSave={(note, templateName) => {
          const created = saveNoteAsTemplate(note, templateName);
          showToast(`Saved template "${created.name}"`);
        }}
            onClose={() => setNoteToSaveAsTemplate(null)}
          />
        </Suspense>
      )}

      {/* Create Note from Template Modal */}
      {templatesModalOpen && (
        <Suspense fallback={null}>
          <TemplatesModal
            open={templatesModalOpen}
        templates={templates}
        folders={folders}
        defaultFolderId={activeNote?.folderId ?? null}
        onCreateFromTemplate={(templateId, folderId) => {
          const created = createNoteFromTemplate(templateId, folderId);
          if (created) {
            showToast(`Created "${created.title}" from template`);
          }
        }}
        onDeleteTemplate={(templateId) => {
          deleteTemplate(templateId);
          showToast('Template deleted');
        }}
            onClose={() => setTemplatesModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Import Markdown & Workspace Backup Modal */}
      {dataModalOpen && (
        <Suspense fallback={null}>
          <DataPortabilityModal
            open={dataModalOpen}
        folders={folders}
        defaultFolderId={activeNote?.folderId ?? null}
        counts={{
          folders: folders.length,
          notes: notes.length,
          templates: templates.length,
        }}
        onImportMarkdownFiles={handleImportMarkdownFiles}
        onDownloadBackup={handleDownloadBackup}
        onRestoreBackup={(backup) => {
          void (async () => {
            if (backup.images && backup.images.length > 0) {
              await restoreImageRecords(backup.images);
            }
            restoreWorkspaceBackup(backup);
            showToast(`Restored ${backup.notes.length} notes from backup`);
          })();
        }}
        onRequestResetWorkspace={() => setPendingConfirm({ type: 'reset-workspace' })}
            onClose={() => setDataModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Pomodoro Session Complete Alert */}
      {focusTimer.completedAlertPhase && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="timer-complete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
          onClick={focusTimer.dismissAlert}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                {focusTimer.completedAlertPhase === 'focus' ? (
                  <Timer className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" />
                ) : (
                  <Coffee className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                <h2
                  id="timer-complete-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  {focusTimer.completedAlertPhase === 'focus'
                    ? 'Focus session complete'
                    : 'Break complete'}
                </h2>
              </div>
              <button
                type="button"
                onClick={focusTimer.dismissAlert}
                aria-label="Dismiss timer alert"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {focusTimer.completedAlertPhase === 'focus'
                ? `You completed ${Math.round(focusTimer.durationSeconds / 60)} minutes of deep work. Take a short 5-minute break or start another focus block.`
                : 'Your break has ended. Start a new 25-minute focus session when you are ready.'}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={focusTimer.dismissAlert}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
              {focusTimer.completedAlertPhase === 'focus' && (
                <button
                  type="button"
                  onClick={() => focusTimer.selectPreset(5, 'break')}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-emerald-500/40 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start 5m Break
                </button>
              )}
              <button
                type="button"
                onClick={() => focusTimer.selectPreset(25, 'focus')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start 25m Focus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Command Palette Modal (Cmd/Ctrl + K) */}
      {quickSwitcherOpen && (
        <Suspense fallback={null}>
          <QuickSwitcherModal
            open={quickSwitcherOpen}
        notes={notes}
        folders={folders}
        activeNote={activeNote}
        activeNoteId={activeNoteId}
        viewMode={viewMode}
        theme={theme}
        focusMode={focusMode}
        sidebarOpen={sidebarOpen}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onSelectNote={setActiveNoteId}
        onCreateNoteWithTitle={(title) => {
          const created = createNote(activeNote?.folderId ?? null, title);
          showToast(`Created "${created.title}"`);
        }}
        onOpenTemplates={() => setTemplatesModalOpen(true)}
        onOpenDataModal={() => setDataModalOpen(true)}
        onChangeViewMode={setViewMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
        onToggleTheme={toggleTheme}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onExportMarkdown={handleExportMarkdown}
        onExportHtml={handleExportHtml}
        onCopyCurrentNote={() => {
          if (!activeNote) return;
          void navigator.clipboard.writeText(activeNote.content);
          showToast(`Copied "${activeNote.title || 'Untitled Note'}" to clipboard`);
        }}
        onTogglePinCurrentNote={() => {
          if (activeNote) {
            toggleNotePinned(activeNote.id);
            showToast(activeNote.pinned ? 'Note unpinned' : 'Note pinned to top');
          }
        }}
        onDeleteCurrentNote={() => {
          if (activeNote) {
            handleDeleteNoteWithUndo(activeNote.id);
          }
        }}
        onGoBack={goBack}
        onGoForward={goForward}
        onExpandAllFolders={expandAllFolders}
        onCollapseAllFolders={collapseAllFolders}
        onStartFocusTimer={(minutes, phase) =>
          focusTimer.startTimer(minutes ?? 25, phase ?? 'focus')
        }
        onToggleTimerRunPause={focusTimer.toggleRunPause}
        onResetTimer={() => focusTimer.resetTimer(false)}
        timerIsRunning={focusTimer.isRunning}
            onClose={() => setQuickSwitcherOpen(false)}
          />
        </Suspense>
      )}

      {/* Quiet Toast Notification with Optional Undo Action */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-3 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] text-xs font-medium text-slate-800 dark:text-slate-100 shadow-lg"
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                if (toastTimerRef.current) {
                  window.clearTimeout(toastTimerRef.current);
                }
                const fn = toast.onAction;
                setToast(null);
                fn?.();
              }}
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
