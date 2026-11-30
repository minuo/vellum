import { memo, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Command,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Hash,
  LayoutTemplate,
  Pencil,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Folder, NoteMeta, NoteSortMode, SearchMatch } from '../types/workspace';
import { getFolderPath } from '../utils/markdown';

interface SidebarProps {
  folders: Folder[];
  notes: NoteMeta[];
  activeNoteId: string | null;
  expandedFolderIds: string[];
  tagCounts: { tag: string; count: number }[];
  selectedTag: string | null;
  tagFilteredNotes: NoteMeta[];
  searchQuery: string;
  searchResults: SearchMatch[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectNote: (noteId: string) => void;
  onToggleFolder: (folderId: string) => void;
  onCreateNote: (folderId: string | null) => void;
  onCreateFolder: (name: string, parentId: string | null) => void;
  onRenameFolder: (folderId: string, newName: string) => void;
  onRequestDeleteFolder: (folder: Folder) => void;
  onRequestDeleteNote: (noteId: string) => void;
  onMoveNote: (noteId: string, targetFolderId: string | null) => void;
  onMoveFolder: (folderId: string, targetParentId: string | null) => void;
  onSelectTag: (tag: string | null) => void;
  onSearchChange: (q: string) => void;
  onOpenTemplates: () => void;
  onRequestSaveAsTemplate: (noteId: string) => void;
  onOpenDataModal: () => void;
  onOpenQuickSwitcher: () => void;
  sortMode: NoteSortMode;
  onChangeSortMode: (mode: NoteSortMode) => void;
  onTogglePinNote: (noteId: string) => void;
  onExpandAllFolders: () => void;
  onCollapseAllFolders: () => void;
  onDropMarkdownFiles: (
    files: { name: string; content: string }[],
    folderId: string | null
  ) => void;
}

interface NoteRowProps {
  note: NoteMeta;
  depth: number;
  isActive: boolean;
  onSelectNote: (noteId: string) => void;
  onTogglePinNote: (noteId: string) => void;
  onRequestSaveAsTemplate: (noteId: string) => void;
  onRequestDeleteNote: (noteId: string) => void;
}

const NoteRow = memo(function NoteRow({
  note,
  depth,
  isActive,
  onSelectNote,
  onTogglePinNote,
  onRequestSaveAsTemplate,
  onRequestDeleteNote,
}: NoteRowProps) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/vellum-note-id', note.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      style={{ paddingLeft: `${12 + depth * 14}px` }}
      className={`group flex items-center justify-between gap-1.5 pr-2 py-1.5 rounded-md text-xs transition-colors ${
        isActive
          ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/50 dark:text-blue-300'
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800/70 dark:hover:text-slate-200'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelectNote(note.id)}
        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
      >
        <FileText
          className={`h-3.5 w-3.5 shrink-0 ${
            isActive
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-400 dark:text-slate-500'
          }`}
        />
        <span className="truncate">{note.title || 'Untitled Note'}</span>
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePinNote(note.id);
          }}
          title={note.pinned ? 'Unpin note' : 'Pin note'}
          aria-label={note.pinned ? `Unpin ${note.title || 'Untitled Note'}` : `Pin ${note.title || 'Untitled Note'}`}
          className={`p-1 rounded transition-opacity hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer ${
            note.pinned
              ? 'opacity-100 text-amber-500 dark:text-amber-400'
              : 'opacity-80 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Star className={`h-3 w-3 ${note.pinned ? 'fill-current' : ''}`} />
        </button>
        <div
          className={`flex items-center gap-0.5 transition-opacity ${
            isActive
              ? 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100'
              : 'opacity-80 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestSaveAsTemplate(note.id);
            }}
            title="Save as template"
            aria-label={`Save ${note.title || 'Untitled Note'} as template`}
            className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
          >
            <BookmarkPlus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestDeleteNote(note.id);
            }}
            title="Delete note"
            aria-label={`Delete ${note.title || 'Untitled Note'}`}
            className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
});

export function Sidebar({
  folders,
  notes,
  activeNoteId,
  expandedFolderIds,
  tagCounts,
  selectedTag,
  tagFilteredNotes,
  searchQuery,
  searchResults,
  searchInputRef,
  onSelectNote,
  onToggleFolder,
  onCreateNote,
  onCreateFolder,
  onRenameFolder,
  onRequestDeleteFolder,
  onRequestDeleteNote,
  onMoveNote,
  onMoveFolder,
  onSelectTag,
  onSearchChange,
  onOpenTemplates,
  onRequestSaveAsTemplate,
  onOpenDataModal,
  onOpenQuickSwitcher,
  sortMode,
  onChangeSortMode,
  onTogglePinNote,
  onExpandAllFolders,
  onCollapseAllFolders,
  onDropMarkdownFiles,
}: SidebarProps) {
  const [creatingFolderParentId, setCreatingFolderParentId] = useState<string | null | undefined>(
    undefined
  );
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dragOverFolderId, setDragOverFolderId] = useState<string | 'root' | null>(null);

  const isSearching = searchQuery.trim().length > 0;

  const foldersByParent = useMemo(() => {
    const map = new Map<string | null, Folder[]>();
    for (const folder of folders) {
      const list = map.get(folder.parentId) ?? [];
      list.push(folder);
      map.set(folder.parentId, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [folders]);

  const compareNotes = useMemo(() => {
    return (a: NoteMeta, b: NoteMeta) => {
      if (sortMode === 'title') {
        return (a.title || 'Untitled Note').localeCompare(b.title || 'Untitled Note');
      }
      if (sortMode === 'created') {
        return b.createdAt - a.createdAt;
      }
      return b.updatedAt - a.updatedAt;
    };
  }, [sortMode]);

  const notesByFolder = useMemo(() => {
    const map = new Map<string | null, NoteMeta[]>();
    for (const note of notes) {
      const list = map.get(note.folderId) ?? [];
      list.push(note);
      map.set(note.folderId, list);
    }
    for (const [, list] of map) {
      list.sort(compareNotes);
    }
    return map;
  }, [notes, compareNotes]);

  const pinnedNotes = useMemo(() => {
    return notes.filter((n) => n.pinned).sort(compareNotes);
  }, [notes, compareNotes]);

  const sortedTagFilteredNotes = useMemo(() => {
    return [...tagFilteredNotes].sort(compareNotes);
  }, [tagFilteredNotes, compareNotes]);

  const handleCommitNewFolder = () => {
    if (creatingFolderParentId === undefined) return;
    if (newFolderName.trim()) {
      onCreateFolder(newFolderName.trim(), creatingFolderParentId);
    }
    setNewFolderName('');
    setCreatingFolderParentId(undefined);
  };

  const handleCommitRenameFolder = (folderId: string) => {
    if (renameDraft.trim()) {
      onRenameFolder(folderId, renameDraft.trim());
    }
    setRenamingFolderId(null);
    setRenameDraft('');
  };

  const handleDropOnFolder = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const validFiles = Array.from(e.dataTransfer.files).filter((f) =>
        /\.(md|markdown|txt)$/i.test(f.name)
      );
      if (validFiles.length > 0) {
        const loaded = await Promise.all(
          validFiles.map(async (file) => ({
            name: file.name,
            content: await file.text(),
          }))
        );
        onDropMarkdownFiles(loaded, targetFolderId);
      }
      return;
    }

    const draggedFolderId = e.dataTransfer.getData('text/vellum-folder-id');
    if (draggedFolderId) {
      onMoveFolder(draggedFolderId, targetFolderId);
      return;
    }

    const draggedNoteId = e.dataTransfer.getData('text/vellum-note-id');
    if (draggedNoteId) {
      onMoveNote(draggedNoteId, targetFolderId);
    }
  };

  const renderFolderBranch = (folder: Folder, depth: number) => {
    const isExpanded = expandedFolderIds.includes(folder.id);
    const childFolders = foldersByParent.get(folder.id) ?? [];
    const childNotes = notesByFolder.get(folder.id) ?? [];
    const isRenaming = renamingFolderId === folder.id;
    const isCreatingSubfolder = creatingFolderParentId === folder.id;
    const isDragTarget = dragOverFolderId === folder.id;

    return (
      <div key={folder.id}>
        <div
          draggable={!isRenaming}
          onDragStart={(e) => {
            if (isRenaming) return;
            e.stopPropagation();
            e.dataTransfer.setData('text/vellum-folder-id', folder.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOverFolderId(folder.id);
          }}
          onDragLeave={() => {
            if (dragOverFolderId === folder.id) setDragOverFolderId(null);
          }}
          onDrop={(e) => handleDropOnFolder(e, folder.id)}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className={`group flex items-center justify-between gap-1 pr-2 py-1.5 rounded-md text-xs transition-colors ${
            isDragTarget
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <button
            type="button"
            onClick={() => onToggleFolder(folder.id)}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
            ) : (
              <FolderIcon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
            )}
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') handleCommitRenameFolder(folder.id);
                  if (e.key === 'Escape') {
                    setRenamingFolderId(null);
                    setRenameDraft('');
                  }
                }}
                onBlur={() => handleCommitRenameFolder(folder.id)}
                className="w-full bg-white dark:bg-[#0D1117] px-1.5 py-0.5 rounded border border-blue-500 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            ) : (
              <span className="truncate font-medium">{folder.name}</span>
            )}
          </button>

          {!isRenaming && (
            <div className="flex items-center gap-0.5 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateNote(folder.id);
                }}
                title="New note in folder"
                aria-label={`New note in ${folder.name}`}
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <FilePlus2 className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isExpanded) onToggleFolder(folder.id);
                  setCreatingFolderParentId(folder.id);
                  setNewFolderName('');
                }}
                title="New subfolder"
                aria-label={`New subfolder in ${folder.name}`}
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <FolderPlus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRenamingFolderId(folder.id);
                  setRenameDraft(folder.name);
                }}
                title="Rename folder"
                aria-label={`Rename ${folder.name}`}
                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestDeleteFolder(folder);
                }}
                title="Delete folder"
                aria-label={`Delete ${folder.name}`}
                className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {isExpanded && (
          <div>
            {isCreatingSubfolder && (
              <div
                style={{ paddingLeft: `${24 + depth * 14}px` }}
                className="pr-2 py-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitNewFolder();
                    if (e.key === 'Escape') {
                      setNewFolderName('');
                      setCreatingFolderParentId(undefined);
                    }
                  }}
                  onBlur={handleCommitNewFolder}
                  placeholder="Subfolder name..."
                  aria-label="New subfolder name"
                  className="w-full bg-white dark:bg-[#0D1117] px-2 py-1 rounded border border-blue-500 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            )}

            {childFolders.map((sub) => renderFolderBranch(sub, depth + 1))}
            {childNotes.map((note) => renderNoteRow(note, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderNoteRow = (note: NoteMeta, depth: number, keyPrefix = 'note') => (
    <NoteRow
      key={`${keyPrefix}-${note.id}`}
      note={note}
      depth={depth}
      isActive={note.id === activeNoteId}
      onSelectNote={onSelectNote}
      onTogglePinNote={onTogglePinNote}
      onRequestSaveAsTemplate={onRequestSaveAsTemplate}
      onRequestDeleteNote={onRequestDeleteNote}
    />
  );

  const rootFolders = foldersByParent.get(null) ?? [];
  const rootNotes = notesByFolder.get(null) ?? [];

  return (
    <aside
      aria-label="Workspace navigation"
      className="h-full w-72 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0B0F15] flex flex-col select-none"
    >
      {/* Top Header & Creation Actions */}
      <div className="px-3 pt-3 pb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
          Workspace
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenQuickSwitcher}
            title="Command Palette & Quick Actions (Ctrl + K)"
            aria-label="Open Command Palette"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Command className="h-3 w-3" />
            <span>Commands</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingFolderParentId(null);
              setNewFolderName('');
            }}
            title="New folder"
            aria-label="New folder"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>New folder</span>
          </button>
        </div>
      </div>

      <div className="px-3 pb-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onCreateNote(null)}
          title="Create blank note"
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>New note</span>
        </button>
        <button
          type="button"
          onClick={onOpenTemplates}
          title="Create a new note from a template"
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LayoutTemplate className="h-3.5 w-3.5" />
          <span>From template</span>
        </button>
      </div>

      {/* Instant Full-Text Search Input */}
      <div className="px-3 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="relative flex items-center">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter notes in tree..."
            aria-label="Instant full-text search"
            className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Tag Filter Strip */}
      {tagCounts.length > 0 && (
        <div className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center justify-between mb-1.5 px-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Filter by tag
            </span>
            {selectedTag && (
              <button
                type="button"
                onClick={() => onSelectTag(null)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
            {tagCounts.map(({ tag, count }) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(active ? null : tag)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Hash className="h-3 w-3 opacity-70" />
                  <span>{tag}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Navigation Area: Search Results OR Tag Filtered List OR Collapsible Folder Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5">
        {isSearching ? (
          <div>
            <div className="px-2 pb-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {searchResults.length}{' '}
              {searchResults.length === 1 ? 'result' : 'results'}
              {selectedTag ? ` in #${selectedTag}` : ''}
            </div>

            {searchResults.length === 0 ? (
              <div className="px-2 py-6 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No matching notes found.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {searchResults.map((match) => {
                  const isActive = match.note.id === activeNoteId;
                  return (
                    <button
                      key={match.note.id}
                      type="button"
                      onClick={() => onSelectNote(match.note.id)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-blue-500/40 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        <HighlightedText
                          text={match.note.title || 'Untitled Note'}
                          query={searchQuery}
                        />
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        {match.folderPath}
                      </div>
                      {match.snippet && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          <HighlightedText text={match.snippet} query={searchQuery} />
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : selectedTag ? (
          <div>
            <div className="px-2 pb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                #{selectedTag} · {tagFilteredNotes.length}{' '}
                {tagFilteredNotes.length === 1 ? 'note' : 'notes'}
              </span>
              <button
                type="button"
                onClick={() => onCreateNote(null)}
                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                + New
              </button>
            </div>
            <div className="space-y-0.5">
              {sortedTagFilteredNotes.map((note) => {
                const isActive = note.id === activeNoteId;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onSelectNote(note.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-md transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="text-xs font-medium truncate">
                      {note.title || 'Untitled Note'}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                      {getFolderPath(note.folderId, folders)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverFolderId('root');
            }}
            onDragLeave={() => {
              if (dragOverFolderId === 'root') setDragOverFolderId(null);
            }}
            onDrop={(e) => handleDropOnFolder(e, null)}
            className="min-h-full"
          >
            <div className="px-2 pb-2 flex items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500">
              <label className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300 transition-colors">
                <ArrowUpDown className="h-3 w-3 shrink-0" />
                <span className="sr-only">Sort notes by</span>
                <select
                  value={sortMode}
                  onChange={(e) => onChangeSortMode(e.target.value as NoteSortMode)}
                  aria-label="Sort notes by"
                  className="bg-transparent text-[11px] font-medium text-slate-500 dark:text-slate-400 focus:outline-none cursor-pointer"
                >
                  <option value="updated" className="bg-white dark:bg-[#161B22]">
                    Sort: Updated
                  </option>
                  <option value="title" className="bg-white dark:bg-[#161B22]">
                    Sort: Title
                  </option>
                  <option value="created" className="bg-white dark:bg-[#161B22]">
                    Sort: Created
                  </option>
                </select>
              </label>

              {folders.length > 0 && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={onExpandAllFolders}
                    title="Expand all folders"
                    aria-label="Expand all folders"
                    className="p-1 rounded hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onCollapseAllFolders}
                    title="Collapse all folders"
                    aria-label="Collapse all folders"
                    className="p-1 rounded hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ChevronsDownUp className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {pinnedNotes.length > 0 && (
              <div className="mb-2 pb-2 border-b border-slate-200/70 dark:border-slate-800/70">
                <div className="px-2 pb-1 flex items-center justify-between text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  <span>Pinned</span>
                  <span className="tabular-nums">{pinnedNotes.length}</span>
                </div>
                {pinnedNotes.map((note) => renderNoteRow(note, 0, 'pinned'))}
              </div>
            )}

            {creatingFolderParentId === null && (
              <div className="px-2 py-1 mb-1">
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitNewFolder();
                    if (e.key === 'Escape') {
                      setNewFolderName('');
                      setCreatingFolderParentId(undefined);
                    }
                  }}
                  onBlur={handleCommitNewFolder}
                  placeholder="Folder name..."
                  aria-label="New folder name"
                  className="w-full bg-white dark:bg-[#0D1117] px-2 py-1 rounded border border-blue-500 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            )}

            {rootFolders.map((folder) => renderFolderBranch(folder, 0))}

            {rootNotes.length > 0 && (
              <div className={rootFolders.length > 0 ? 'mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70' : ''}>
                {rootNotes.map((note) => renderNoteRow(note, 0))}
              </div>
            )}

            {folders.length === 0 && notes.length === 0 && (
              <div className="px-3 py-8 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your workspace is empty.
                </p>
                <button
                  type="button"
                  onClick={() => onCreateNote(null)}
                  className="mt-3 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Create First Note
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quiet Workspace Footer Action */}
      <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
        <span className="tabular-nums">
          {notes.length} {notes.length === 1 ? 'note' : 'notes'}
        </span>
        <button
          type="button"
          onClick={onOpenDataModal}
          className="inline-flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Import Markdown files or download/restore workspace backup"
        >
          <HardDrive className="h-3 w-3" />
          <span>Import / Backup</span>
        </button>
      </div>
    </aside>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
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
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={idx}
            className="bg-blue-100 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200 rounded-xs px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}
