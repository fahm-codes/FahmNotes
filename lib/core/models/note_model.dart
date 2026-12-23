class Note {
  final String id;
  final String title;
  final String folder;
  final String body;
  final List<String> tags;
  final DateTime createdAt;
  final DateTime updatedAt;

  const Note({
    required this.id,
    required this.title,
    required this.folder,
    required this.body,
    required this.tags,
    required this.createdAt,
    required this.updatedAt,
  });

  Note copyWith({
    String? id,
    String? title,
    String? folder,
    String? body,
    List<String>? tags,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return Note(
      id: id ?? this.id,
      title: title ?? this.title,
      folder: folder ?? this.folder,
      body: body ?? this.body,
      tags: tags ?? this.tags,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}

class SlashCommand {
  final String id;
  final String trigger;
  final String label;
  final String description;
  final String snippet;
  final int? cursorOffset;

  const SlashCommand({
    required this.id,
    required this.trigger,
    required this.label,
    required this.description,
    required this.snippet,
    this.cursorOffset,
  });
}

class GraphNode {
  final String id;
  final String title;
  final int degree;
  double x;
  double y;
  double vx;
  double vy;

  GraphNode({
    required this.id,
    required this.title,
    required this.degree,
    required this.x,
    required this.y,
    this.vx = 0,
    this.vy = 0,
  });
}

class GraphEdge {
  final String sourceId;
  final String targetId;

  const GraphEdge({
    required this.sourceId,
    required this.targetId,
  });
}
