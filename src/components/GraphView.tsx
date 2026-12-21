import { useEffect, useRef } from 'react';
import { buildGraphData } from '../core/markdown';
import type { GraphNode, Note, ThemeMode } from '../core/types';

interface GraphViewProps {
  notes: Note[];
  theme: ThemeMode;
  onSelectNote: (noteId: string) => void;
}

/** Interactive 2D Knowledge Graph View (pan, zoom, drag, tap a node to open the note). */
export function GraphView({ notes, theme, onSelectNote }: GraphViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { nodes, edges } = buildGraphData(notes);
    const nodeMap = new Map<string, GraphNode>();
    for (const n of nodes) nodeMap.set(n.id, n);

    let width = (canvas.width = canvas.clientWidth * window.devicePixelRatio);
    let height = (canvas.height = canvas.clientHeight * window.devicePixelRatio);
    const dpr = window.devicePixelRatio || 1;

    let panX = 0;
    let panY = 0;
    let zoom = 1;
    let hoveredId: string | null = null;
    let draggingNode: GraphNode | null = null;
    let isPanning = false;
    let lastX = 0;
    let lastY = 0;
    let downX = 0;
    let downY = 0;
    let animId = 0;

    const colors =
      theme === 'dark'
        ? {
            bg: '#0b0b0d',
            edge: 'rgba(124, 147, 255, 0.28)',
            edgeActive: '#5eead4',
            node: '#7c93ff',
            nodePinned: '#5eead4',
            text: '#e6e7ee',
          }
        : {
            bg: '#f6f7f9',
            edge: 'rgba(67, 85, 214, 0.26)',
            edgeActive: '#0d9488',
            node: '#4355d6',
            nodePinned: '#0d9488',
            text: '#111318',
          };

    const resize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.clientWidth * dpr;
      height = canvas.height = canvas.clientHeight * dpr;
    };

    const screenToWorld = (sx: number, sy: number) => {
      const cx = canvas.clientWidth / 2;
      const cy = canvas.clientHeight / 2;
      return {
        x: (sx - cx - panX) / zoom,
        y: (sy - cy - panY) / zoom,
      };
    };

    const findNodeAt = (sx: number, sy: number): GraphNode | null => {
      const { x, y } = screenToWorld(sx, sy);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const r = 10 + Math.min(n.degree * 2.2, 10) + 8;
        const dx = x - n.x;
        const dy = y - n.y;
        if (dx * dx + dy * dy <= r * r) return n;
      }
      return null;
    };

    // Simple force-directed physics step (ponytail: O(n^2) repulsion, fast for <500 personal notes; upgrade to quadtree for 1000+ notes)
    const stepPhysics = () => {
      const repulsion = 3600;
      const springLen = 135;
      const springK = 0.025;
      const gravity = 0.012;
      const damping = 0.84;

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (a === draggingNode) continue;
        a.vx += -a.x * gravity;
        a.vy += -a.y * gravity;

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let distSq = dx * dx + dy * dy;
          if (distSq < 1) {
            dx = 0.5;
            dy = 0.5;
            distSq = 1;
          }
          const force = repulsion / distSq;
          const dist = Math.sqrt(distSq);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx * 0.08;
          a.vy -= fy * 0.08;
          if (b !== draggingNode) {
            b.vx += fx * 0.08;
            b.vy += fy * 0.08;
          }
        }
      }

      for (const e of edges) {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
        const disp = (dist - springLen) * springK;
        const fx = (dx / dist) * disp;
        const fy = (dy / dist) * disp;
        if (s !== draggingNode) {
          s.vx += fx;
          s.vy += fy;
        }
        if (t !== draggingNode) {
          t.vx -= fx;
          t.vy -= fy;
        }
      }

      for (const n of nodes) {
        if (n === draggingNode) continue;
        n.vx *= damping;
        n.vy *= damping;
        n.x += n.vx;
        n.y += n.vy;
      }
    };

    const draw = () => {
      stepPhysics();
      ctx.save();
      ctx.scale(dpr, dpr);
      const cw = width / dpr;
      const ch = height / dpr;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, cw, ch);

      ctx.translate(cw / 2 + panX, ch / 2 + panY);
      ctx.scale(zoom, zoom);

      // Edges
      for (const e of edges) {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) continue;
        const active = hoveredId === s.id || hoveredId === t.id;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.strokeStyle = active ? colors.edgeActive : colors.edge;
        ctx.lineWidth = active ? 2.2 : 1.3;
        ctx.stroke();
      }

      // Nodes
      for (const n of nodes) {
        const r = 8 + Math.min(n.degree * 2.1, 10);
        const isHovered = hoveredId === n.id;

        if (isHovered) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = n.pinned ? colors.nodePinned : colors.node;
        ctx.fill();

        ctx.font = `${isHovered ? '600 ' : ''}12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = colors.text;
        ctx.textAlign = 'center';
        ctx.fillText(n.title.slice(0, 26), n.x, n.y + r + 15);
      }

      ctx.restore();
      animId = requestAnimationFrame(draw);
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      downX = sx;
      downY = sy;
      lastX = sx;
      lastY = sy;
      const hit = findNodeAt(sx, sy);
      if (hit) {
        draggingNode = hit;
      } else {
        isPanning = true;
      }
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (draggingNode) {
        const w = screenToWorld(sx, sy);
        draggingNode.x = w.x;
        draggingNode.y = w.y;
        draggingNode.vx = 0;
        draggingNode.vy = 0;
      } else if (isPanning) {
        panX += sx - lastX;
        panY += sy - lastY;
      } else {
        hoveredId = findNodeAt(sx, sy)?.id ?? null;
      }
      lastX = sx;
      lastY = sy;
    };

    const onPointerUp = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const moved = Math.hypot(sx - downX, sy - downY);
      if (draggingNode && moved < 6) {
        onSelectNote(draggingNode.id);
      }
      draggingNode = null;
      isPanning = false;
      canvas.releasePointerCapture(e.pointerId);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      zoom = Math.max(0.3, Math.min(3.2, zoom * factor));
    };

    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [notes, theme, onSelectNote]);

  return (
    <div className="graph-container">
      <canvas ref={canvasRef} className="graph-canvas" />
      <div className="graph-hud">
        Drag to pan · Scroll to zoom · Drag node to rearrange · Tap a node to open
      </div>
    </div>
  );
}
