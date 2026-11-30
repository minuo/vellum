import { describe, expect, it } from 'vitest';
import type { NoteDoc } from '../types/workspace';
import { reuseNoteMetas } from './noteMeta';

function makeNote(patch: Partial<NoteDoc> & Pick<NoteDoc, 'id'>): NoteDoc {
  return {
    id: patch.id,
    title: patch.title ?? 'Note',
    content: patch.content ?? '',
    folderId: patch.folderId ?? null,
    tags: patch.tags ?? [],
    pinned: patch.pinned ?? false,
    targetWordCount: patch.targetWordCount ?? null,
    createdAt: patch.createdAt ?? 1,
    updatedAt: patch.updatedAt ?? 1,
  };
}

describe('reuseNoteMetas', () => {
  it('reuses metadata objects when only content changes', () => {
    const cache = new Map();
    const first = makeNote({ id: 'a', content: 'one' });
    const [firstMeta] = reuseNoteMetas([first], cache);

    const second = { ...first, content: 'two' };
    const [secondMeta] = reuseNoteMetas([second], cache);

    expect(secondMeta).toBe(firstMeta);
    expect('content' in secondMeta).toBe(false);
  });

  it('creates new metadata when metadata fields change and removes deleted ids', () => {
    const cache = new Map();
    const note = makeNote({ id: 'a', title: 'Original' });
    const [originalMeta] = reuseNoteMetas([note], cache);

    const renamed = { ...note, title: 'Renamed' };
    const [renamedMeta] = reuseNoteMetas([renamed], cache);
    expect(renamedMeta).not.toBe(originalMeta);
    expect(renamedMeta.title).toBe('Renamed');

    reuseNoteMetas([], cache);
    expect(cache.size).toBe(0);
  });
});
