import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../core/models/note_model.dart';
import '../../core/services/markdown_parser.dart';
import '../../core/state/vault_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/glass_card.dart';
import '../editor/note_editor_screen.dart';

class VaultScreen extends StatefulWidget {
  final bool searchFocusMode;

  const VaultScreen({
    super.key,
    this.searchFocusMode = false,
  });

  @override
  State<VaultScreen> createState() => _VaultScreenState();
}

class _VaultScreenState extends State<VaultScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  final FocusNode _searchFocus = FocusNode();
  bool _isGrid = false;
  bool _foldersExpanded = true;
  String? _selectedFolder;
  String? _selectedTag;

  @override
  void initState() {
    super.initState();
    if (widget.searchFocusMode) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _searchFocus.requestFocus();
      });
    }
  }

  @override
  void didUpdateWidget(covariant VaultScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.searchFocusMode && !oldWidget.searchFocusMode) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _searchFocus.requestFocus();
      });
    }
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _searchFocus.dispose();
    super.dispose();
  }

  Future<void> _openNewNote(BuildContext context) async {
    final vault = context.read<VaultController>();
    final note = await vault.createNote(
      folder: _selectedFolder ?? 'General',
    );
    if (!context.mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => NoteEditorScreen(noteId: note.id),
      ),
    );
  }

  Future<void> _openNote(BuildContext context, Note note) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => NoteEditorScreen(noteId: note.id),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final vault = context.watch<VaultController>();
    final accent = Theme.of(context).colorScheme.primary;
    final secondary = Theme.of(context).colorScheme.secondary;
    final allNotes = vault.notes;
    final filtered = vault.search(
      _searchCtrl.text,
      folder: _selectedFolder,
      tag: _selectedTag,
    );
    final folders = vault.folders;
    final tags = vault.allTags;

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        bottom: false,
        child: vault.isLoading
            ? Center(child: CircularProgressIndicator(color: accent))
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Header
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 14, 14, 8),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                widget.searchFocusMode ? 'Search' : 'FahmNotes',
                                style: Theme.of(context).textTheme.headlineMedium,
                              ),
                              if (allNotes.isNotEmpty)
                                Text(
                                  '${filtered.length} of ${allNotes.length} local notes',
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                            ],
                          ),
                        ),
                        if (allNotes.isNotEmpty)
                          IconButton(
                            onPressed: () => setState(() => _isGrid = !_isGrid),
                            icon: Icon(
                              _isGrid ? Icons.view_list_rounded : Icons.grid_view_rounded,
                              color: AppTheme.textPrimary,
                            ),
                            tooltip: _isGrid ? 'List view' : 'Grid view',
                          ),
                        IconButton(
                          onPressed: () => _openNewNote(context),
                          icon: Icon(Icons.add_circle_rounded, color: accent, size: 28),
                          tooltip: 'New Note',
                        ),
                      ],
                    ),
                  ),

                  // Instant Search Bar (shown when notes exist or in Search tab)
                  if (allNotes.isNotEmpty || widget.searchFocusMode)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 4, 20, 10),
                      child: TextField(
                        controller: _searchCtrl,
                        focusNode: _searchFocus,
                        onChanged: (_) => setState(() {}),
                        decoration: InputDecoration(
                          hintText: 'Search titles, content, or #tags...',
                          prefixIcon: const Icon(Icons.search_rounded, color: AppTheme.textSecondary),
                          suffixIcon: _searchCtrl.text.isNotEmpty
                              ? IconButton(
                                  icon: const Icon(Icons.close_rounded, size: 18),
                                  onPressed: () {
                                    _searchCtrl.clear();
                                    setState(() {});
                                  },
                                )
                              : null,
                          contentPadding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                      ),
                    ),

                  // Clean ZERO-DUMMY-DATA empty state on first launch
                  if (allNotes.isEmpty)
                    Expanded(
                      child: Center(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 28),
                          child: GlassCard(
                            padding: const EdgeInsets.all(28),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 64,
                                  height: 64,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: accent.withValues(alpha: 0.14),
                                    border: Border.all(color: accent.withValues(alpha: 0.4)),
                                  ),
                                  child: Icon(Icons.edit_note_rounded, size: 34, color: accent),
                                ),
                                const SizedBox(height: 18),
                                Text(
                                  'Your vault is empty',
                                  style: Theme.of(context).textTheme.titleLarge,
                                  textAlign: TextAlign.center,
                                ),
                                const SizedBox(height: 8),
                                const Text(
                                  'Everything you write stays privately on this device as clean Markdown (.md) files.',
                                  style: TextStyle(color: AppTheme.textSecondary, height: 1.45),
                                  textAlign: TextAlign.center,
                                ),
                                const SizedBox(height: 22),
                                FilledButton.icon(
                                  onPressed: () => _openNewNote(context),
                                  icon: const Icon(Icons.add_rounded),
                                  label: const Text('+ New Note'),
                                  style: FilledButton.styleFrom(
                                    backgroundColor: accent,
                                    foregroundColor: Colors.black,
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 24,
                                      vertical: 14,
                                    ),
                                    textStyle: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    )
                  else
                    Expanded(
                      child: ListView(
                        padding: const EdgeInsets.fromLTRB(20, 0, 20, 108),
                        children: [
                          // Collapsible Folders / Notebooks
                          if (folders.isNotEmpty) ...[
                            InkWell(
                              onTap: () => setState(() => _foldersExpanded = !_foldersExpanded),
                              borderRadius: BorderRadius.circular(10),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(vertical: 6),
                                child: Row(
                                  children: [
                                    Icon(
                                      _foldersExpanded
                                          ? Icons.expand_more_rounded
                                          : Icons.chevron_right_rounded,
                                      size: 18,
                                      color: AppTheme.textSecondary,
                                    ),
                                    const SizedBox(width: 4),
                                    const Text(
                                      'FOLDERS',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        letterSpacing: 1.1,
                                        color: AppTheme.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            if (_foldersExpanded)
                              SingleChildScrollView(
                                scrollDirection: Axis.horizontal,
                                padding: const EdgeInsets.only(bottom: 10),
                                child: Row(
                                  children: [
                                    _FilterChip(
                                      label: 'All',
                                      selected: _selectedFolder == null,
                                      accent: accent,
                                      onTap: () => setState(() => _selectedFolder = null),
                                    ),
                                    for (final f in folders)
                                      _FilterChip(
                                        label: f,
                                        selected: _selectedFolder == f,
                                        accent: accent,
                                        onTap: () => setState(
                                          () => _selectedFolder = _selectedFolder == f ? null : f,
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                          ],

                          // Inline #tag filter strip
                          if (tags.isNotEmpty)
                            SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Row(
                                children: [
                                  for (final t in tags)
                                    _FilterChip(
                                      label: '#$t',
                                      selected: _selectedTag == t,
                                      accent: secondary,
                                      onTap: () => setState(
                                        () => _selectedTag = _selectedTag == t ? null : t,
                                      ),
                                    ),
                                ],
                              ),
                            ),

                          if (filtered.isEmpty)
                            const Padding(
                              padding: EdgeInsets.symmetric(vertical: 48),
                              child: Center(
                                child: Text(
                                  'No notes match your search.',
                                  style: TextStyle(color: AppTheme.textSecondary),
                                ),
                              ),
                            )
                          else if (_isGrid)
                            GridView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                mainAxisSpacing: 12,
                                crossAxisSpacing: 12,
                                childAspectRatio: 0.92,
                              ),
                              itemCount: filtered.length,
                              itemBuilder: (context, i) => _NoteCard(
                                note: filtered[i],
                                onTap: () => _openNote(context, filtered[i]),
                              ),
                            )
                          else
                            Column(
                              children: [
                                for (final note in filtered) ...[
                                  _NoteCard(
                                    note: note,
                                    onTap: () => _openNote(context, note),
                                  ),
                                  const SizedBox(height: 10),
                                ],
                              ],
                            ),
                        ],
                      ),
                    ),
                ],
              ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final Color accent;
  final VoidCallback onTap;

  const _FilterChip({
    required this.label,
    required this.selected,
    required this.accent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
          decoration: BoxDecoration(
            color: selected ? accent.withValues(alpha: 0.18) : AppTheme.glassFill,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: selected ? accent : AppTheme.glassBorder,
            ),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
              color: selected ? accent : AppTheme.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}

class _NoteCard extends StatelessWidget {
  final Note note;
  final VoidCallback onTap;

  const _NoteCard({
    required this.note,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final accent = Theme.of(context).colorScheme.primary;
    final tags = MarkdownParser.effectiveTags(note);
    final excerpt = note.body
        .replaceAll(RegExp(r'^#+\s*', multiLine: true), '')
        .replaceAllMapped(RegExp(r'\[\[([^\]|]+)(?:\|[^\]]+)?\]\]'), (m) => m.group(1) ?? '')
        .trim();
    final dateStr = DateFormat('MMM d').format(note.updatedAt);

    return GlassCard(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            note.title.trim().isEmpty ? 'Untitled Note' : note.title.trim(),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 6),
          Text(
            excerpt.isEmpty ? 'No content yet...' : excerpt,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 13,
              color: AppTheme.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                '${note.folder} · $dateStr',
                style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
              ),
              for (final t in tags.take(2))
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '#$t',
                    style: TextStyle(fontSize: 10.5, color: accent, fontWeight: FontWeight.w500),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
