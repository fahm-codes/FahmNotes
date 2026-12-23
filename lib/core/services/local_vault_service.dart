import 'dart:io';

import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../models/note_model.dart';
import 'markdown_parser.dart';

/// Pure local-first Markdown vault storage inside private app documents directory.
/// Zero dummy or pre-populated data is ever created.
class LocalVaultService {
  static const String _vaultFolderName = 'FahmNotesVault';

  Future<Directory> _getVaultDir() async {
    final docs = await getApplicationDocumentsDirectory();
    final dir = Directory('${docs.path}/$_vaultFolderName');
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  Future<List<Note>> loadAllNotes() async {
    final dir = await _getVaultDir();
    final entities = await dir.list().toList();
    final notes = <Note>[];

    for (final entity in entities) {
      if (entity is! File || !entity.path.endsWith('.md')) continue;
      try {
        final content = await entity.readAsString();
        final fileName = entity.uri.pathSegments.last;
        final fallbackId = fileName.replaceAll(RegExp(r'\.md$'), '');
        notes.add(MarkdownParser.parse(content, fallbackId: fallbackId));
      } catch (_) {
        // Skip corrupted or unreadable file without crashing the vault.
      }
    }

    notes.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return notes;
  }

  Future<void> saveNote(Note note) async {
    final dir = await _getVaultDir();
    final file = File('${dir.path}/${note.id}.md');
    await file.writeAsString(MarkdownParser.serialize(note), flush: true);
  }

  Future<void> deleteNote(String noteId) async {
    final dir = await _getVaultDir();
    final file = File('${dir.path}/$noteId.md');
    if (await file.exists()) {
      await file.delete();
    }
  }

  Future<void> exportNoteAsMarkdown(Note note) async {
    final dir = await getTemporaryDirectory();
    final safeName = MarkdownParser.slugify(note.title);
    final exportFile = File('${dir.path}/$safeName.md');
    await exportFile.writeAsString(MarkdownParser.serialize(note), flush: true);
    await Share.shareXFiles(
      [XFile(exportFile.path, mimeType: 'text/markdown')],
      subject: note.title.isEmpty ? 'FahmNotes Export' : note.title,
    );
  }

  Future<void> sharePlainText(Note note) async {
    final title = note.title.trim().isEmpty ? 'Untitled Note' : note.title.trim();
    await Share.share('$title\n\n${note.body}', subject: title);
  }
}
