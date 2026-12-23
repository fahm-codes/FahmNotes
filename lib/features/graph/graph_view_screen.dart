import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/models/note_model.dart';
import '../../core/services/markdown_parser.dart';
import '../../core/state/vault_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/glass_card.dart';
import '../editor/note_editor_screen.dart';

class GraphViewScreen extends StatefulWidget {
  const GraphViewScreen({super.key});

  @override
  State<GraphViewScreen> createState() => _GraphViewScreenState();
}

class _GraphViewScreenState extends State<GraphViewScreen> {
  final TransformationController _transformCtrl = TransformationController();

  @override
  void dispose() {
    _transformCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final vault = context.watch<VaultController>();
    final accent = Theme.of(context).colorScheme.primary;
    final secondary = Theme.of(context).colorScheme.secondary;
    final graph = MarkdownParser.buildGraph(vault.notes);

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 8),
              child: Text(
                'Graph View',
                style: Theme.of(context).textTheme.headlineMedium,
              ),
            ),
            Expanded(
              child: graph.edges.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 28),
                        child: GlassCard(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.hub_outlined, size: 46, color: accent),
                              const SizedBox(height: 14),
                              Text(
                                'No linked notes yet',
                                style: Theme.of(context).textTheme.titleLarge,
                              ),
                              const SizedBox(height: 8),
                              const Text(
                                'Use [[Note Title]] inside any note to connect ideas and visualize your knowledge graph here.',
                                textAlign: TextAlign.center,
                                style: TextStyle(color: AppTheme.textSecondary, height: 1.45),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  : InteractiveViewer(
                      transformationController: _transformCtrl,
                      boundaryMargin: const EdgeInsets.all(400),
                      minScale: 0.4,
                      maxScale: 2.8,
                      child: Center(
                        child: SizedBox(
                          width: 520,
                          height: 520,
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              CustomPaint(
                                size: const Size(520, 520),
                                painter: _GraphEdgePainter(
                                  nodes: graph.nodes,
                                  edges: graph.edges,
                                  edgeColor: accent.withValues(alpha: 0.42),
                                ),
                              ),
                              for (final node in graph.nodes)
                                Positioned(
                                  left: 260 + node.x - 42,
                                  top: 260 + node.y - 22,
                                  child: GestureDetector(
                                    onTap: () {
                                      Navigator.of(context).push(
                                        MaterialPageRoute<void>(
                                          builder: (_) => NoteEditorScreen(noteId: node.id),
                                        ),
                                      );
                                    },
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Container(
                                          width: 18 + (node.degree * 3).clamp(0, 14).toDouble(),
                                          height: 18 + (node.degree * 3).clamp(0, 14).toDouble(),
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            gradient: LinearGradient(
                                              colors: [accent, secondary],
                                            ),
                                            boxShadow: [
                                              BoxShadow(
                                                color: accent.withValues(alpha: 0.35),
                                                blurRadius: 12,
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        SizedBox(
                                          width: 84,
                                          child: Text(
                                            node.title,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            textAlign: TextAlign.center,
                                            style: const TextStyle(
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.w600,
                                              color: AppTheme.textPrimary,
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
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GraphEdgePainter extends CustomPainter {
  final List<GraphNode> nodes;
  final List<GraphEdge> edges;
  final Color edgeColor;

  _GraphEdgePainter({
    required this.nodes,
    required this.edges,
    required this.edgeColor,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final byId = {for (final n in nodes) n.id: n};
    final paint = Paint()
      ..color = edgeColor
      ..strokeWidth = 1.6
      ..strokeCap = StrokeCap.round;

    for (final e in edges) {
      final a = byId[e.sourceId];
      final b = byId[e.targetId];
      if (a == null || b == null) continue;
      canvas.drawLine(
        Offset(center.dx + a.x, center.dy + a.y),
        Offset(center.dx + b.x, center.dy + b.y),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _GraphEdgePainter oldDelegate) {
    return oldDelegate.nodes != nodes ||
        oldDelegate.edges != edges ||
        oldDelegate.edgeColor != edgeColor;
  }
}
