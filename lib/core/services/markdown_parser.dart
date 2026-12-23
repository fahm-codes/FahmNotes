import 'dart:convert';
import 'dart:math' as math;

import '../models/note_model.dart';

class MarkdownParser {
  static const List<SlashCommand> slashCommands = [
    SlashCommand(
      id: 'h1',
      trigger: '/h1',
      label: 'Heading 1',
      description: 'Large section heading',
      snippet: '# ',
    ),
    SlashCommand(
      id: 'h2',
      trigger: '/h2',
      label: 'Heading 2',
      description: 'Medium section heading',
      snippet: '## ',
    ),
    SlashCommand(
      id: 'h3',
      trigger: '/h3',
      label: 'Heading 3',
      description: 'Small section heading',
      snippet: '### ',
    ),
    SlashCommand(
      id: 'todo',
      trigger: '/todo',
      label: 'To-Do Checklist',
      description: 'Interactive task checkbox',
      snippet: '- [ ] ',
    ),
    SlashCommand(
      id: 'bullet',
      trigger: '/bullet',
      label: 'Bullet List',
      description: 'Unordered list item',
      snippet: '- ',
    ),
    SlashCommand(
      id: 'numbered',
      trigger: '/numbered',
      label: 'Numbered List',
      description: 'Ordered list item',
      snippet: '1. ',
    ),
    SlashCommand(
      id: 'code',
      trigger: '/code',
      label: 'Code Block',
      description: 'Syntax-styled fenced code block',
      snippet: '```\n\n```\n',
      cursorOffset: 4,
    ),
    SlashCommand(
      id: 'quote',
      trigger: '/quote',
      label: 'Quote',
      description: 'Block quote line',
      snippet: '> ',
    ),
    SlashCommand(
      id: 'callout',
      trigger: '/callout',
      label: 'Callout Box',
      description: 'Highlighted info callout',
      snippet: '> [!NOTE] ',
    ),
    SlashCommand(
      id: 'divider',
      trigger: '/divider',
      label: 'Divider',
      description: 'Horizontal rule',
      snippet: '\n---\n',
    ),
  ];

  static String slugify(String input) {
    final cleaned = input
        .toLowerCase()
        .trim()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');
    return cleaned.isEmpty ? 'note' : cleaned;
  }

  static String generateId(String title) {
    final slug = slugify(title);
    final shortSlug = slug.length > 24 ? slug.substring(0, 24) : slug;
    final ts = DateTime.now().microsecondsSinceEpoch.toRadixString(36);
    return '$shortSlug-$ts';
  }

  static String serialize(Note note) {
    final encodedTags = jsonEncode(note.tags);
    final header = [
      '---',
      'id: ${jsonEncode(note.id)}',
      'title: ${jsonEncode(note.title)}',
      'folder: ${jsonEncode(note.folder)}',
      'tags: $encodedTags',
      'createdAt: ${jsonEncode(note.createdAt.toIso8601String())}',
      'updatedAt: ${jsonEncode(note.updatedAt.toIso8601String())}',
      '---',
    ].join('\n');

    final trimmedBody = note.body.replaceFirst(RegExp(r'^\n+'), '');
    return '$header\n\n$trimmedBody';
  }

  static Note parse(String markdown, {String fallbackId = 'note'}) {
    final now = DateTime.now();
    final normalized = markdown.replaceAll('\r\n', '\n');

    var id = fallbackId;
    var title = 'Untitled';
    var folder = 'General';
    var tags = <String>[];
    var createdAt = now;
    var updatedAt = now;
    var body = normalized;

    final match = RegExp(r'^---\n([\s\S]*?)\n---\n?([\s\S]*)$').firstMatch(normalized);
    if (match != null) {
      final fmLines = (match.group(1) ?? '').split('\n');
      body = (match.group(2) ?? '').replaceFirst(RegExp(r'^\n+'), '');

      for (final line in fmLines) {
        final kv = RegExp(r'^(\w+):\s*(.*)$').firstMatch(line);
        if (kv == null) continue;
        final key = kv.group(1)!;
        final raw = (kv.group(2) ?? '').trim();

        switch (key) {
          case 'id':
            final v = _unquote(raw);
            if (v.isNotEmpty) id = v;
          case 'title':
            final v = _unquote(raw);
            if (v.isNotEmpty) title = v;
          case 'folder':
            final v = _unquote(raw);
            if (v.isNotEmpty) folder = v;
          case 'tags':
            tags = _parseTags(raw);
          case 'createdAt':
            createdAt = DateTime.tryParse(_unquote(raw)) ?? now;
          case 'updatedAt':
            updatedAt = DateTime.tryParse(_unquote(raw)) ?? now;
        }
      }
    }

    return Note(
      id: id,
      title: title,
      folder: folder,
      body: body,
      tags: tags,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  static String _unquote(String raw) {
    if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
      try {
        return jsonDecode(raw).toString();
      } catch (_) {
        return raw.substring(1, raw.length - 1);
      }
    }
    if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
      return raw.substring(1, raw.length - 1);
    }
    return raw;
  }

