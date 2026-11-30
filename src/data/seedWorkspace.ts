import { Folder, NoteDoc, NoteTemplate } from '../types/workspace';

const now = Date.now();
const hour = 3600 * 1000;

export const SEED_FOLDERS: Folder[] = [
  {
    id: 'folder-getting-started',
    name: 'Getting Started',
    parentId: null,
    createdAt: now - 72 * hour,
  },
  {
    id: 'folder-architecture',
    name: 'Architecture',
    parentId: null,
    createdAt: now - 60 * hour,
  },
  {
    id: 'folder-data-model',
    name: 'Data Model',
    parentId: 'folder-architecture',
    createdAt: now - 48 * hour,
  },
  {
    id: 'folder-field-notes',
    name: 'Field Notes',
    parentId: null,
    createdAt: now - 36 * hour,
  },
];

export const SEED_NOTES: NoteDoc[] = [
  {
    id: 'note-welcome',
    title: 'Welcome to Vellum',
    folderId: 'folder-getting-started',
    tags: ['guide', 'markdown', 'workflow'],
    createdAt: now - 70 * hour,
    updatedAt: now - 1 * hour,
    content: `# Welcome to Vellum

Vellum is a calm, distraction-free Markdown workspace designed for technical documentation, architectural notes, and long-form drafts.

## Core Capabilities

- **Collapsible Folder Tree**: Organize notes across nested folders, rename inline, or collapse the entire sidebar with \`Cmd/Ctrl + \\\\\`.
- **Tag Filtering**: Assign tags directly below any document title and filter your workspace in one click.
- **Instant Full-Text Search**: Press \`Cmd/Ctrl + K\` to search across document titles, tags, and full body text with live excerpts.
- **Split-Pane Live Preview**: Drag the center divider to resize panes, toggle between Edit, Split, and Preview modes, or enter Focus Mode.
- **One-Click Export**: Export any note as a clean \`.md\` file or a standalone styled \`.html\` document.

> Good documentation reduces cognitive friction. Keep each note focused on a single decision, workflow, or mental model.

## Interactive Task Checklist

Click any checkbox in the live preview pane to toggle it directly in the Markdown source:

- [x] Create nested folders in the sidebar
- [x] Filter notes by tag or instant full-text query
- [ ] Write your first architecture decision record
- [ ] Export a standalone HTML brief for your team

## Markdown Formatting Reference

| Syntax | Output | Keyboard Shortcut |
| :--- | :--- | :--- |
| \`**bold**\` | **Bold emphasis** | \`Cmd/Ctrl + B\` |
| \`*italic*\` | *Italic emphasis* | \`Cmd/Ctrl + I\` |
| \`[label](url)\` | Hyperlink | \`Cmd/Ctrl + L\` |
| \`\`\`ts ... \`\`\` | Fenced code block | Toolbar |

\`\`\`typescript
export interface WorkspaceDocument {
  id: string;
  title: string;
  tags: string[];
  updatedAt: number;
}
\`\`\`
`,
  },
  {
    id: 'note-shortcuts',
    title: 'Keyboard Shortcuts',
    folderId: 'folder-getting-started',
    tags: ['guide', 'shortcuts'],
    createdAt: now - 65 * hour,
    updatedAt: now - 14 * hour,
    content: `# Keyboard Shortcuts

Navigate, edit, and export without leaving the keyboard.

## Global Navigation

- **Focus Search**: \`Cmd/Ctrl + K\`
- **Toggle Sidebar**: \`Cmd/Ctrl + \\\\\`
- **Toggle Focus Mode**: \`Cmd/Ctrl + Shift + F\`
- **Exit Focus Mode**: \`Esc\`

## Markdown Editor

- **Bold selection**: \`Cmd/Ctrl + B\`
- **Italic selection**: \`Cmd/Ctrl + I\`
- **Insert link**: \`Cmd/Ctrl + L\`
- **Indent line**: \`Tab\` (inserts two spaces)

## Quick Tips

You can drag the vertical divider between the editor and preview panes to customize your split ratio, or double-click the divider handle to snap back to 50/50.
`,
  },
  {
    id: 'note-system-overview',
    title: 'System Overview',
    folderId: 'folder-architecture',
    tags: ['architecture', 'backend', 'adr'],
    createdAt: now - 54 * hour,
    updatedAt: now - 4 * hour,
    content: `# System Overview

This document outlines the high-level request lifecycle and service boundaries for the core documentation sync engine.

## Design Goals

1. **Local-First Responsiveness**: Keystrokes and search queries execute against in-memory state with zero network round-trips.
2. **Deterministic Serialization**: Every document resolves to plain UTF-8 Markdown with explicit metadata fields.
3. **Zero Vendor Lock-In**: Standard \`.md\` and \`.html\` exports preserve structure, tables, and task lists cleanly.

## Request Flow

\`\`\`
Client Editor  ──▶  Local Indexer  ──▶  Persistence Layer
     │                                        │
     └──────────  Live Preview AST  ◀─────────┘
\`\`\`

## Service Responsibilities

| Component | Responsibility | Latency Target |
| :--- | :--- | :--- |
| Search Indexer | Substring & snippet matching across all notes | < 10 ms |
| Markdown Compiler | GFM parsing & DOM sanitization | < 15 ms |
| Export Pipeline | Standalone HTML5 & raw Markdown bundling | < 25 ms |

> Keep state transformations pure and reversible so undo/redo and offline persistence remain predictable.
`,
  },
  {
    id: 'note-api-conventions',
    title: 'API Conventions',
    folderId: 'folder-architecture',
    tags: ['api', 'architecture', 'standards'],
    createdAt: now - 50 * hour,
    updatedAt: now - 9 * hour,
    content: `# API Conventions

Standard conventions for internal HTTP endpoints, pagination, and error envelopes.

## Resource Naming

- Use plural nouns for collection routes: \`/v1/documents\`, \`/v1/folders\`.
- Avoid verbs in URLs; map actions to standard HTTP methods (\`GET\`, \`POST\`, \`PATCH\`, \`DELETE\`).
- Return \`204 No Content\` on idempotent deletions.

## Error Envelope

All non-2xx responses return a predictable JSON payload:

\`\`\`json
{
  "error": {
    "code": "DOCUMENT_NOT_FOUND",
    "message": "No document exists with id doc_94f1c.",
    "requestId": "req_01J9XK2M"
  }
}
\`\`\`

## Review Checklist

- [x] Enforce strict schema validation on request bodies
- [x] Include \`requestId\` in structured logs
- [ ] Add rate-limit headers to public endpoints
`,
  },
  {
    id: 'note-schema-storage',
    title: 'Schema & Storage',
    folderId: 'folder-data-model',
    tags: ['database', 'architecture', 'schema'],
    createdAt: now - 42 * hour,
    updatedAt: now - 6 * hour,
    content: `# Schema & Storage

Documents and folders are stored as flat relational records linked by \`parentId\` and \`folderId\`, making tree moves and renames O(1) operations.

## Entity Definitions

- **Folder**: \`id\`, \`name\`, \`parentId\`, \`createdAt\`
- **NoteDoc**: \`id\`, \`title\`, \`content\`, \`folderId\`, \`tags[]\`, \`createdAt\`, \`updatedAt\`

## Why Flat Adjacency Lists?

Using a flat list with \`parentId\` instead of deeply nested JSON objects prevents accidental data loss during drag-and-drop or folder re-parenting, and makes full-text search iteration linear and simple.
`,
  },
  {
    id: 'note-design-principles',
    title: 'Design Principles',
    folderId: 'folder-field-notes',
    tags: ['design', 'writing'],
    createdAt: now - 30 * hour,
    updatedAt: now - 18 * hour,
    content: `# Design Principles

A writing tool should disappear while you are thinking.

## Restraint Over Chrome

- Surface only the controls needed for the current task.
- Prefer whitespace and crisp 1px hairlines over heavy shadows or nested containers.
- Maintain generous line length (65–72 characters) in both editor and preview panes to reduce eye fatigue.

## Typography Hierarchy

Pair a clean geometric sans-serif for navigation and headings with a sharp, legible monospace face for Markdown syntax and code samples.
`,
  },
  {
    id: 'note-roadmap',
    title: 'Q4 Roadmap',
    folderId: 'folder-field-notes',
    tags: ['planning', 'roadmap'],
    createdAt: now - 20 * hour,
    updatedAt: now - 2 * hour,
    content: `# Q4 Roadmap

Active milestones for the documentation platform team.

## Priorities

- [x] Ship instant full-text search with context snippets
- [x] Support one-click standalone HTML & Markdown export
- [ ] Add keyboard-driven quick switcher modal
- [ ] Publish team style guide templates

## Open Questions

1. Should exported HTML embed a toggleable light/dark stylesheet or default to crisp print-ready light mode?
2. Which frontmatter fields should be preserved on round-trip Markdown import?
`,
  },
];

