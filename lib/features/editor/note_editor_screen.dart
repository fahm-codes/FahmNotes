import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:provider/provider.dart';

import '../../core/models/note_model.dart';
import '../../core/services/markdown_parser.dart';
import '../../core/state/vault_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/glass_card.dart';

class NoteEditorScreen extends StatefulWidget {
  final String noteId;

  const NoteEditorScreen({super.key, required this.noteId});

  @override
  State<NoteEditorScreen> createState() => _NoteEditorScreenState();
}

class _NoteEditorScreenState extends State<NoteEditorScreen> {
  late TextEditingController _titleCtrl;
  late TextEditingController _folderCtrl;
  late TextEditingController _bodyCtrl;
  late VaultController _vault;
  bool _previewMode = false;
  bool _backlinksExpanded = true;

  // Floating trigger state
  String? _slashQuery;
  int _slashStart = 0;
  String? _wikiQuery;
  int _wikiStart = 0;

  @override
  void initState() {
    super.initState();
    _vault = context.read<VaultController>();
    final note = _vault.findById(widget.noteId);
    _titleCtrl = TextEditingController(text: note?.title ?? '');
    _folderCtrl = TextEditingController(text: note?.folder ?? 'General');
    _bodyCtrl = TextEditingController(text: note?.body ?? '');
  }

  @override
  void dispose() {
    _vault.flushPendingSaves();
    _titleCtrl.dispose();
    _folderCtrl.dispose();
    _bodyCtrl.dispose();
    super.dispose();
  }

  void _emitUpdate() {
    final vault = context.read<VaultController>();
    final current = vault.findById(widget.noteId);
    if (current == null) return;
    vault.updateNoteDebounced(
      current.copyWith(
        title: _titleCtrl.text,
        folder: _folderCtrl.text.trim().isEmpty ? 'General' : _folderCtrl.text.trim(),
        body: _bodyCtrl.text,
      ),
    );
  }

  void _detectTriggers() {
    final text = _bodyCtrl.text;
    final caret = _bodyCtrl.selection.baseOffset;
    if (caret < 0 || caret > text.length) {
      setState(() {
        _slashQuery = null;
        _wikiQuery = null;
      });
      return;
    }

    final before = text.substring(0, caret);

    // Check [[wikilink trigger first
    final wikiMatch = RegExp(r'\[\[([^\]\n]*)$').firstMatch(before);
    if (wikiMatch != null) {
      setState(() {
        _wikiQuery = wikiMatch.group(1) ?? '';
        _wikiStart = caret - (wikiMatch.group(0)?.length ?? 0);
        _slashQuery = null;
      });
      return;
    }

    // Check /slash trigger
    final slashMatch = RegExp(r'(?:^|\s)(\/[a-zA-Z0-9]*)$').firstMatch(before);
    if (slashMatch != null) {
      final token = slashMatch.group(1) ?? '/';
      setState(() {
        _slashQuery = token;
        _slashStart = caret - token.length;
        _wikiQuery = null;
      });
      return;
    }

    setState(() {
      _slashQuery = null;
      _wikiQuery = null;
    });
  }

  void _insertSlashCommand(SlashCommand cmd) {
    final text = _bodyCtrl.text;
    final caret = _bodyCtrl.selection.baseOffset.clamp(0, text.length);
    final nextText = text.replaceRange(_slashStart, caret, cmd.snippet);
    final nextPos = _slashStart + (cmd.cursorOffset ?? cmd.snippet.length);
    _bodyCtrl.value = TextEditingValue(
      text: nextText,
      selection: TextSelection.collapsed(offset: nextPos),
    );
    setState(() => _slashQuery = null);
    _emitUpdate();
  }

