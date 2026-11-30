import { marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdownLanguage from 'highlight.js/lib/languages/markdown';
import php from 'highlight.js/lib/languages/php';
import powershell from 'highlight.js/lib/languages/powershell';
import python from 'highlight.js/lib/languages/python';
import ruby from 'highlight.js/lib/languages/ruby';
import rust from 'highlight.js/lib/languages/rust';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

hljs.registerLanguage('bash', bash);
hljs.registerLanguage('c', c);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('csharp', csharp);
hljs.registerLanguage('css', css);
hljs.registerLanguage('diff', diff);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('go', go);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('java', java);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('json', json);
hljs.registerLanguage('markdown', markdownLanguage);
hljs.registerLanguage('php', php);
hljs.registerLanguage('powershell', powershell);
hljs.registerLanguage('python', python);
hljs.registerLanguage('ruby', ruby);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('scss', scss);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('yaml', yaml);
import {
  DocumentStats,
  Folder,
  NoteDoc,
  NoteTemplate,
  SearchMatch,
  StoredImageRecord,
  TocHeading,
  WorkspaceBackup,
} from '../types/workspace';

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  sh: 'bash',
  zsh: 'bash',
  shell: 'bash',
  yml: 'yaml',
  md: 'markdown',
  html: 'xml',
  svg: 'xml',
};

function resolveHighlightLanguage(rawLanguage: string | null): string | null {
  if (!rawLanguage) return null;
  const normalized = rawLanguage.toLowerCase();
  if (normalized === 'text' || normalized === 'plaintext' || normalized === 'txt') {
    return null;
  }
  const mapped = LANGUAGE_ALIASES[normalized] ?? normalized;
  return hljs.getLanguage(mapped) ? mapped : null;
}

function highlightCodeElement(code: Element, rawLanguage: string | null): void {
  const resolved = resolveHighlightLanguage(rawLanguage);
  if (!resolved) return;

  const source = code.textContent || '';
  if (!source.trim()) return;

  try {
    const highlighted = hljs.highlight(source, {
      language: resolved,
      ignoreIllegals: true,
    }).value;
    const safeHighlighted = DOMPurify.sanitize(highlighted, {
      ALLOWED_TAGS: ['span'],
      ALLOWED_ATTR: ['class'],
    });
    code.innerHTML = safeHighlighted;
    code.classList.add('hljs');
  } catch {
    // Fallback to plain text on unexpected parser input
  }
}

export interface RenderedMarkdownResult {
  html: string;
  headings: TocHeading[];
}

function slugifyHeading(text: string): string {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'section';
}

const WIKILINK_REGEX = /\[\[([^[\]|]+?)(?:\|([^[\]]+?))?\]\]/g;

function injectWikiLinksInDom(doc: Document, knownNoteTitles?: Set<string>): void {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const parent = current.parentElement;
    if (parent && !parent.closest('pre, code, a')) {
      if (current.nodeValue && current.nodeValue.includes('[[')) {
        textNodes.push(current as Text);
      }
    }
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue || '';
    WIKILINK_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const fragment = doc.createDocumentFragment();
    let replaced = false;

    while ((match = WIKILINK_REGEX.exec(text)) !== null) {
      replaced = true;
      if (match.index > lastIndex) {
        fragment.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)));
      }

      const targetTitle = match[1].trim();
      const displayLabel = (match[2] ?? match[1]).trim();
      const isResolved = knownNoteTitles
        ? knownNoteTitles.has(targetTitle.toLowerCase())
        : true;

      const anchor = doc.createElement('a');
      anchor.setAttribute('href', '#vellum-wikilink');
      anchor.setAttribute('data-wikilink', targetTitle);
      if (!isResolved) {
        anchor.setAttribute('data-wikilink-missing', 'true');
        anchor.setAttribute('title', `Create & open "${targetTitle}"`);
      } else {
        anchor.setAttribute('title', `Open "${targetTitle}"`);
      }
      anchor.className = isResolved ? 'vellum-wikilink' : 'vellum-wikilink vellum-wikilink-missing';
      anchor.textContent = displayLabel;

      fragment.appendChild(anchor);
      lastIndex = match.index + match[0].length;
    }

    if (replaced) {
      if (lastIndex < text.length) {
        fragment.appendChild(doc.createTextNode(text.slice(lastIndex)));
      }
      textNode.parentNode?.replaceChild(fragment, textNode);
    }
  }
}

