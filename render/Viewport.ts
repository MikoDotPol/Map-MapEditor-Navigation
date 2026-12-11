import type { Point } from '../map/types.js';

export interface ViewportOptions {
  minScale?: number;
  maxScale?: number;
  initialScale?: number;
  initialOffsetX?: number;
  initialOffsetY?: number;
}

/**
 * Камера. scale — размер клетки в CSS-пикселях.
 * Координаты: grid (клетки) <-> screen (CSS-пиксели внутри canvas).
 */
export class Viewport {
  offsetX: number;
  offsetY: number;
  scale: number;
  readonly minScale: number;
  readonly maxScale: number;

  constructor(opts: ViewportOptions = {}) {
    this.offsetX = opts.initialOffsetX ?? 0;
    this.offsetY = opts.initialOffsetY ?? 0;
    this.scale = opts.initialScale ?? 32;
    this.minScale = opts.minScale ?? 4;
    this.maxScale = opts.maxScale ?? 128;
  }

  screenToGridFloat(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.offsetX) / this.scale,
      y: (sy - this.offsetY) / this.scale,
    };
  }

  screenToGrid(sx: number, sy: number): Point {
    const f = this.screenToGridFloat(sx, sy);
    return { x: Math.floor(f.x), y: Math.floor(f.y) };
  }

  gridToScreen(p: Point): { x: number; y: number } {
    return {
      x: this.offsetX + p.x * this.scale,
      y: this.offsetY + p.y * this.scale,
    };
  }

  pan(dx: number, dy: number): void {
    this.offsetX += dx;
    this.offsetY += dy;
  }

  /** Зум так, чтобы точка (sx, sy) на экране осталась на месте. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const newScale = clamp(this.scale * factor, this.minScale, this.maxScale);
    if (newScale === this.scale) return;
    const g = this.screenToGridFloat(sx, sy);
    this.scale = newScale;
    this.offsetX = sx - g.x * newScale;
    this.offsetY = sy - g.y * newScale;
  }

  /** Вписать карту в canvas с отступом. */
  fitToMap(
    mapWidth: number,
    mapHeight: number,
    canvasW: number,
    canvasH: number,
    padding = 20,
  ): void {
    const availW = Math.max(1, canvasW - padding * 2);
    const availH = Math.max(1, canvasH - padding * 2);
    const scale = clamp(
      Math.min(availW / mapWidth, availH / mapHeight),
      this.minScale,
      this.maxScale,
    );
    this.scale = scale;
    this.offsetX = (canvasW - mapWidth * scale) / 2;
    this.offsetY = (canvasH - mapHeight * scale) / 2;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}