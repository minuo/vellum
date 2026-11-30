import type { NoteDoc, NoteMeta } from '../types/workspace';

export function toNoteMeta(note: NoteDoc): NoteMeta {
  return {
    id: note.id,
    title: note.title,
    folderId: note.folderId,
    tags: note.tags,
    pinned: note.pinned,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export function reuseNoteMetas(
  notes: NoteDoc[],
  cache: Map<string, NoteMeta>
): NoteMeta[] {
  const liveIds = new Set<string>();

  const metas = notes.map((note) => {
    liveIds.add(note.id);
    const cached = cache.get(note.id);
    if (
      cached &&
      cached.title === note.title &&
      cached.folderId === note.folderId &&
      cached.tags === note.tags &&
      cached.pinned === note.pinned &&
      cached.createdAt === note.createdAt &&
      cached.updatedAt === note.updatedAt
    ) {
      return cached;
    }

    const meta = toNoteMeta(note);
    cache.set(note.id, meta);
    return meta;
  });

  for (const id of cache.keys()) {
    if (!liveIds.has(id)) cache.delete(id);
  }

  return metas;
}
