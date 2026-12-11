import type { Point, PoI } from '../map/types.js';
import type { GridMap } from '../map/GridMap.js';
import type { Editor } from '../map/Editor.js';
import type { Brush } from '../map/brush.js';
import { singleBrush } from '../map/brush.js';
import { findPath } from '../map/pathfinder.js';
import type { Viewport } from './Viewport.js';
import type { CanvasRenderer } from './CanvasRenderer.js';

export type Mode = 'view' | 'edit' | 'route';

export type EditTool =
  | { kind: 'wall' }
  | { kind: 'erase' }
  | { kind: 'cost'; value: number }
  | { kind: 'poi'; poiType: string; poiName: string };

export class MapView {
  mode: Mode = 'view';
  editTool: EditTool = { kind: 'wall' };
  brush: Brush = singleBrush;

  start: Point | null = null;
  goal: Point | null = null;
  path: Point[] | null = null;
  hover: Point | null = null;

  onStateChange: (() => void) | null = null;

  private isPanning = false;
  private isPainting = false;
  private downScreen: { x: number; y: number } | null = null;
  private moved = false;
  private lastPaintCell: Point | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly map: GridMap,
    private readonly editor: Editor | null,
    private readonly viewport: Viewport,
    private readonly renderer: CanvasRenderer,
  ) {}

  get canEdit(): boolean {
    return this.editor !== null;
  }

  attach(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('resize', this.onResize);
    if (this.editor) {
      this.editor.onChange = () => {
        this.recomputePath();
        this.render();
        this.onStateChange?.();
      };
    }
  }

  detach(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onResize);
    if (this.editor) this.editor.onChange = null;
  }

  render(): void {
    this.renderer.render({
      map: this.map,
      viewport: this.viewport,
      path: this.path,
      start: this.start,
      goal: this.goal,
      hover: this.hover,
    });
  }

  recomputePath(): void {
    if (this.start && this.goal) {
      this.path = findPath(this.map, this.start, this.goal);
    } else {
      this.path = null;
    }
  }

  clearRoute(): void {
    this.start = null;
    this.goal = null;
    this.path = null;
    this.render();
    this.onStateChange?.();
  }

  // ---------- events ----------

  private screenPoint(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private cellPoint(e: PointerEvent | WheelEvent): Point | null {
    const s = this.screenPoint(e);
    const p = this.viewport.screenToGrid(s.x, s.y);
    return this.map.inBounds(p) ? p : null;
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    e.preventDefault();
    this.canvas.setPointerCapture?.(e.pointerId);
    const s = this.screenPoint(e);
    this.downScreen = s;
    this.moved = false;

    const isPanButton = e.button === 1 || e.button === 2;
    const wantPan = isPanButton || this.mode === 'view';
    if (wantPan) {
      this.isPanning = true;
      return;
    }

    const cell = this.cellPoint(e);
    if (!cell) return;

    if (this.mode === 'route') {
      this.handleRouteClick(cell);
      return;
    }

    if (this.mode === 'edit' && this.editor) {
      this.editor.beginStroke();
      this.lastPaintCell = null;
      this.paintAt(cell);
      if (this.editTool.kind === 'poi') {
        this.editor.endStroke('placePOI');
      } else {
        this.isPainting = true;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const s = this.screenPoint(e);

    if (this.downScreen && !this.moved) {
      const dx = s.x - this.downScreen.x;
      const dy = s.y - this.downScreen.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this.moved = true;
    }

    const cell = this.cellPoint(e);
    const prevHover = this.hover;
    const hoverChanged =
      (cell === null) !== (prevHover === null) ||
      (cell !== null && prevHover !== null && (cell.x !== prevHover.x || cell.y !== prevHover.y));
    if (hoverChanged) {
      this.hover = cell;
      if (!this.isPanning && !this.isPainting) {
        this.render();
        this.onStateChange?.();
      }
    }

    if (this.isPanning && this.downScreen) {
      if (this.moved) {
        this.viewport.pan(s.x - this.downScreen.x, s.y - this.downScreen.y);
        this.downScreen = s;
        this.render();
      }
      return;
    }

    if (this.isPainting && cell) {
      if (!this.lastPaintCell || this.lastPaintCell.x !== cell.x || this.lastPaintCell.y !== cell.y) {
        this.paintAt(cell);
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.canvas.releasePointerCapture?.(e.pointerId);
    if (this.isPainting && this.editor) {
      this.editor.endStroke();
    }
    this.isPainting = false;
    this.isPanning = false;
    this.downScreen = null;
    this.moved = false;
    this.lastPaintCell = null;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const s = this.screenPoint(e);
    const factor = e.ctrlKey
      ? Math.exp(-e.deltaY * 0.01)
      : e.deltaY < 0 ? 1.15 : 1 / 1.15;
    this.viewport.zoomAt(s.x, s.y, factor);
    this.render();
    this.onStateChange?.();
  };

  private onResize = (): void => {
    this.render();
  };

  // ---------- actions ----------

  private paintAt(cell: Point): void {
    if (!this.editor) return;
    this.lastPaintCell = cell;
    const tool = this.editTool;
    switch (tool.kind) {
      case 'wall':
        this.editor.paintWall(cell, this.brush);
        break;
      case 'erase': {
        this.editor.erase(cell, this.brush);
        const poi = this.map.pois.find(
          (p) => p.position.x === cell.x && p.position.y === cell.y,
        );
        if (poi) this.editor.erasePoI(poi.id);
        break;
      }
      case 'cost':
        this.editor.paintCost(cell, tool.value, this.brush);
        break;
      case 'poi': {
        const existing = this.map.pois.find(
          (p) => p.position.x === cell.x && p.position.y === cell.y,
        );
        if (!existing) {
          const poi: PoI = {
            id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: tool.poiName,
            type: tool.poiType,
            position: { ...cell },
          };
          this.editor.placePoI(poi);
        }
        break;
      }
    }
    this.render();
  }

  private handleRouteClick(cell: Point): void {
    if (!this.start) {
      this.start = cell;
    } else if (!this.goal) {
      this.goal = cell;
      this.recomputePath();
    } else {
      this.start = cell;
      this.goal = null;
      this.path = null;
    }
    this.render();
    this.onStateChange?.();
  }
}