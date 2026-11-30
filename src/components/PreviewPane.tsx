import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Link2, ListTree } from 'lucide-react';
import { NoteDoc } from '../types/workspace';
import {
  extractWikiLinks,
  renderMarkdownWithToc,
  toggleMarkdownTaskAtIndex,
} from '../utils/markdown';
import { getCachedImageRecord, getImageMap } from '../utils/imageStore';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { TableOfContents } from './TableOfContents';

interface WikiLinkCacheEntry {
  updatedAt: number;
  links: string[];
}

interface PreviewPaneProps {
  note: NoteDoc;
  allNotes: NoteDoc[];
  folderPath: string;
  searchQuery?: string;
  onUpdateContent: (nextContent: string) => void;
  onSelectNote: (noteId: string) => void;
  onCreateLinkedNote: (title: string, folderId: string | null) => void;
  onNotify?: (message: string) => void;
  externalScrollRef?: React.RefObject<HTMLDivElement | null>;
  onPreviewScroll?: () => void;
}

export function PreviewPane({
  note,
  allNotes,
  folderPath,
  searchQuery,
  onUpdateContent,
  onSelectNote,
  onCreateLinkedNote,
  onNotify,
  externalScrollRef,
  onPreviewScroll,
}: PreviewPaneProps) {
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = externalScrollRef ?? internalScrollRef;
  const proseContainerRef = useRef<HTMLDivElement>(null);

  // Debounce expensive Markdown parsing while typing, but apply immediately on note switch.
  const debouncedContent = useDebouncedValue(note.content, 120, note.id);
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 150);

  const knownNoteTitles = useMemo(() => {
    const set = new Set<string>();
    for (const item of allNotes) {
      const normalized = item.title.trim().toLowerCase();
      if (normalized) set.add(normalized);
    }
    return set;
  }, [allNotes]);

  const { html: renderedHtml, headings } = useMemo(
    () => renderMarkdownWithToc(debouncedContent, knownNoteTitles, debouncedSearchQuery),
    [debouncedContent, knownNoteTitles, debouncedSearchQuery]
  );

  useLayoutEffect(() => {
    const container = proseContainerRef.current;
    if (!container) return;
    const imgs = Array.from(
      container.querySelectorAll('img[data-vellum-img-id]')
    ) as HTMLImageElement[];
    if (imgs.length === 0) return;

    const uncachedImgs: HTMLImageElement[] = [];
    const uncachedIds: string[] = [];

    for (const img of imgs) {
      const id = img.getAttribute('data-vellum-img-id') || '';
      if (!id) continue;
      const cached = getCachedImageRecord(id);
      if (cached) {
        img.src = cached.dataUrl;
        img.removeAttribute('data-missing');
      } else {
        uncachedImgs.push(img);
        uncachedIds.push(id);
      }
    }

    if (uncachedIds.length === 0) return;
    let cancelled = false;

    void getImageMap(uncachedIds).then((map) => {
      if (cancelled) return;
      for (const img of uncachedImgs) {
        const id = img.getAttribute('data-vellum-img-id');
        if (!id) continue;
        const record = map[id];
        if (record) {
          img.src = record.dataUrl;
          img.removeAttribute('data-missing');
        } else {
          img.setAttribute('data-missing', 'true');
          if (!img.alt) img.alt = 'Missing local image';
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [renderedHtml]);

  const wikiLinkCacheRef = useRef(new Map<string, WikiLinkCacheEntry>());

  const backlinks = useMemo(() => {
    const currentTitle = note.title.trim().toLowerCase();
    if (!currentTitle) return [];

    const cache = wikiLinkCacheRef.current;
    const liveNoteIds = new Set(allNotes.map((candidate) => candidate.id));
    for (const cachedId of cache.keys()) {
      if (!liveNoteIds.has(cachedId)) {
        cache.delete(cachedId);
      }
    }

    return allNotes.filter((candidate) => {
      if (candidate.id === note.id) return false;

      const cached = cache.get(candidate.id);
      let links: string[];
      if (cached && cached.updatedAt === candidate.updatedAt) {
        links = cached.links;
      } else {
        links = extractWikiLinks(candidate.content);
        cache.set(candidate.id, { updatedAt: candidate.updatedAt, links });
      }

      return links.some((target) => target.toLowerCase() === currentTitle);
    });
  }, [allNotes, note.id, note.title]);

  const [inlineTocOpen, setInlineTocOpen] = useState(false);
  const [railTocOpen, setRailTocOpen] = useState(true);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(
    headings[0]?.id ?? null
  );

  // Reset active heading when switching notes or when headings change
  useEffect(() => {
    setActiveHeadingId((prev) => {
      if (prev && headings.some((h) => h.id === prev)) return prev;
      return headings[0]?.id ?? null;
    });
  }, [note.id, headings]);

  // Track active heading as the user scrolls PreviewPane
  useEffect(() => {
    const scrollEl = scrollContainerRef.current;
    const proseEl = proseContainerRef.current;
    if (!scrollEl || !proseEl || headings.length === 0) return;

    const handleScroll = () => {
      const containerTop = scrollEl.getBoundingClientRect().top;
      let currentId = headings[0]?.id ?? null;

      for (const heading of headings) {
        const el = proseEl.querySelector(`#${CSS.escape(heading.id)}`);
        if (!el) continue;
        const offsetFromTop = el.getBoundingClientRect().top - containerTop;
        if (offsetFromTop <= 72) {
          currentId = heading.id;
        } else {
          break;
        }
      }

      setActiveHeadingId(currentId);
    };

    scrollEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => scrollEl.removeEventListener('scroll', handleScroll);
  }, [headings, scrollContainerRef]);

  const handleSelectHeading = useCallback((headingId: string) => {
    const scrollEl = scrollContainerRef.current;
    const proseEl = proseContainerRef.current;
    if (!scrollEl || !proseEl) return;

    const targetEl = proseEl.querySelector(`#${CSS.escape(headingId)}`);
    if (!targetEl) return;

    const containerRect = scrollEl.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const nextScrollTop = scrollEl.scrollTop + (targetRect.top - containerRect.top) - 24;

    scrollEl.scrollTo({
      top: Math.max(0, nextScrollTop),
      behavior: 'smooth',
    });
    setActiveHeadingId(headingId);
  }, []);

  const formattedUpdated = useMemo(() => {
    return new Date(note.updatedAt).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }, [note.updatedAt]);

  const handlePreviewClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;

    // Toggle task list checkbox back into Markdown source
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const idxAttr = target.getAttribute('data-task-index');
      if (idxAttr !== null) {
        const index = Number(idxAttr);
        if (!Number.isNaN(index)) {
          const nextMarkdown = toggleMarkdownTaskAtIndex(note.content, index);
          onUpdateContent(nextMarkdown);
        }
      }
      return;
    }

    // Wiki-link navigation or on-demand note creation
    const wikiAnchor = target.closest('a[data-wikilink]') as HTMLAnchorElement | null;
    if (wikiAnchor) {
      e.preventDefault();
      const targetTitle = (wikiAnchor.getAttribute('data-wikilink') || '').trim();
      if (!targetTitle) return;
      const matched = allNotes.find(
        (candidate) => candidate.title.trim().toLowerCase() === targetTitle.toLowerCase()
      );
      if (matched) {
        onSelectNote(matched.id);
      } else {
        onCreateLinkedNote(targetTitle, note.folderId);
      }
      return;
    }

    // Copy code block content
    const copyBtn = target.closest('[data-copy-code="true"]') as HTMLButtonElement | null;
    if (copyBtn) {
      const wrapper = copyBtn.closest('.code-block-wrapper');
      const codeEl = wrapper?.querySelector('pre code');
      if (codeEl) {
        try {
          await navigator.clipboard.writeText(codeEl.textContent || '');
          const original = copyBtn.textContent;
          copyBtn.textContent = 'Copied';
          onNotify?.('Code copied to clipboard');
          setTimeout(() => {
            copyBtn.textContent = original || 'Copy';
          }, 1400);
        } catch {
          onNotify?.('Unable to copy to clipboard');
        }
      }
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      onScroll={onPreviewScroll}
      className="@container h-full overflow-y-auto bg-white dark:bg-[#0D1117]"
    >
      <div className="mx-auto max-w-[1040px] px-6 sm:px-10 py-8 sm:py-10 flex items-start justify-center gap-10">
        {/* Main Document Column */}
        <div className="min-w-0 flex-1 max-w-[72ch]">
          {/* Clean unboxed document metadata line + TOC toggle */}
          <div className="mb-6 pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span>{folderPath}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Updated {formattedUpdated}</span>
              {note.tags.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{note.tags.map((t) => `#${t}`).join('  ')}</span>
                </>
              )}
            </div>

            {headings.length > 0 && (
              <>
                {/* Compact inline TOC toggle for narrow / split containers */}
                <button
                  type="button"
                  onClick={() => setInlineTocOpen((prev) => !prev)}
                  aria-expanded={inlineTocOpen}
                  className="@[920px]:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ListTree className="h-3.5 w-3.5" />
                  <span>Contents</span>
                  <span className="tabular-nums text-slate-400 dark:text-slate-500">
                    ({headings.length})
                  </span>
                  {inlineTocOpen ? (
                    <ChevronDown className="h-3 w-3 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-slate-400" />
                  )}
                </button>

                {/* Sticky rail toggle for wide preview containers */}
                <button
                  type="button"
                  onClick={() => setRailTocOpen((prev) => !prev)}
                  aria-expanded={railTocOpen}
                  className="hidden @[920px]:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ListTree className="h-3.5 w-3.5" />
                  <span>{railTocOpen ? 'Hide outline' : `Outline (${headings.length})`}</span>
                </button>
              </>
            )}
          </div>

          {/* Collapsible inline Table of Contents for Split / Mobile widths */}
          {headings.length > 0 && inlineTocOpen && (
            <div className="@[920px]:hidden">
              <TableOfContents
                headings={headings}
                activeHeadingId={activeHeadingId}
                onSelectHeading={handleSelectHeading}
                variant="inline"
              />
            </div>
          )}

          {debouncedContent.trim().length === 0 ? (
            <p className="text-sm text-slate-400 dark:text-slate-500 italic">
              Start writing Markdown in the editor pane to see the live preview here.
            </p>
          ) : (
            <div
              ref={proseContainerRef}
              onClick={handlePreviewClick}
              className="markdown-prose"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          )}

          {/* Backlinks Section */}
          {backlinks.length > 0 && (
            <section
              aria-label="Linked from other notes"
              className="mt-10 pt-5 border-t border-slate-200 dark:border-slate-800"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
                <Link2 className="h-3.5 w-3.5" />
                <span>Linked from</span>
                <span className="tabular-nums text-slate-400 dark:text-slate-500">
                  ({backlinks.length})
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {backlinks.map((sourceNote) => (
                  <button
                    key={sourceNote.id}
                    type="button"
                    onClick={() => onSelectNote(sourceNote.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#161B22] text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-blue-500/40 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    <FileText className="h-3 w-3 text-slate-400 shrink-0" />
                    <span className="truncate max-w-[240px]">
                      {sourceNote.title || 'Untitled Note'}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Table of Contents Side Rail on wide Preview containers */}
        {headings.length > 0 && railTocOpen && (
          <div className="hidden @[920px]:block sticky top-8 pt-1">
            <TableOfContents
              headings={headings}
              activeHeadingId={activeHeadingId}
              onSelectHeading={handleSelectHeading}
              variant="sidebar"
            />
          </div>
        )}
      </div>
    </div>
  );
}