export function extractWikiLinks(markdown: string): string[] {
  const stripped = (markdown || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '');
  const results: string[] = [];
  const seen = new Set<string>();
  const regex = /\[\[([^[\]|]+?)(?:\|[^[\]]+?)?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stripped)) !== null) {
    const target = match[1].trim();
    const key = target.toLowerCase();
    if (target && !seen.has(key)) {
      seen.add(key);
      results.push(target);
    }
  }
  return results;
}

const SAFE_MARKDOWN_URI_REGEXP =
  /^(?:(?:https?|mailto|tel|vellum-img):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;

function highlightSearchQueryInDom(doc: Document, searchQuery?: string): void {
  if (!searchQuery || !searchQuery.trim()) return;
  const tokens = searchQuery
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length === 0) return;

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  // Use a separate non-global regex for detection: testing a global regex advances
  // lastIndex, which would skip matches in later text nodes.
  const detectionRegex = new RegExp(`(${tokens.join('|')})`, 'i');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const parent = current.parentElement;
    if (parent && !parent.closest('pre, code, script, style, a')) {
      if (current.nodeValue && detectionRegex.test(current.nodeValue)) {
        textNodes.push(current as Text);
      }
    }
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue || '';
    regex.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const fragment = doc.createDocumentFragment();
    let replaced = false;

    while ((match = regex.exec(text)) !== null) {
      replaced = true;
      if (match.index > lastIndex) {
        fragment.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)));
      }
      const mark = doc.createElement('mark');
      mark.className =
        'vellum-search-highlight bg-yellow-200 text-slate-900 dark:bg-yellow-500/40 dark:text-yellow-100 rounded-xs px-0.5 font-medium';
      mark.textContent = match[1];
      fragment.appendChild(mark);
      lastIndex = match.index + match[0].length;
    }

    if (replaced) {
      if (lastIndex < text.length) {
        fragment.appendChild(doc.createTextNode(text.slice(lastIndex)));
      }
      textNode.parentNode?.replaceChild(fragment, textNode);
    }
  }
}

/**
 * Compiles Markdown to sanitized HTML, extracts heading entries for the Table of Contents,
 * assigns deterministic unique IDs to headings, and marks task list checkboxes with sequential indices.
 */
export function renderMarkdownWithToc(
  markdown: string,
  knownNoteTitles?: Set<string>,
  searchQuery?: string
): RenderedMarkdownResult {
  const rawHtml = marked.parse(markdown || '', {
    gfm: true,
    breaks: false,
    async: false,
  }) as string;

  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['type', 'checked', 'disabled'],
    ALLOWED_URI_REGEXP: SAFE_MARKDOWN_URI_REGEXP,
  });

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return { html: cleanHtml, headings: [] };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');

  // Extract headings & assign unique IDs
  const headings: TocHeading[] = [];
  const usedIds = new Map<string, number>();
  const headingNodes = doc.querySelectorAll('h1, h2, h3, h4, h5, h6');

  headingNodes.forEach((node) => {
    const text = (node.textContent || '').trim();
    if (!text) return;
    const level = Number(node.tagName.slice(1));
    const baseSlug = slugifyHeading(text);
    const seenCount = usedIds.get(baseSlug) ?? 0;
    usedIds.set(baseSlug, seenCount + 1);
    const id = seenCount === 0 ? baseSlug : `${baseSlug}-${seenCount + 1}`;

    node.setAttribute('id', id);
    node.classList.add('scroll-mt-6');
    headings.push({ id, text, level });
  });

  // Enable and index task list checkboxes for live toggling
  const checkboxes = doc.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach((cb, index) => {
    cb.removeAttribute('disabled');
    cb.setAttribute('data-task-index', String(index));
    cb.setAttribute('aria-label', `Toggle task ${index + 1}`);
  });

  // Wrap pre > code blocks with a clean language header + copy button and apply syntax highlighting
  const preBlocks = doc.querySelectorAll('pre');
  preBlocks.forEach((pre) => {
    const code = pre.querySelector('code');
    if (!code) return;

    const className = code.getAttribute('class') || '';
    const langMatch = className.match(/language-([a-zA-Z0-9_-]+)/);
    const rawLang = langMatch ? langMatch[1] : null;
    const languageLabel = rawLang || 'text';

    highlightCodeElement(code, rawLang);

    const wrapper = doc.createElement('div');
    wrapper.className = 'code-block-wrapper';

    const header = doc.createElement('div');
    header.className = 'code-block-header';

    const langSpan = doc.createElement('span');
    langSpan.textContent = languageLabel;

    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className =
      'code-copy-btn text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors cursor-pointer';
    copyBtn.setAttribute('data-copy-code', 'true');
    copyBtn.textContent = 'Copy';

    header.appendChild(langSpan);
    header.appendChild(copyBtn);

    pre.parentNode?.insertBefore(wrapper, pre);
    wrapper.appendChild(header);
    wrapper.appendChild(pre);
  });

  // Transform local vellum-img:// images to data-vellum-img-id placeholders for async hydration
  const images = doc.querySelectorAll('img');
  images.forEach((img) => {
    const src = (img.getAttribute('src') || '').trim();
    if (src.startsWith('vellum-img://')) {
      const imgId = src.slice('vellum-img://'.length).trim();
      if (/^[a-zA-Z0-9_-]+$/.test(imgId)) {
        img.setAttribute('data-vellum-img-id', imgId);
      }
      img.removeAttribute('src');
    }
  });

  // Transform [[Wiki Links]] outside pre/code/a elements
  injectWikiLinksInDom(doc, knownNoteTitles);

  // Highlight active search query terms if present
  highlightSearchQueryInDom(doc, searchQuery);

  // Make external links open safely and neutralize non-image vellum-img links
  const links = doc.querySelectorAll('a');
  links.forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (href.startsWith('vellum-img://')) {
      link.removeAttribute('href');
    } else if (href.startsWith('http://') || href.startsWith('https://')) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    }
  });

  return {
    html: doc.body.innerHTML,
    headings,
  };
}

