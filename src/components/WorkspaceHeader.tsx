import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  FileCode2,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PenLine,
  Sun,
} from 'lucide-react';
import { TimerPhase } from '../hooks/useFocusTimer';
import { NoteDoc, SaveStatus, ThemeMode, ViewMode } from '../types/workspace';
import { FocusTimer } from './FocusTimer';

interface WorkspaceHeaderProps {
  activeNote: NoteDoc | null;
  folderPath: string;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExportMarkdown: () => void;
  onExportHtml: () => void;
  saveStatus: SaveStatus;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  focusTimer: {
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
  };
}

export function WorkspaceHeader({
  activeNote,
  folderPath,
  viewMode,
  onChangeViewMode,
  sidebarOpen,
  onToggleSidebar,
  focusMode,
  onToggleFocusMode,
  theme,
  onToggleTheme,
  onExportMarkdown,
  onExportHtml,
  saveStatus,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
  focusTimer,
}: WorkspaceHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="h-13 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
      {/* Left Zone: Sidebar toggle + Wordmark (never crushed) + Breadcrumb (xl+) */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0 xl:min-w-0 xl:flex-1">
        {!focusMode && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={sidebarOpen ? 'Collapse sidebar (Cmd/Ctrl + \\)' : 'Expand sidebar (Cmd/Ctrl + \\)'}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="p-1.5 sm:p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}

        <span className="hidden min-[420px]:inline text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          Vellum
        </span>

        {(onGoBack || onGoForward) && (
          <div className="hidden md:inline-flex items-center gap-0.5 shrink-0" role="group" aria-label="Note history">
            <button
              type="button"
              onClick={onGoBack}
              disabled={!canGoBack}
              title="Back to previous note (Alt + Left)"
              aria-label="Previous note"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onGoForward}
              disabled={!canGoForward}
              title="Forward to next note (Alt + Right)"
              aria-label="Next note"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeNote && (
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500 min-w-0">
            <span aria-hidden="true">/</span>
            <span className="truncate max-w-[160px] text-slate-500 dark:text-slate-400">
              {folderPath}
            </span>
            <span aria-hidden="true">/</span>
            <span className="truncate max-w-[200px] font-medium text-slate-700 dark:text-slate-200">
              {activeNote.title || 'Untitled Note'}
            </span>
          </div>
        )}
      </div>

      {/* Right Zone: View Mode + Timer + Desktop/Tablet Controls + Mobile Menu + Save Status */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* View mode segmented control */}
        <div
          className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 shrink-0"
          role="group"
          aria-label="Editor view mode"
        >
          <button
            type="button"
            onClick={() => onChangeViewMode('edit')}
            title="Edit view"
            aria-label="Edit view"
            className={`flex items-center gap-1.5 px-2 lg:px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'edit'
                ? 'bg-white dark:bg-[#161B22] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('split')}
            title="Split view"
            aria-label="Split view"
            className={`flex items-center gap-1.5 px-2 lg:px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'split'
                ? 'bg-white dark:bg-[#161B22] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Split</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('preview')}
            title="Preview view"
            aria-label="Preview view"
            className={`flex items-center gap-1.5 px-2 lg:px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-white dark:bg-[#161B22] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Preview</span>
          </button>
        </div>

        {/* Pomodoro Focus Timer */}
        <FocusTimer
          phase={focusTimer.phase}
          durationSeconds={focusTimer.durationSeconds}
          remainingSeconds={focusTimer.remainingSeconds}
          isRunning={focusTimer.isRunning}
          isActivated={focusTimer.isActivated}
          completedSessions={focusTimer.completedSessions}
          onStart={focusTimer.onStart}
          onToggleRunPause={focusTimer.onToggleRunPause}
          onReset={focusTimer.onReset}
          onSelectPreset={focusTimer.onSelectPreset}
        />

        {/* Tablet & Desktop Controls (sm+) */}
        <div className="hidden sm:flex items-center gap-1.5 lg:gap-2 shrink-0">
          {/* Focus Mode toggle */}
          <button
            type="button"
            onClick={onToggleFocusMode}
            title={focusMode ? 'Exit Focus Mode (Esc)' : 'Enter Focus Mode (Cmd/Ctrl + Shift + F)'}
            aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
            className={`flex items-center gap-1.5 p-1.5 xl:px-2.5 xl:py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              focusMode
                ? 'border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden xl:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 lg:p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {/* One-Click Export Buttons */}
          {activeNote && (
            <div className="flex items-center gap-1.5 pl-1.5 border-l border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onExportMarkdown}
                title="Download as Markdown (.md)"
                aria-label="Export Markdown"
                className="flex items-center gap-1.5 px-2 lg:px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="hidden md:block h-3.5 w-3.5" />
                <span>
                  <span className="hidden lg:inline">Export </span>.md
                </span>
              </button>
              <button
                type="button"
                onClick={onExportHtml}
                title="Download as standalone HTML (.html)"
                aria-label="Export HTML"
                className="flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileCode2 className="hidden md:block h-3.5 w-3.5" />
                <span>
                  <span className="hidden lg:inline">Export </span>.html
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile Overflow Actions Menu (< sm) */}
        <div ref={mobileMenuRef} className="relative sm:hidden shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            title="More actions"
            aria-label="More workspace actions"
            aria-expanded={mobileMenuOpen}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {mobileMenuOpen && (
            <div
              role="menu"
              aria-label="Workspace actions"
              className="fixed right-3 top-14 w-52 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] p-1.5 shadow-xl z-50 space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleFocusMode();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {focusMode ? (
                  <Minimize2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>{focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleTheme();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
              </button>

              {activeNote && (
                <>
                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onExportMarkdown();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                    <span>Export Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onExportHtml();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    <span>Export HTML (.html)</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Save Status Indicator */}
        {activeNote && (
          <div
            role="status"
            aria-live="polite"
            title={
              saveStatus === 'saving'
                ? 'Saving changes...'
                : saveStatus === 'error'
                  ? 'Local storage is full or unavailable. Changes are not being saved.'
                  : 'All changes saved locally'
            }
            className="flex items-center justify-end gap-1 sm:gap-1.5 pl-1.5 sm:pl-2 border-l border-slate-200 dark:border-slate-800 sm:min-w-[74px] text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0"
          >
            {saveStatus === 'saving' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 animate-spin shrink-0" />
                <span className="text-slate-500 dark:text-slate-400">Saving...</span>
              </>
            ) : saveStatus === 'error' ? (
              <>
                <AlertCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400 shrink-0" />
                <span className="text-red-600 dark:text-red-400">Save failed</span>
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-slate-500 dark:text-slate-400">Saved</span>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
