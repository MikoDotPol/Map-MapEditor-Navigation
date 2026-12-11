import type { Point } from '../map/types.js';
import type { GridMap } from '../map/GridMap.js';
import type { Viewport } from './Viewport.js';

export interface RenderState {
  map: GridMap;
  viewport: Viewport;
  path?: readonly Point[] | null;
  start?: Point | null;
  goal?: Point | null;
  hover?: Point | null;
}

export interface RendererOptions {
  background?: string;
  cellEmpty?: string;
  wallColor?: string;
  costAccent?: string;
  gridColor?: string;
  pathColor?: string;
  startColor?: string;
  goalColor?: string;
  poiColor?: string;
  hoverColor?: string;
  fontFamily?: string;
}

const DEFAULTS: Required<RendererOptions> = {
  background: '#1e1e1e',
  cellEmpty: '#2a2a2a',
  wallColor: '#0a0a0a',
  costAccent: '#e0a060',
  gridColor: 'rgba(255,255,255,0.06)',
  pathColor: '#2563eb',
  startColor: '#22c55e',
  goalColor: '#ef4444',
  poiColor: '#eab308',
  hoverColor: 'rgba(255,255,255,0.35)',
  fontFamily: 'system-ui, sans-serif',
};

export class CanvasRenderer {
  private readonly opts: Required<RendererOptions>;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    opts: RendererOptions = {},
  ) {
    this.opts = { ...DEFAULTS, ...opts };
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is not available');
    this.ctx = ctx;
  }

  render(state: RenderState): void {
    const { canvas, ctx, opts } = this;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width;
    const cssH = rect.height;
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, cssW, cssH);

    const { map, viewport } = state;
    const s = viewport.scale;
    const ox = viewport.offsetX;
    const oy = viewport.offsetY;

    const minX = Math.max(0, Math.floor(-ox / s));
    const minY = Math.max(0, Math.floor(-oy / s));
    const maxX = Math.min(map.width, Math.ceil((cssW - ox) / s));
    const maxY = Math.min(map.height, Math.ceil((cssH - oy) / s));
    if (minX >= maxX || minY >= maxY) return;

    // 1. Клетки: стены и cost-зоны
    for (let y = minY; y < maxY; y++) {
      for (let x = minX; x < maxX; x++) {
        const cell = map.getCell({ x, y });
        if (cell.walkable && cell.cost <= 1) continue;
        const sx = ox + x * s;
        const sy = oy + y * s;
        if (!cell.walkable) {
          ctx.fillStyle = opts.wallColor;
        } else {
          const t = Math.min(1, (cell.cost - 1) / 9);
          ctx.fillStyle = mixHex(opts.cellEmpty, opts.costAccent, t);
        }
        ctx.fillRect(sx, sy, s, s);
      }
    }

    // 2. Линии сетки (только если клетка достаточно крупная)
    if (s >= 10) {
      ctx.strokeStyle = opts.gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = minX; x <= maxX; x++) {
        const sx = Math.round(ox + x * s) + 0.5;
        ctx.moveTo(sx, oy + minY * s);
        ctx.lineTo(sx, oy + maxY * s);
      }
      for (let y = minY; y <= maxY; y++) {
        const sy = Math.round(oy + y * s) + 0.5;
        ctx.moveTo(ox + minX * s, sy);
        ctx.lineTo(ox + maxX * s, sy);
      }
      ctx.stroke();
    }

    // 3. Маршрут
    if (state.path && state.path.length > 0) {
      ctx.strokeStyle = opts.pathColor;
      ctx.lineWidth = Math.max(2, s * 0.2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < state.path.length; i++) {
        const p = state.path[i];
        const cx = ox + (p.x + 0.5) * s;
        const cy = oy + (p.y + 0.5) * s;
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // 4. POI
    for (const poi of map.pois) {
      const cx = ox + (poi.position.x + 0.5) * s;
      const cy = oy + (poi.position.y + 0.5) * s;
      const r = Math.max(4, s * 0.35);
      ctx.fillStyle = opts.poiColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.font = `bold ${Math.round(r)}px ${opts.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((poi.type[0] ?? '?').toUpperCase(), cx, cy + 1);
    }

    // 5. Старт / цель
    const drawMarker = (p: Point, color: string, label: string): void => {
      const cx = ox + (p.x + 0.5) * s;
      const cy = oy + (p.y + 0.5) * s;
      const r = Math.max(6, s * 0.45);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(r * 1.2)}px ${opts.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 1);
    };
    if (state.start) drawMarker(state.start, opts.startColor, 'S');
    if (state.goal) drawMarker(state.goal, opts.goalColor, 'G');

    // 6. Hover
    if (state.hover && map.inBounds(state.hover)) {
      const sx = ox + state.hover.x * s;
      const sy = oy + state.hover.y * s;
      ctx.strokeStyle = opts.hoverColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 1, sy + 1, s - 2, s - 2);
    }
  }
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  if (!pa || !pb) return b;
  const r = Math.round(pa.r + (pb.r - pa.r) * t);
  const g = Math.round(pa.g + (pb.g - pa.g) * t);
  const bl = Math.round(pa.b + (pb.b - pa.b) * t);
  return `rgb(${r},${g},${bl})`;
}

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return { r: (v >> 16) & 0xff, g: (v >> 8) & 0xff, b: v & 0xff };
}