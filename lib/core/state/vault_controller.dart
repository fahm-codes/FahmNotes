import 'dart:async';

import 'package:flutter/foundation.dart';

import '../models/note_model.dart';
import '../services/local_vault_service.dart';
import '../services/markdown_parser.dart';

class VaultController extends ChangeNotifier {
  final LocalVaultService _service;

  VaultController(this._service);

  List<Note> _notes = [];
  bool _loading = true;
  bool _saving = false;
  Map<String, List<Note>> _backlinksIndex = {};
  final Map<String, Note> _pendingSaves = {};
  Timer? _debounceTimer;

  static const Duration _autoSaveDelay = Duration(milliseconds: 600);

  List<Note> get notes => List.unmodifiable(_notes);
  bool get isLoading => _loading;
  bool get isSaving => _saving;

  Future<void> load() async {
    _loading = true;
    notifyListeners();
    _notes = await _service.loadAllNotes();
    _rebuildIndex();
    _loading = false;
    notifyListeners();
  }

  void _rebuildIndex() {
    _backlinksIndex = MarkdownParser.buildBacklinksIndex(_notes);
  }

  List<Note> backlinksFor(Note note) {
    final key = note.title.trim().toLowerCase();
    if (key.isEmpty) return const [];
    return _backlinksIndex[key] ?? const [];
  }

  Note? findById(String id) {
    for (final n in _notes) {
      if (n.id == id) return n;
    }
    return null;
  }

  Note? findByTitle(String title) {
    final key = title.trim().toLowerCase();
    if (key.isEmpty) return null;
    for (final n in _notes) {
      if (n.title.trim().toLowerCase() == key) return n;
    }
    return null;
  }

  List<String> get folders {
    final set = <String>{};
    for (final n in _notes) {
      set.add(n.folder.trim().isEmpty ? 'General' : n.folder.trim());
    }
    final list = set.toList()..sort();
    return list;
  }

  List<String> get allTags {
    final set = <String>{};
    for (final n in _notes) {
      set.addAll(MarkdownParser.effectiveTags(n));
    }
    final list = set.toList()..sort();
    return list;
  }

  List<Note> search(String query, {String? folder, String? tag}) {
    var list = _notes;
    if (folder != null && folder.isNotEmpty) {
      list = list.where((n) => n.folder == folder).toList();
    }
    if (tag != null && tag.isNotEmpty) {
      list = list.where((n) => MarkdownParser.effectiveTags(n).contains(tag)).toList();
    }
    return MarkdownParser.search(list, query);
  }

  Future<Note> createNote({
    String title = '',
    String folder = 'General',
    String body = '',
    List<String> tags = const [],
  }) async {
    await flushPendingSaves();
    final now = DateTime.now();
    final note = Note(
      id: MarkdownParser.generateId(title.isEmpty ? 'note' : title),
      title: title,
      folder: folder.trim().isEmpty ? 'General' : folder.trim(),
      body: body,
      tags: tags,
      createdAt: now,
      updatedAt: now,
    );
    _notes = [note, ..._notes];
    _rebuildIndex();
    notifyListeners();
    await _service.saveNote(note);
    return note;
  }

  void updateNoteDebounced(Note updated) {
    final stamped = updated.copyWith(updatedAt: DateTime.now());
    final idx = _notes.indexWhere((n) => n.id == stamped.id);
    if (idx >= 0) {
      _notes[idx] = stamped;
    } else {
      _notes = [stamped, ..._notes];
    }
    _notes.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    _rebuildIndex();
    _pendingSaves[stamped.id] = stamped;
    _saving = true;
    notifyListeners();

    _debounceTimer?.cancel();
    _debounceTimer = Timer(_autoSaveDelay, () {
      flushPendingSaves();
    });
  }

  Future<void> flushPendingSaves() async {
    _debounceTimer?.cancel();
    _debounceTimer = null;
    if (_pendingSaves.isEmpty) return;

    final batch = List<Note>.from(_pendingSaves.values);
    _pendingSaves.clear();
    for (final note in batch) {
      await _service.saveNote(note);
    }
    _saving = false;
    notifyListeners();
  }

  Future<void> deleteNote(String id) async {
    _pendingSaves.remove(id);
    _notes = _notes.where((n) => n.id != id).toList();
    _rebuildIndex();
    notifyListeners();
    await _service.deleteNote(id);
  }

  Future<void> exportMarkdown(Note note) async {
    await flushPendingSaves();
    await _service.exportNoteAsMarkdown(note);
  }

  Future<void> shareText(Note note) async {
    await flushPendingSaves();
    await _service.sharePlainText(note);
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    super.dispose();
  }
}