export const SEED_TEMPLATES: NoteTemplate[] = [
  {
    id: 'tpl-adr',
    name: 'Architecture Decision Record',
    tags: ['architecture', 'adr'],
    createdAt: now - 72 * hour,
    content: `# ADR: [Decision Title]

**Status**: Proposed  
**Date**: ${new Date().toISOString().slice(0, 10)}

## Context

Describe the technical problem, constraints, and forces driving this decision.

## Decision

State the chosen approach clearly and concisely.

## Consequences

- **Positive**: What improves as a result of this choice?
- **Trade-offs**: What complexity or limitations are introduced?

## Follow-Up Tasks

- [ ] Share proposal with engineering team
- [ ] Document migration steps if applicable
`,
  },
  {
    id: 'tpl-meeting',
    name: 'Meeting Notes',
    tags: ['meeting', 'notes'],
    createdAt: now - 60 * hour,
    content: `# Meeting Notes — [Topic]

**Date**: ${new Date().toISOString().slice(0, 10)}  
**Attendees**: Name 1, Name 2

## Agenda

1. Review open milestones
2. Discuss blockers and owners

## Key Takeaways

- Summarize decisions made during the discussion.

## Action Items

- [ ] [Owner] Follow up on open question
- [ ] [Owner] Share updated timeline
`,
  },
  {
    id: 'tpl-tech-spec',
    name: 'Technical Specification',
    tags: ['spec', 'engineering'],
    createdAt: now - 48 * hour,
    content: `# Technical Spec: [Feature Name]

## Overview

Summarize what this feature enables and why it matters.

## Requirements

- Functional requirement 1
- Non-functional requirement (latency, security, reliability)

## API & Data Model

\`\`\`typescript
export interface SpecExample {
  id: string;
  updatedAt: number;
}
\`\`\`

## Rollout Plan

- [ ] Implement core module and unit tests
- [ ] Verify edge cases in staging
- [ ] Publish documentation
`,
  },
];