  static List<String> _parseTags(String raw) {
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List) {
        return decoded
            .map((e) => e.toString().trim().replaceFirst('#', '').toLowerCase())
            .where((e) => e.isNotEmpty)
            .toList();
      }
    } catch (_) {
      // Fallback for simple comma-separated arrays.
    }
    return [];
  }

  /// Extract unique `[[Note Title]]` targets from markdown body.
  static List<String> extractWikilinks(String body) {
    final regex = RegExp(r'\[\[([^\]|\n]+)(?:\|[^\]\n]+)?\]\]');
    final result = <String>{};
    for (final m in regex.allMatches(body)) {
      final target = (m.group(1) ?? '').trim();
      if (target.isNotEmpty) result.add(target);
    }
    return result.toList();
  }

  /// Extract inline `#tags`, skipping fenced code blocks, inline code, and markdown headings.
  static List<String> extractInlineTags(String body) {
    final noFenced = body.replaceAll(RegExp(r'```[\s\S]*?```'), '');
    final noInline = noFenced.replaceAll(RegExp(r'`[^`\n]+`'), '');
    final regex = RegExp(r'(?:^|[\s(])#([a-zA-Z][a-zA-Z0-9_-]*)');
    final found = <String>{};
    for (final m in regex.allMatches(noInline)) {
      final tag = (m.group(1) ?? '').toLowerCase();
      if (tag.isNotEmpty) found.add(tag);
    }
    return found.toList();
  }

  static List<String> effectiveTags(Note note) {
    final seen = <String>{};
    final out = <String>[];
    for (final tag in [...note.tags, ...extractInlineTags(note.body)]) {
      final clean = tag.trim().replaceFirst('#', '').toLowerCase();
      if (clean.isNotEmpty && seen.add(clean)) {
        out.add(clean);
      }
    }
    return out;
  }

  /// O(1) lookup index mapping lowercase note title -> notes linking to it.
  static Map<String, List<Note>> buildBacklinksIndex(List<Note> notes) {
    final index = <String, List<Note>>{};
    for (final note in notes) {
      final selfKey = note.title.trim().toLowerCase();
      for (final target in extractWikilinks(note.body)) {
        final key = target.toLowerCase();
        if (key == selfKey) continue;
        final bucket = index.putIfAbsent(key, () => []);
        if (!bucket.any((n) => n.id == note.id)) {
          bucket.add(note);
        }
      }
    }
    return index;
  }

  static List<Note> search(List<Note> notes, String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return notes;
    final terms = q.split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();
    return notes.where((n) {
      final tags = effectiveTags(n).map((t) => '#$t $t').join(' ');
      final haystack = '${n.title}\n${n.folder}\n$tags\n${n.body}'.toLowerCase();
      return terms.every(haystack.contains);
    }).toList();
  }

  static ({List<GraphNode> nodes, List<GraphEdge> edges}) buildGraph(List<Note> notes) {
    final byTitle = <String, Note>{};
    for (final n in notes) {
      final key = n.title.trim().toLowerCase();
      if (key.isNotEmpty) byTitle[key] = n;
    }

    final edgeKeys = <String>{};
    final edges = <GraphEdge>[];
    final degrees = <String, int>{};

    for (final n in notes) {
      degrees.putIfAbsent(n.id, () => 0);
      for (final targetTitle in extractWikilinks(n.body)) {
        final target = byTitle[targetTitle.toLowerCase()];
        if (target == null || target.id == n.id) continue;
        final key = '${n.id}->${target.id}';
        if (!edgeKeys.add(key)) continue;
        edges.add(GraphEdge(sourceId: n.id, targetId: target.id));
        degrees[n.id] = (degrees[n.id] ?? 0) + 1;
        degrees[target.id] = (degrees[target.id] ?? 0) + 1;
      }
    }

    final count = math.max(notes.length, 1);
    final nodes = <GraphNode>[];
    for (var i = 0; i < notes.length; i++) {
      final n = notes[i];
      final angle = (i / count) * math.pi * 2;
      final radius = math.min(180.0, 56.0 + count * 16.0);
      nodes.add(
        GraphNode(
          id: n.id,
          title: n.title.isEmpty ? 'Untitled' : n.title,
          degree: degrees[n.id] ?? 0,
          x: math.cos(angle) * radius,
          y: math.sin(angle) * radius,
        ),
      );
    }

    return (nodes: nodes, edges: edges);
  }

  static ({int words, int chars}) countText(String text) {
    final chars = text.length;
    final trimmed = text.trim();
    final words = trimmed.isEmpty ? 0 : trimmed.split(RegExp(r'\s+')).length;
    return (words: words, chars: chars);
  }

  static String toggleTodoAtLine(String body, int lineIndex) {
    final lines = body.split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return body;
    final line = lines[lineIndex];
    final unchecked = RegExp(r'^(\s*[-*]\s+)\[ \]');
    final checked = RegExp(r'^(\s*[-*]\s+)\[[xX]\]');
    if (unchecked.hasMatch(line)) {
      lines[lineIndex] = line.replaceFirstMapped(unchecked, (m) => '${m.group(1)}[x]');
    } else if (checked.hasMatch(line)) {
      lines[lineIndex] = line.replaceFirstMapped(checked, (m) => '${m.group(1)}[ ]');
    }
    return lines.join('\n');
  }
}
