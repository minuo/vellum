import { describe, expect, it } from 'vitest';
import type { NoteDoc } from '../types/workspace';
import {
  extractWikiLinks,
  parseWorkspaceBackup,
  renderMarkdownWithToc,
  searchNotes,
  toggleMarkdownTaskAtIndex,
} from './markdown';

function makeNote(patch: Partial<NoteDoc> & Pick<NoteDoc, 'id'>): NoteDoc {
  return {
    id: patch.id,
    title: patch.title ?? 'Untitled',
    content: patch.content ?? '',
    folderId: patch.folderId ?? null,
    tags: patch.tags ?? [],
    pinned: patch.pinned ?? false,
    targetWordCount: patch.targetWordCount ?? null,
    createdAt: patch.createdAt ?? 1,
    updatedAt: patch.updatedAt ?? 1,
  };
}

describe('toggleMarkdownTaskAtIndex', () => {
  it('ignores task-like lines inside fenced code blocks', () => {
    const markdown = [
      '```md',
      '- [ ] example only',
      '```',
      '',
      '- [ ] real task',
      '- [x] done task',
    ].join('\n');

    const toggled = toggleMarkdownTaskAtIndex(markdown, 0);

    expect(toggled).toContain('- [ ] example only');
    expect(toggled).toContain('- [x] real task');
    expect(toggled).toContain('- [x] done task');
  });

  it('toggles the requested task back and forth', () => {
    const markdown = '- [ ] first\n- [ ] second';

    const toggled = toggleMarkdownTaskAtIndex(markdown, 1);
    expect(toggled).toContain('- [ ] first');
    expect(toggled).toContain('- [x] second');

    expect(toggleMarkdownTaskAtIndex(toggled, 1)).toBe(markdown);
  });
});

describe('extractWikiLinks', () => {
  it('deduplicates targets case-insensitively and ignores code', () => {
    const markdown = [
      '[[Alpha]] and [[Alpha|alias]]',
      '`[[InlineCode]]`',
      '```',
      '[[FencedCode]]',
      '```',
      '[[Beta Note]]',
    ].join('\n');

    expect(extractWikiLinks(markdown)).toEqual(['Alpha', 'Beta Note']);
  });
});

describe('renderMarkdownWithToc', () => {
  it('highlights every search occurrence across separate text nodes', () => {
    const { html } = renderMarkdownWithToc('alpha beta\n\nalpha gamma', undefined, 'alpha');

    const highlights = html.match(/vellum-search-highlight/g) ?? [];
    expect(highlights).toHaveLength(2);
  });
});

describe('searchNotes', () => {
  it('prioritizes title matches and returns content snippets', () => {
    const notes = [
      makeNote({ id: 'body', title: 'Body only', content: 'alpha in body' }),
      makeNote({ id: 'title', title: 'Alpha guide', content: 'text' }),
    ];

    const results = searchNotes(notes, [], 'alpha');

    expect(results.map((result) => result.note.id)).toEqual(['title', 'body']);
    expect(results[0].titleMatch).toBe(true);
    expect(results[1].snippet).toContain('alpha');
  });

  it('reads fresh content from a new note object', () => {
    const original = makeNote({ id: 'n1', title: 'Note', content: 'nothing here' });
    expect(searchNotes([original], [], 'needle')).toHaveLength(0);

    const updated = { ...original, content: 'a needle appears', updatedAt: 2 };
    expect(searchNotes([updated], [], 'needle')).toHaveLength(1);
  });
});

describe('parseWorkspaceBackup', () => {
  it('rejects invalid JSON and missing required arrays', () => {
    expect(() => parseWorkspaceBackup('{')).toThrow('not valid JSON');
    expect(() => parseWorkspaceBackup('{}')).toThrow(
      'missing required folders or notes arrays'
    );
  });

  it('normalizes folders, folder references, and tags', () => {
    const backup = parseWorkspaceBackup(
      JSON.stringify({
        folders: [{ id: 'folder-1', name: '  Work  ' }],
        notes: [
          {
            id: 'note-1',
            title: 'Note',
            content: 'Body',
            folderId: 'missing-folder',
            tags: ['ok', 1, '   '],
          },
        ],
      })
    );

    expect(backup.version).toBe(1);
    expect(backup.folders[0]).toMatchObject({
      id: 'folder-1',
      name: 'Work',
      parentId: null,
    });
    expect(backup.notes[0]).toMatchObject({
      id: 'note-1',
      folderId: null,
      tags: ['ok'],
    });
  });
});