  void _insertWikilink(String targetTitle) {
    final text = _bodyCtrl.text;
    final caret = _bodyCtrl.selection.baseOffset.clamp(0, text.length);
    final inserted = '[[$targetTitle]]';
    final nextText = text.replaceRange(_wikiStart, caret, inserted);
    final nextPos = _wikiStart + inserted.length;
    _bodyCtrl.value = TextEditingValue(
      text: nextText,
      selection: TextSelection.collapsed(offset: nextPos),
    );
    setState(() => _wikiQuery = null);
    _emitUpdate();
  }

  Future<void> _openLinkedNoteByTitle(String rawTitle) async {
    final title = rawTitle.trim();
    if (title.isEmpty) return;
    final vault = context.read<VaultController>();
    final existing = vault.findByTitle(title);
    if (existing != null) {
      await vault.flushPendingSaves();
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => NoteEditorScreen(noteId: existing.id)),
      );
      return;
    }

    final shouldCreate = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceDark,
        title: const Text('Create linked note?'),
        content: Text('"$title" does not exist in your vault yet. Create it now?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Create')),
        ],
      ),
    );

    if (shouldCreate == true) {
      final created = await vault.createNote(title: title, body: '# $title\n\n');
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => NoteEditorScreen(noteId: created.id)),
      );
    }
  }

  Future<void> _showMoreSheet(Note note) async {
    final vault = context.read<VaultController>();
    final counts = MarkdownParser.countText(_bodyCtrl.text);

    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppTheme.surfaceDark,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                '${counts.words} words · ${counts.chars} characters',
                style: const TextStyle(color: AppTheme.textSecondary, fontSize: 12.5),
              ),
              const SizedBox(height: 12),
              ListTile(
                leading: const Icon(Icons.file_download_outlined),
                title: const Text('Export as Markdown (.md)'),
                onTap: () {
                  Navigator.pop(ctx);
                  vault.exportMarkdown(note);
                },
              ),
              ListTile(
                leading: const Icon(Icons.share_outlined),
                title: const Text('Share Plain Text'),
                onTap: () {
                  Navigator.pop(ctx);
                  vault.shareText(note);
                },
              ),
              ListTile(
                leading: const Icon(Icons.delete_outline_rounded, color: AppTheme.danger),
                title: const Text('Delete Note', style: TextStyle(color: AppTheme.danger)),
                onTap: () async {
                  Navigator.pop(ctx);
                  await vault.deleteNote(note.id);
                  if (mounted) Navigator.of(context).pop();
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final vault = context.watch<VaultController>();
    final note = vault.findById(widget.noteId);
    final accent = Theme.of(context).colorScheme.primary;

    if (note == null) {
      return Scaffold(
        appBar: AppBar(),
        body: const Center(child: Text('Note not found')),
      );
    }

    final backlinks = vault.backlinksFor(note);
    final inlineTags = MarkdownParser.extractInlineTags(_bodyCtrl.text);

    final matchingSlash = _slashQuery == null
        ? const <SlashCommand>[]
        : MarkdownParser.slashCommands
            .where(
              (c) =>
                  c.trigger.toLowerCase().contains(_slashQuery!.toLowerCase()) ||
                  c.label.toLowerCase().contains(_slashQuery!.toLowerCase()),
            )
            .toList();

    final matchingWiki = _wikiQuery == null
        ? const <Note>[]
        : vault.notes
            .where(
              (n) =>
                  n.id != note.id &&
                  n.title.toLowerCase().contains(_wikiQuery!.toLowerCase()),
            )
            .take(6)
            .toList();

    return PopScope(
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) vault.flushPendingSaves();
      },
      child: Scaffold(
        backgroundColor: AppTheme.bgDark,
        appBar: AppBar(
          leading: IconButton(
            icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 19),
            onPressed: () {
              vault.flushPendingSaves();
              Navigator.of(context).pop();
            },
          ),
          title: Text(
            vault.isSaving ? 'Saving...' : 'Saved locally',
            style: const TextStyle(fontSize: 12.5, color: AppTheme.textSecondary),
          ),
          actions: [
            IconButton(
              icon: Icon(_previewMode ? Icons.edit_rounded : Icons.visibility_rounded),
              tooltip: _previewMode ? 'Edit' : 'Preview',
              onPressed: () => setState(() => _previewMode = !_previewMode),
            ),
            IconButton(
              icon: const Icon(Icons.more_vert_rounded),
              onPressed: () => _showMoreSheet(note),
            ),
          ],
        ),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              // Metadata bar: Folder + auto-extracted #tags
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18),
                child: Row(
                  children: [
                    SizedBox(
                      width: 130,
                      child: TextField(
                        controller: _folderCtrl,
                        onChanged: (_) => _emitUpdate(),
                        style: const TextStyle(fontSize: 12.5, color: AppTheme.textSecondary),
                        decoration: const InputDecoration(
                          isDense: true,
                          hintText: 'Folder',
                          prefixIcon: Icon(Icons.folder_outlined, size: 16),
                          contentPadding: EdgeInsets.symmetric(vertical: 8, horizontal: 8),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          children: [
                            for (final t in inlineTags)
                              Padding(
                                padding: const EdgeInsets.only(right: 6),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: accent.withValues(alpha: 0.14),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Text(
                                    '#$t',
                                    style: TextStyle(fontSize: 11.5, color: accent),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // Title input
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 4),
                child: TextField(
                  controller: _titleCtrl,
                  onChanged: (_) => _emitUpdate(),
                  style: const TextStyle(
                    fontSize: 25,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -0.4,
                    color: AppTheme.textPrimary,
                  ),
                  decoration: const InputDecoration(
                    hintText: 'Untitled Note',
                    filled: false,
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    contentPadding: EdgeInsets.zero,
                  ),
                ),
              ),

              // Floating Slash Command Menu
              if (!_previewMode && matchingSlash.isNotEmpty)
                Container(
                  constraints: const BoxConstraints(maxHeight: 200),
                  margin: const EdgeInsets.fromLTRB(16, 4, 16, 4),
                  child: GlassCard(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    borderColor: accent.withValues(alpha: 0.45),
                    child: ListView.builder(
                      shrinkWrap: true,
                      itemCount: matchingSlash.length,
                      itemBuilder: (context, i) {
                        final cmd = matchingSlash[i];
                        return ListTile(
                          dense: true,
                          title: Text('${cmd.trigger} — ${cmd.label}'),
                          subtitle: Text(
                            cmd.description,
                            style: const TextStyle(fontSize: 11.5, color: AppTheme.textSecondary),
                          ),
                          onTap: () => _insertSlashCommand(cmd),
                        );
                      },
                    ),
                  ),
                ),

              // Floating [[wikilinks]] Autocomplete Menu
              if (!_previewMode && _wikiQuery != null)
                Container(
                  constraints: const BoxConstraints(maxHeight: 190),
                  margin: const EdgeInsets.fromLTRB(16, 4, 16, 4),
                  child: GlassCard(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    borderColor: accent.withValues(alpha: 0.45),
                    child: ListView(
                      shrinkWrap: true,
                      children: [
                        for (final target in matchingWiki)
                          ListTile(
                            dense: true,
                            leading: Icon(Icons.link_rounded, color: accent, size: 18),
                            title: Text(target.title.isEmpty ? 'Untitled' : target.title),
                            subtitle: Text(target.folder, style: const TextStyle(fontSize: 11)),
                            onTap: () => _insertWikilink(target.title),
                          ),
                        if (_wikiQuery!.trim().isNotEmpty)
                          ListTile(
                            dense: true,
                            leading: Icon(Icons.add_link_rounded, color: accent, size: 18),
                            title: Text('Create [[${_wikiQuery!.trim()}]]'),
                            onTap: () => _insertWikilink(_wikiQuery!.trim()),
                          ),
                      ],
                    ),
                  ),
                ),

              // Editor or Live Markdown Preview
              Expanded(
                child: _previewMode
                    ? SingleChildScrollView(
                        padding: const EdgeInsets.fromLTRB(18, 8, 18, 24),
                        child: MarkdownBody(
                          data: _bodyCtrl.text.replaceAllMapped(
                            RegExp(r'\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]'),
                            (m) {
                              final target = (m.group(1) ?? '').trim();
                              final label = (m.group(2) ?? target).trim();
                              return '[$label](wiki://${Uri.encodeComponent(target)})';
                            },
                          ),
                          selectable: true,
                          onTapLink: (text, href, title) {
                            if (href != null && href.startsWith('wiki://')) {
                              _openLinkedNoteByTitle(Uri.decodeComponent(href.substring(7)));
                            }
                          },
                          styleSheet: MarkdownStyleSheet(
                            p: const TextStyle(
                              fontSize: 15,
                              height: 1.6,
                              color: AppTheme.textPrimary,
                            ),
                            h1: const TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.textPrimary,
                            ),
                            h2: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.textPrimary,
                            ),
                            code: TextStyle(
                              backgroundColor: const Color(0xFF1A1B24),
                              color: accent,
                              fontFamily: 'monospace',
                            ),
                            blockquoteDecoration: BoxDecoration(
                              color: AppTheme.glassFill,
                              border: Border(left: BorderSide(color: accent, width: 3)),
                            ),
                          ),
                        ),
                      )
                    : Padding(
                        padding: const EdgeInsets.fromLTRB(18, 4, 18, 8),
                        child: TextField(
                          controller: _bodyCtrl,
                          maxLines: null,
                          expands: true,
                          textAlignVertical: TextAlignVertical.top,
                          onChanged: (_) {
                            _detectTriggers();
                            _emitUpdate();
                          },
                          onTap: _detectTriggers,
                          style: const TextStyle(
                            fontSize: 15,
                            height: 1.6,
                            color: AppTheme.textPrimary,
                          ),
                          decoration: const InputDecoration(
                            hintText: 'Write in Markdown...\nType / for blocks or [[ to link notes',
                            filled: false,
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            contentPadding: EdgeInsets.zero,
                          ),
                        ),
                      ),
              ),

              // Collapsible Backlinks / Linked Mentions Panel
              Container(
                margin: const EdgeInsets.fromLTRB(14, 0, 14, 10),
                child: GlassCard(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      InkWell(
                        onTap: () => setState(() => _backlinksExpanded = !_backlinksExpanded),
                        child: Row(
                          children: [
                            Icon(Icons.link_rounded, size: 16, color: accent),
                            const SizedBox(width: 6),
                            Text(
                              'Linked Mentions / Backlinks (${backlinks.length})',
                              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                            ),
                            const Spacer(),
                            Icon(
                              _backlinksExpanded
                                  ? Icons.expand_less_rounded
                                  : Icons.expand_more_rounded,
                              size: 18,
                              color: AppTheme.textSecondary,
                            ),
                          ],
                        ),
                      ),
                      if (_backlinksExpanded) ...[
                        const SizedBox(height: 8),
                        if (backlinks.isEmpty)
                          const Text(
                            'No other notes link to this note yet.',
                            style: TextStyle(fontSize: 12, color: AppTheme.textSecondary),
                          )
                        else
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            children: [
                              for (final bl in backlinks)
                                ActionChip(
                                  backgroundColor: accent.withValues(alpha: 0.14),
                                  side: BorderSide(color: accent.withValues(alpha: 0.35)),
                                  label: Text(
                                    bl.title.isEmpty ? 'Untitled' : bl.title,
                                    style: TextStyle(fontSize: 12, color: accent),
                                  ),
                                  onPressed: () {
                                    vault.flushPendingSaves();
                                    Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => NoteEditorScreen(noteId: bl.id),
                                      ),
                                    );
                                  },
                                ),
                            ],
                          ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
