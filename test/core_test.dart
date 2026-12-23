import 'package:fahmnotes/core/models/note_model.dart';
import 'package:fahmnotes/core/services/markdown_parser.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('YAML frontmatter round-trip preserves metadata and body', () {
    final now = DateTime.utc(2026, 12, 23, 10, 0);
    final note = Note(
      id: 'alpha-1',
      title: 'Alpha Note',
      folder: 'Ideas',
      body: '# Heading\n- [ ] Task\nInline #hybrid and `ignore #code`\nSee [[Beta Note]]',
      tags: const ['core', 'demo'],
      createdAt: now,
      updatedAt: now,
    );

    final serialized = MarkdownParser.serialize(note);
    final parsed = MarkdownParser.parse(serialized);

    expect(parsed.id, note.id);
    expect(parsed.title, note.title);
    expect(parsed.folder, note.folder);
    expect(parsed.tags, note.tags);
    expect(parsed.body, note.body);
  });

  test('Wikilinks, backlinks index, graph builder, and inline tags work accurately', () {
    final now = DateTime.utc(2026, 12, 23);
    final a = Note(
      id: 'a',
      title: 'Alpha',
      folder: 'General',
      body: 'Links to [[Beta]] with #focus and ```\n#hidden\n```',
      tags: const [],
      createdAt: now,
      updatedAt: now,
    );
    final b = Note(
      id: 'b',
      title: 'Beta',
      folder: 'General',
      body: 'Back to [[alpha]]',
      tags: const ['linked'],
      createdAt: now,
      updatedAt: now,
    );

    expect(MarkdownParser.extractWikilinks(a.body), ['Beta']);
    expect(MarkdownParser.extractInlineTags(a.body), ['focus']);
    expect(MarkdownParser.effectiveTags(a), ['focus']);

    final index = MarkdownParser.buildBacklinksIndex([a, b]);
    expect(index['beta']?.length, 1);
    expect(index['alpha']?.length, 1);

    final graph = MarkdownParser.buildGraph([a, b]);
    expect(graph.nodes.length, 2);
    expect(graph.edges.length, 2);

    expect(MarkdownParser.search([a, b], '#focus').length, 1);
    expect(MarkdownParser.search([a, b], 'beta').length, 2);
  });

  test('Todo toggle and word/character count work properly', () {
    const body = '- [ ] Write spec\n- [x] Ship app';
    final toggled = MarkdownParser.toggleTodoAtLine(body, 0);
    expect(toggled.startsWith('- [x] Write spec'), isTrue);

    final counts = MarkdownParser.countText('Hello FahmNotes world');
    expect(counts.words, 3);
    expect(counts.chars, 21);
  });
}
