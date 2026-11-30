import { useEffect, useMemo, useState } from 'react';
import { Folder as FolderIcon, LayoutTemplate, Plus, Trash2, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Folder, NoteDoc, NoteTemplate } from '../types/workspace';
import { getFolderPath } from '../utils/markdown';

interface SaveTemplateModalProps {
  note: NoteDoc | null;
  onSave: (note: NoteDoc, templateName: string) => void;
  onClose: () => void;
}

export function SaveTemplateModal({ note, onSave, onClose }: SaveTemplateModalProps) {
  const [name, setName] = useState('');
  const dialogRef = useDialogFocus<HTMLFormElement>(Boolean(note));

  useEffect(() => {
    if (note) {
      setName(note.title.trim() || 'Untitled Template');
    }
  }, [note]);

  useEffect(() => {
    if (!note) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [note, onClose]);

  if (!note) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(note, trimmed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-template-title"
      onClick={onClose}
    >
      <form
        ref={dialogRef}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="save-template-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Save note as template
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Captures the note content and tags for creating future notes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <label
            htmlFor="template-name-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Template name
          </label>
          <input
            id="template-name-input"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder="e.g. Weekly Engineering Sync"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAFAFA] dark:bg-[#0D1117] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        {note.tags.length > 0 && (
          <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            <span>Tags included: </span>
            <span className="text-slate-700 dark:text-slate-300">
              {note.tags.map((t) => `#${t}`).join(' · ')}
            </span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save Template
          </button>
        </div>
      </form>
    </div>
  );
}

interface TemplatesModalProps {
  open: boolean;
  templates: NoteTemplate[];
  folders: Folder[];
  defaultFolderId: string | null;
  onCreateFromTemplate: (templateId: string, folderId: string | null) => void;
  onDeleteTemplate: (templateId: string) => void;
  onClose: () => void;
}

export function TemplatesModal({
  open,
  templates,
  folders,
  defaultFolderId,
  onCreateFromTemplate,
  onDeleteTemplate,
  onClose,
}: TemplatesModalProps) {
  const [targetFolderId, setTargetFolderId] = useState<string | null>(defaultFolderId);

  useEffect(() => {
    if (open) {
      setTargetFolderId(defaultFolderId);
    }
  }, [open, defaultFolderId]);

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

  const dialogRef = useDialogFocus<HTMLDivElement>(open);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div>
              <h2
                id="templates-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                New note from template
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose a pre-defined or saved template to start writing immediately.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Target Folder Picker */}
        <div className="px-6 py-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F8FAFC] dark:bg-[#0D1117] flex items-center justify-between gap-4">
          <label
            htmlFor="template-target-folder"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            <FolderIcon className="h-3.5 w-3.5 text-slate-400" />
            <span>Create note in folder</span>
          </label>
          <select
            id="template-target-folder"
            value={targetFolderId ?? ''}
            onChange={(e) => setTargetFolderId(e.target.value || null)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="">Workspace (Root)</option>
            {sortedFolders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.label}
              </option>
            ))}
          </select>
        </div>

        {/* Template List */}
        <div className="flex-1 overflow-y-auto p-6">
          {templates.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No templates saved yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Open any note and click &ldquo;Save as template&rdquo; in the editor header to save it here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {templates.map((tpl) => {
                const previewLine = tpl.content
                  .split(/\r?\n/)
                  .map((line) => line.replace(/^#+\s*/, '').trim())
                  .filter(Boolean)
                  .slice(1, 3)
                  .join(' · ');

                return (
                  <div
                    key={tpl.id}
                    className="group rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAFAFA] dark:bg-[#0D1117] p-4 flex items-start justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tpl.name}
                      </h3>
                      {tpl.tags.length > 0 && (
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {tpl.tags.map((t) => `#${t}`).join(' · ')}
                        </div>
                      )}
                      {previewLine && (
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {previewLine}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onCreateFromTemplate(tpl.id, targetFolderId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Use template</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(tpl.id)}
                        title={`Delete template "${tpl.name}"`}
                        aria-label={`Delete template ${tpl.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
