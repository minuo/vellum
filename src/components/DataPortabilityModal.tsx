import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileUp,
  Folder as FolderIcon,
  HardDriveUpload,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Folder, WorkspaceBackup } from '../types/workspace';
import { getFolderPath, parseWorkspaceBackup } from '../utils/markdown';
import {
  formatBytes,
  getStorageInfo,
  requestPersistentStorage,
  type StorageInfo,
} from '../utils/storageInfo';

const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

interface DataPortabilityModalProps {
  open: boolean;
  folders: Folder[];
  defaultFolderId: string | null;
  counts: { folders: number; notes: number; templates: number };
  onImportMarkdownFiles: (
    files: { name: string; content: string }[],
    folderId: string | null
  ) => void;
  onDownloadBackup: () => void;
  onRestoreBackup: (backup: WorkspaceBackup) => void;
  onRequestResetWorkspace: () => void;
  onClose: () => void;
}

export function DataPortabilityModal({
  open,
  folders,
  defaultFolderId,
  counts,
  onImportMarkdownFiles,
  onDownloadBackup,
  onRestoreBackup,
  onRequestResetWorkspace,
  onClose,
}: DataPortabilityModalProps) {
  const mdInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const [targetFolderId, setTargetFolderId] = useState<string | null>(defaultFolderId);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<WorkspaceBackup | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [isRequestingPersist, setIsRequestingPersist] = useState(false);
  const dialogRef = useDialogFocus<HTMLDivElement>(open);

  useEffect(() => {
    if (open) {
      setTargetFolderId(defaultFolderId);
      setPendingBackup(null);
      setErrorMessage(null);
      setIsDraggingFiles(false);
    }
  }, [open, defaultFolderId]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void getStorageInfo().then((info) => {
      if (!cancelled) setStorageInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const sortedFolders = useMemo(() => {
    return folders
      .map((f) => ({
        id: f.id,
        label: getFolderPath(f.id, folders),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [folders]);

  const localStorageLimitBytes = 5 * 1024 * 1024;
  const usagePercent = storageInfo
    ? Math.min(100, Math.round((storageInfo.localStorageBytes / localStorageLimitBytes) * 100))
    : 0;

  const handleRequestPersist = async () => {
    setIsRequestingPersist(true);
    await requestPersistentStorage();
    setStorageInfo(await getStorageInfo());
    setIsRequestingPersist(false);
  };

  if (!open) return null;

  const processMarkdownFileList = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);

    const validFiles = Array.from(fileList).filter((f) =>
      /\.(md|markdown|txt)$/i.test(f.name)
    );

    if (validFiles.length === 0) {
      setErrorMessage('Please choose .md, .markdown, or .txt files.');
      return;
    }

    const loaded = await Promise.all(
      validFiles.map(async (file) => ({
        name: file.name,
        content: await file.text(),
      }))
    );

    onImportMarkdownFiles(loaded, targetFolderId);
    onClose();
  };

  const handleBackupFileSelected = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setErrorMessage(null);

    if (file.size > MAX_BACKUP_BYTES) {
      setPendingBackup(null);
      setErrorMessage(
        `Backup file is too large (${formatBytes(file.size)}). Maximum supported size is 50 MB.`
      );
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseWorkspaceBackup(text);
      setPendingBackup(parsed);
    } catch (err) {
      setPendingBackup(null);
      setErrorMessage(err instanceof Error ? err.message : 'Unable to parse backup file.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-portability-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="data-portability-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Import & Workspace Backup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Import local Markdown files or save and restore a complete JSON backup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Section 1: Import Local Markdown Files */}
          <section>
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Import Markdown Files
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <FolderIcon className="h-3.5 w-3.5" />
                <span className="sr-only">Target folder</span>
                <select
                  value={targetFolderId ?? ''}
                  onChange={(e) => setTargetFolderId(e.target.value || null)}
                  aria-label="Target folder for imported notes"
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">Workspace (Root)</option>
                  {sortedFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFiles(true);
              }}
              onDragLeave={() => setIsDraggingFiles(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFiles(false);
                void processMarkdownFileList(e.dataTransfer.files);
              }}
              className={`rounded-lg border border-dashed p-5 text-center transition-colors ${
                isDraggingFiles
                  ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117]'
              }`}
            >
              <FileUp className="h-5 w-5 mx-auto text-slate-400 dark:text-slate-500" />
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Drop <span className="font-mono">.md</span> or <span className="font-mono">.txt</span> files here, or browse from disk
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                Frontmatter titles and tags are imported automatically.
              </p>
              <input
                ref={mdInputRef}
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                multiple
                className="hidden"
                onChange={(e) => {
                  void processMarkdownFileList(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => mdInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Choose Markdown Files</span>
              </button>
            </div>
          </section>

          {/* Section 2: Full Workspace JSON Backup & Restore */}
          <section className="pt-5 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Full Workspace Backup
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {counts.folders} folders · {counts.notes} notes · {counts.templates} templates
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Backup</span>
                </button>

                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    void handleBackupFileSelected(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <HardDriveUpload className="h-3.5 w-3.5" />
                  <span>Restore Backup</span>
                </button>
              </div>
            </div>

            {storageInfo?.supported && (
              <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117] px-3.5 py-3">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Workspace data (localStorage)
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {formatBytes(storageInfo.localStorageBytes)}
                    <span className="text-slate-400 dark:text-slate-500"> / ~5 MB</span>
                  </span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${usagePercent}%` }}
                    className={`h-full transition-all duration-200 ${
                      usagePercent >= 85
                        ? 'bg-red-500'
                        : usagePercent >= 60
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                    }`}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Browser origin usage: {formatBytes(storageInfo.usageBytes)} /{' '}
                  {formatBytes(storageInfo.quotaBytes)}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {storageInfo.persisted
                      ? 'Persistent storage granted; the browser will not clear data automatically.'
                      : 'The browser may clear local data when space runs low.'}
                  </span>
                  {!storageInfo.persisted && (
                    <button
                      type="button"
                      onClick={() => void handleRequestPersist()}
                      disabled={isRequestingPersist}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isRequestingPersist ? 'Requesting...' : 'Request persistent storage'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {pendingBackup && (
              <div className="mt-3 rounded-lg border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-700 dark:text-slate-200 tabular-nums">
                  <span className="font-semibold">Ready to restore:</span>{' '}
                  {pendingBackup.folders.length} folders, {pendingBackup.notes.length} notes,{' '}
                  {pendingBackup.templates.length} templates
                  {pendingBackup.images && pendingBackup.images.length > 0
                    ? `, ${pendingBackup.images.length} images`
                    : ''}
                  . This replaces your current workspace.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingBackup(null)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreBackup(pendingBackup);
                      onClose();
                    }}
                    className="px-3 py-1 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
                  >
                    Restore & Replace
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Reset Samples */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Restore the built-in sample documentation and templates.
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestResetWorkspace();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset samples</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