export function renderMarkdownToHtml(markdown: string): string {
  return renderMarkdownWithToc(markdown).html;
}

/**
 * Toggles the N-th Markdown task checkbox (- [ ] / - [x]) in source text.
 */
export function toggleMarkdownTaskAtIndex(markdown: string, targetIndex: number): string {
  if (!markdown || targetIndex < 0) return markdown;

  // Count only task items that the renderer actually turns into checkboxes.
  // Fenced code blocks are skipped so their "- [ ]" examples never shift indices.
  const lines = markdown.split('\n');
  const fenceRegex = /^[ \t]{0,3}(`{3,}|~{3,})/;
  let inFence = false;
  let fenceChar = '';
  let currentIndex = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    const fenceMatch = line.match(fenceRegex);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
      } else if (marker[0] === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const taskMatch = line.match(/^([ \t]*(?:[-*+]|\d+\.)[ \t]+\[)([ xX])(\])/);
    if (!taskMatch) continue;

    if (currentIndex === targetIndex) {
      const nextState = taskMatch[2].toLowerCase() === 'x' ? ' ' : 'x';
      lines[i] = `${taskMatch[1]}${nextState}${taskMatch[3]}${line.slice(taskMatch[0].length)}`;
      return lines.join('\n');
    }
    currentIndex += 1;
  }

  return markdown;
}

const CJK_CHAR_REGEX =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
const NON_CJK_WORD_REGEX = /[\p{L}\p{N}]+(?:['’._/-][\p{L}\p{N}]+)*/gu;

/**
 * Computes live document metrics using pure string operations, supporting both Latin and CJK text.
 */
export function computeDocumentStats(content: string): DocumentStats {
  const trimmed = content.trim();
  let words = 0;

  if (trimmed) {
    const cjkMatches = trimmed.match(CJK_CHAR_REGEX);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const withoutCjk = trimmed.replace(CJK_CHAR_REGEX, ' ');
    const nonCjkMatches = withoutCjk.match(NON_CJK_WORD_REGEX);
    const nonCjkCount = nonCjkMatches ? nonCjkMatches.length : 0;
    words = cjkCount + nonCjkCount;
  }

  const characters = content.length;
  const lines = content ? content.split(/\r?\n/).length : 1;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 220));

  return {
    words,
    characters,
    lines,
    readingMinutes,
  };
}

/**
 * Resolves full folder path string e.g. "Architecture / Data Model".
 */
export function getFolderPath(folderId: string | null, folders: Folder[]): string {
  if (!folderId) return 'Workspace';
  const map = new Map(folders.map((f) => [f.id, f]));
  const parts: string[] = [];
  let current = map.get(folderId);
  const visited = new Set<string>();

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    parts.unshift(current.name);
    current = current.parentId ? map.get(current.parentId) : undefined;
  }

  return parts.length > 0 ? parts.join(' / ') : 'Workspace';
}

/**
 * Performs instant full-text search across note titles, tags, and markdown body.
 */
interface SearchTextCacheEntry {
  titleLower: string;
  contentLower: string;
  tagsLower: string[];
}

const searchTextCache = new WeakMap<NoteDoc, SearchTextCacheEntry>();

function getSearchText(note: NoteDoc): SearchTextCacheEntry {
  const cached = searchTextCache.get(note);
  if (cached) return cached;

  const entry: SearchTextCacheEntry = {
    titleLower: note.title.toLowerCase(),
    contentLower: note.content.toLowerCase(),
    tagsLower: note.tags.map((tag) => tag.toLowerCase()),
  };
  searchTextCache.set(note, entry);
  return entry;
}

export function searchNotes(notes: NoteDoc[], folders: Folder[], query: string): SearchMatch[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const results: SearchMatch[] = [];

  for (const note of notes) {
    const { titleLower, contentLower, tagsLower } = getSearchText(note);

    const matchesAllTokens = tokens.every(
      (token) =>
        titleLower.includes(token) ||
        contentLower.includes(token) ||
        tagsLower.some((tag) => tag.includes(token))
    );

    if (!matchesAllTokens) continue;

    const titleMatch = tokens.some((token) => titleLower.includes(token));
    const tagMatches = note.tags.filter((tag) =>
      tokens.some((token) => tag.toLowerCase().includes(token))
    );

    // Count occurrences across title + content
    let matchCount = 0;
    for (const token of tokens) {
      let idx = contentLower.indexOf(token);
      while (idx !== -1) {
        matchCount += 1;
        idx = contentLower.indexOf(token, idx + token.length);
      }
      if (titleLower.includes(token)) matchCount += 2;
    }

    // Extract clean contextual snippet around the first token match in content
    let snippet = '';
    const firstToken = tokens.find((t) => contentLower.includes(t));
    if (firstToken) {
      const matchIndex = contentLower.indexOf(firstToken);
      const start = Math.max(0, matchIndex - 42);
      const end = Math.min(note.content.length, matchIndex + firstToken.length + 78);
      const rawSlice = note.content
        .slice(start, end)
        .replace(/[#>*`\[\]]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      snippet = `${start > 0 ? '…' : ''}${rawSlice}${end < note.content.length ? '…' : ''}`;
    } else {
      snippet = note.content
        .slice(0, 110)
        .replace(/[#>*`\[\]]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    results.push({
      note,
      folderPath: getFolderPath(note.folderId, folders),
      titleMatch,
      tagMatches,
      snippet,
      matchCount,
    });
  }

  return results.sort((a, b) => {
    if (a.titleMatch !== b.titleMatch) return a.titleMatch ? -1 : 1;
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return b.note.updatedAt - a.note.updatedAt;
  });
}

