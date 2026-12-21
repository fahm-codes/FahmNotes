import assert from 'node:assert/strict';
import {
  buildGraphData,
  computeBacklinks,
  extractWikilinks,
  isNewerVersion,
  parseNoteMarkdown,
  searchNotes,
  serializeNoteMarkdown,
  toggleTodoAtLine,
} from '../src/core/markdown.ts';
import type { Note } from '../src/core/types.ts';

const sample: Note = {
  id: 'alpha-1',
  title: 'Alpha Note',
  notebook: 'Work',
  tags: ['core', 'demo'],
  body: '# Hello\n- [ ] Task one\nSee [[Beta Note]] and [[Gamma Note|Gamma]].',
  created: '2026-12-21T10:00:00.000Z',
  updated: '2026-12-21T10:05:00.000Z',
  pinned: true,
  status: 'In Progress',
  dueDate: '2026-12-30',
  attachments: [
    {
      id: 'att-1',
      name: 'voice.webm',
      kind: 'audio',
      mimeType: 'audio/webm',
      path: 'attachments/alpha-1/voice.webm',
      created: '2026-12-21T10:02:00.000Z',
    },
  ],
};

// 1. Round-trip YAML frontmatter + Markdown serialization
const md = serializeNoteMarkdown(sample);
assert.ok(md.startsWith('---\n'));
assert.ok(md.includes('title: "Alpha Note"'));
assert.ok(md.includes('notebook: "Work"'));
assert.ok(md.includes('tags: ["core", "demo"]'));

const parsed = parseNoteMarkdown(md);
assert.equal(parsed.id, sample.id);
assert.equal(parsed.title, sample.title);
assert.equal(parsed.notebook, sample.notebook);
assert.deepEqual(parsed.tags, sample.tags);
assert.equal(parsed.pinned, true);
assert.equal(parsed.status, 'In Progress');
assert.equal(parsed.dueDate, '2026-12-30');
assert.equal(parsed.attachments.length, 1);
assert.equal(parsed.attachments[0].path, 'attachments/alpha-1/voice.webm');
assert.equal(parsed.body, sample.body);

// 2. Wikilinks + Backlinks + Graph
assert.deepEqual(extractWikilinks(sample.body), ['Beta Note', 'Gamma Note']);

const beta: Note = {
  ...sample,
  id: 'beta-1',
  title: 'Beta Note',
  tags: ['linked'],
  body: 'Links back to [[alpha note]]',
  attachments: [],
};
const backlinks = computeBacklinks(beta, [sample, beta]);
assert.equal(backlinks.length, 1);
assert.equal(backlinks[0].id, 'alpha-1');

const graph = buildGraphData([sample, beta]);
assert.equal(graph.nodes.length, 2);
assert.equal(graph.edges.length, 2);

// 3. Full-text search across title, body, tags
assert.equal(searchNotes([sample, beta], 'demo').length, 1);
assert.equal(searchNotes([sample, beta], 'gamma').length, 1);
assert.equal(searchNotes([sample, beta], 'alpha note').length, 2);
assert.equal(searchNotes([sample, beta], 'nonexistent-xyz').length, 0);

// 4. Todo checkbox toggle
const toggled = toggleTodoAtLine(sample.body, 1);
assert.ok(toggled.includes('- [x] Task one'));
const untoggled = toggleTodoAtLine(toggled, 1);
assert.ok(untoggled.includes('- [ ] Task one'));

// 5. Semver check for in-app updater
assert.equal(isNewerVersion('1.1.0', '1.0.0'), true);
assert.equal(isNewerVersion('v1.0.1', '1.0.0'), true);
assert.equal(isNewerVersion('1.0.0', '1.0.0'), false);
assert.equal(isNewerVersion('0.9.9', '1.0.0'), false);

console.log('ALL CORE TESTS PASSED');