export function slugifyFilename(title: string): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled-note';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Builds a clean, self-contained HTML5 document for one-click HTML export.
 */
export function buildStandaloneHtmlDocument(
  note: NoteDoc,
  folderPath: string,
  imageMap: Record<string, StoredImageRecord> = {}
): string {
  const rawHtml = marked.parse(note.content || '', {
    gfm: true,
    breaks: false,
    async: false,
  }) as string;

  let cleanBody = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ALLOWED_URI_REGEXP: SAFE_MARKDOWN_URI_REGEXP,
  });

  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(cleanBody, 'text/html');
    doc.querySelectorAll('pre code').forEach((code) => {
      const className = code.getAttribute('class') || '';
      const langMatch = className.match(/language-([a-zA-Z0-9_-]+)/);
      highlightCodeElement(code, langMatch ? langMatch[1] : null);
    });
    doc.querySelectorAll('img').forEach((img) => {
      const src = (img.getAttribute('src') || '').trim();
      if (src.startsWith('vellum-img://')) {
        const imgId = src.slice('vellum-img://'.length).trim();
        const record = imageMap[imgId];
        if (record?.dataUrl) {
          img.setAttribute('src', record.dataUrl);
        } else {
          img.removeAttribute('src');
        }
      }
    });
    cleanBody = doc.body.innerHTML;
  }

  const formattedDate = new Date(note.updatedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const metaParts = [folderPath, `Updated ${formattedDate}`];
  if (note.tags.length > 0) {
    metaParts.push(note.tags.map((t) => `#${t}`).join(' · '));
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(note.title || 'Untitled Note')}</title>
  <style>
    :root {
      color-scheme: light;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 3rem 1.5rem 5rem;
      background-color: #fafafa;
      color: #1e293b;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 16px;
      line-height: 1.72;
      -webkit-font-smoothing: antialiased;
    }
    main {
      max-width: 740px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 2.75rem 3rem;
    }
    .doc-meta {
      font-size: 0.8125rem;
      color: #64748b;
      margin-bottom: 1.75rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid #e2e8f0;
    }
    h1, h2, h3, h4 {
      color: #0f172a;
      font-weight: 700;
      line-height: 1.28;
      letter-spacing: -0.02em;
    }
    h1 { font-size: 2rem; margin: 0 0 1rem; }
    h2 { font-size: 1.4rem; margin: 2rem 0 0.75rem; padding-bottom: 0.4rem; border-bottom: 1px solid #e2e8f0; }
    h3 { font-size: 1.15rem; margin: 1.5rem 0 0.5rem; }
    p { margin: 0.9rem 0; }
    a { color: #2563eb; text-decoration: underline; text-underline-offset: 3px; }
    ul, ol { margin: 0.8rem 0; padding-left: 1.5rem; }
    li { margin: 0.35rem 0; }
    blockquote {
      margin: 1.25rem 0;
      padding: 0.9rem 1.15rem;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      color: #475569;
    }
    blockquote > p:first-child { margin-top: 0; }
    blockquote > p:last-child { margin-bottom: 0; }
    code {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.86em;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      padding: 0.15rem 0.35rem;
      border-radius: 4px;
    }
    pre {
      margin: 1.25rem 0;
      padding: 1rem 1.15rem;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow-x: auto;
    }
    pre code {
      background: transparent;
      border: none;
      padding: 0;
      font-size: 0.85rem;
      line-height: 1.6;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.25rem 0;
      font-size: 0.92rem;
    }
    th, td {
      padding: 0.6rem 0.85rem;
      border: 1px solid #e2e8f0;
      text-align: left;
    }
    th {
      background: #f8fafc;
      font-weight: 600;
      color: #0f172a;
    }
    hr {
      margin: 2rem 0;
      border: 0;
      border-top: 1px solid #e2e8f0;
    }
    img {
      max-width: 100%;
      border-radius: 8px;
    }
    .hljs-comment, .hljs-quote { color: #64748b; font-style: italic; }
    .hljs-keyword, .hljs-selector-tag, .hljs-subst { color: #cf222e; }
    .hljs-number, .hljs-literal, .hljs-variable, .hljs-template-variable { color: #0550ae; }
    .hljs-string, .hljs-doctag { color: #0a3069; }
    .hljs-title, .hljs-section, .hljs-selector-id { color: #8250df; font-weight: 500; }
    .hljs-type, .hljs-built_in { color: #953800; }
    .hljs-attribute, .hljs-name, .hljs-tag { color: #116329; }
    .hljs-addition { color: #116329; background-color: #dafbe1; }
    .hljs-deletion { color: #82071e; background-color: #ffebe9; }
    @media print {
      body { background: #ffffff; padding: 0; }
      main { border: none; padding: 0; }
    }
  </style>
</head>
<body>
  <main>
    <div class="doc-meta">${escapeHtml(metaParts.join(' · '))}</div>
    ${cleanBody}
  </main>
</body>
</html>`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function normalizeImportedTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '');
}

/**
 * Parses a local .md/.txt file with optional YAML frontmatter into title, tags, and body content.
 */
export function parseImportedMarkdownFile(
  filename: string,
  rawText: string
): { title: string; content: string; tags: string[] } {
  const normalizedText = rawText.replace(/\r\n/g, '\n');
  let body = normalizedText;
  let fmTitle = '';
  const tags: string[] = [];

  const fmMatch = normalizedText.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (fmMatch) {
    const fmBlock = fmMatch[1];
    body = fmMatch[2].replace(/^\n+/, '');

    const titleLine = fmBlock.match(/^title:\s*(.+)$/m);
    if (titleLine) {
      fmTitle = titleLine[1].trim().replace(/^['"]|['"]$/g, '');
    }

    const inlineTagsMatch = fmBlock.match(/^tags:\s*\[([^\]]*)\]/m);
    if (inlineTagsMatch) {
      for (const item of inlineTagsMatch[1].split(',')) {
        const clean = normalizeImportedTag(item);
        if (clean && !tags.includes(clean)) tags.push(clean);
      }
    } else {
      const multiTagsMatch = fmBlock.match(/^tags:\s*\n((?:\s*-\s*.+\n?)+)/m);
      if (multiTagsMatch) {
        for (const line of multiTagsMatch[1].split('\n')) {
          const itemMatch = line.match(/^\s*-\s*(.+)$/);
          if (itemMatch) {
            const clean = normalizeImportedTag(itemMatch[1]);
            if (clean && !tags.includes(clean)) tags.push(clean);
          }
        }
      } else {
        const singleTagsLine = fmBlock.match(/^tags:\s*([^\n]+)$/m);
        if (singleTagsLine) {
          for (const item of singleTagsLine[1].split(/[\s,]+/)) {
            const clean = normalizeImportedTag(item);
            if (clean && !tags.includes(clean)) tags.push(clean);
          }
        }
      }
    }
  }

  let title = fmTitle;
  if (!title) {
    const headingMatch = body.match(/^#\s+(.+)$/m);
    if (headingMatch) {
      title = headingMatch[1].trim();
    }
  }
  if (!title) {
    title = filename.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Imported Note';
  }

  return {
    title,
    content: body,
    tags,
  };
}

/**
 * Validates and normalizes a workspace JSON backup file.
 */
export function parseWorkspaceBackup(rawJson: string): WorkspaceBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup format.');
  }

  const candidate = parsed as Record<string, unknown>;
  if (!Array.isArray(candidate.folders) || !Array.isArray(candidate.notes)) {
    throw new Error('Backup file is missing required folders or notes arrays.');
  }

  const now = Date.now();

  const folders: Folder[] = candidate.folders
    .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
    .map((f, index) => ({
      id: typeof f.id === 'string' && f.id ? f.id : `folder-restored-${index}`,
      name: typeof f.name === 'string' && f.name.trim() ? f.name.trim() : 'Untitled Folder',
      parentId: typeof f.parentId === 'string' && f.parentId ? f.parentId : null,
      createdAt: typeof f.createdAt === 'number' ? f.createdAt : now,
    }));

  const validFolderIds = new Set(folders.map((f) => f.id));

  const notes: NoteDoc[] = candidate.notes
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .map((n, index) => ({
      id: typeof n.id === 'string' && n.id ? n.id : `note-restored-${index}`,
      title: typeof n.title === 'string' ? n.title : 'Untitled Note',
      content: typeof n.content === 'string' ? n.content : '',
      folderId:
        typeof n.folderId === 'string' && validFolderIds.has(n.folderId) ? n.folderId : null,
      tags: Array.isArray(n.tags)
        ? n.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : [],
      pinned: Boolean(n.pinned),
      targetWordCount:
        typeof n.targetWordCount === 'number' && n.targetWordCount > 0
          ? n.targetWordCount
          : null,
      createdAt: typeof n.createdAt === 'number' ? n.createdAt : now,
      updatedAt: typeof n.updatedAt === 'number' ? n.updatedAt : now,
    }));

  const templates: NoteTemplate[] = Array.isArray(candidate.templates)
    ? candidate.templates
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .map((t, index) => ({
          id: typeof t.id === 'string' && t.id ? t.id : `tpl-restored-${index}`,
          name: typeof t.name === 'string' && t.name.trim() ? t.name.trim() : 'Untitled Template',
          content: typeof t.content === 'string' ? t.content : '',
          tags: Array.isArray(t.tags)
            ? t.tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0)
            : [],
          createdAt: typeof t.createdAt === 'number' ? t.createdAt : now,
        }))
    : [];

  const images: StoredImageRecord[] = Array.isArray(candidate.images)
    ? candidate.images
        .filter((img): img is Record<string, unknown> => Boolean(img && typeof img === 'object'))
        .filter(
          (img) =>
            typeof img.id === 'string' &&
            /^[a-zA-Z0-9_-]+$/.test(img.id) &&
            typeof img.dataUrl === 'string' &&
            /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,/i.test(img.dataUrl)
        )
        .map((img) => ({
          id: img.id as string,
          name: typeof img.name === 'string' && img.name.trim() ? img.name.trim() : 'image',
          mimeType: typeof img.mimeType === 'string' ? img.mimeType : 'image/png',
          dataUrl: img.dataUrl as string,
          createdAt: typeof img.createdAt === 'number' ? img.createdAt : now,
        }))
    : [];

  return {
    version: 1,
    exportedAt: typeof candidate.exportedAt === 'number' ? candidate.exportedAt : now,
    folders,
    notes,
    templates,
    ...(images.length > 0 ? { images } : {}),
  };
}
