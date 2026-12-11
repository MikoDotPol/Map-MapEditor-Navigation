import type { Cell, PoI, Point } from './types.js';
import type { GridMap } from './GridMap.js';
import type { Brush } from './brush.js';

// ---------- Публичные типы ----------

export type { Brush } from './brush.js';
export { singleBrush, squareBrush } from './brush.js';

// ---------- Внутренние типы ----------

type Patch =
  | { kind: 'cell'; point: Point; before: Cell; after: Cell }
  | { kind: 'poiAdd'; poi: PoI }
  | { kind: 'poiRemove'; poi: PoI };

interface Command {
  label: string;
  patches: Patch[];
}

// ---------- Класс ----------

export class Editor {
  /** Уведомление о любом изменении (stroke, undo, redo, clear). */
  onChange: (() => void) | null = null;

  private history: Command[] = [];
  private future: Command[] = [];
  private currentPatches: Patch[] | null = null;

  constructor(private readonly map: GridMap) {}

  // ---------- Транзакции ----------

  beginStroke(): void {
    if (this.currentPatches !== null) {
      throw new Error('beginStroke: stroke already started');
    }
    this.currentPatches = [];
  }

  endStroke(label = 'stroke'): void {
    const patches = this.currentPatches;
    this.currentPatches = null;
    if (!patches || patches.length === 0) return;
    this.history.push({ label, patches });
    this.future.length = 0;
    this.onChange?.();
  }

  // ---------- Кисти ----------

  paintWall(p: Point, brush: Brush): void {
    this.withStroke('paintWall', () => {
      this.applyBrush(p, brush, (before) => ({ walkable: false, cost: before.cost }));
    });
  }

  paintWalkable(p: Point, brush: Brush): void {
    this.withStroke('paintWalkable', () => {
      this.applyBrush(p, brush, (before) => ({ walkable: true, cost: before.cost }));
    });
  }

  paintCost(p: Point, cost: number, brush: Brush): void {
    if (!Number.isFinite(cost) || cost <= 0) {
      throw new RangeError(`cost must be a finite number > 0 (got ${cost})`);
    }
    this.withStroke('paintCost', () => {
      this.applyBrush(p, brush, (before) => ({ walkable: before.walkable, cost }));
    });
  }

  /** Сброс клетки к дефолтному состоянию: walkable=true, cost=1. */
  erase(p: Point, brush: Brush): void {
    this.withStroke('erase', () => {
      this.applyBrush(p, brush, () => ({ walkable: true, cost: 1 }));
    });
  }

  // ---------- PoI ----------

  /**
   * Ставит PoI. Если в целевой клетке уже есть PoI — заменяет его.
   * Если PoI с таким же id есть в другом месте — он тоже удаляется (id уникален).
   */
  placePoI(poi: PoI): void {
    if (!this.map.inBounds(poi.position)) {
      throw new RangeError(
        `PoI position out of bounds: (${poi.position.x},${poi.position.y})`,
      );
    }
    this.withStroke('placePoI', () => {
      // 1) удалить существующий PoI в этой клетке
      const existingAtCell = this.map.pois.find(
        (p) => p.position.x === poi.position.x && p.position.y === poi.position.y,
      );
      if (existingAtCell && existingAtCell.id !== poi.id) {
        this.removePoIInternal(existingAtCell.id);
      }
      // 2) удалить PoI с тем же id в другом месте
      const existingById = this.map.getPoI(poi.id);
      if (existingById) {
        this.removePoIInternal(poi.id);
      }
      // 3) добавить
      const cloned = clonePoI(poi);
      this.map.addPoI(cloned);
      this.currentPatches!.push({ kind: 'poiAdd', poi: cloned });
    });
  }

  erasePoI(id: string): boolean {
    const poi = this.map.getPoI(id);
    if (!poi) return false;
    this.withStroke('erasePoI', () => {
      this.removePoIInternal(id);
    });
    return true;
  }

  // ---------- Полная очистка ----------

  clear(): void {
    this.withStroke('clear', () => {
      this.map.forEachCell((cell, p) => {
        if (cell.walkable && cell.cost === 1) return;
        this.applyCellPatch(p, () => ({ walkable: true, cost: 1 }));
      });
      for (const poi of [...this.map.pois]) {
        this.removePoIInternal(poi.id);
      }
    });
  }

  // ---------- Undo / Redo ----------

  canUndo(): boolean {
    return this.history.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Полный сброс истории (undo/redo). Используется после глобальных операций типа resize. */
  resetHistory(): void {
    this.history.length = 0;
    this.future.length = 0;
    this.currentPatches = null;
    this.onChange?.();
}

  undo(): boolean {
    const cmd = this.history.pop();
    if (!cmd) return false;
    for (let i = cmd.patches.length - 1; i >= 0; i--) {
      this.applyReverse(cmd.patches[i]);
    }
    this.future.push(cmd);
    this.onChange?.();
    return true;
  }

  redo(): boolean {
    const cmd = this.future.pop();
    if (!cmd) return false;
    for (const patch of cmd.patches) {
      this.applyForward(patch);
    }
    this.history.push(cmd);
    this.onChange?.();
    return true;
  }

  // ---------- internals ----------

  private withStroke(label: string, fn: () => void): void {
    const auto = this.currentPatches === null;
    if (auto) this.beginStroke();
    fn();
    if (auto) this.endStroke(label);
  }

  private applyBrush(
    p: Point,
    brush: Brush,
    fn: (before: Cell) => Cell,
  ): void {
    for (const q of cellsInBrush(p, brush, this.map)) {
      this.applyCellPatch(q, fn);
    }
  }

  private applyCellPatch(q: Point, fn: (before: Cell) => Cell): void {
    const before = this.map.getCell(q);
    const after = fn(before);
    if (before.walkable === after.walkable && before.cost === after.cost) {
      return; // no-op — не пишем в историю
    }
    this.map.setCell(q, after);
    this.currentPatches!.push({
      kind: 'cell',
      point: { ...q },
      before: { ...before },
      after: { ...after },
    });
  }

  private removePoIInternal(id: string): void {
    const poi = this.map.getPoI(id);
    if (!poi) return;
    this.map.removePoI(id);
    this.currentPatches!.push({ kind: 'poiRemove', poi: clonePoI(poi) });
  }

  private applyForward(patch: Patch): void {
    switch (patch.kind) {
      case 'cell':
        this.map.setCell(patch.point, patch.after);
        break;
      case 'poiAdd':
        this.map.addPoI(patch.poi);
        break;
      case 'poiRemove':
        this.map.removePoI(patch.poi.id);
        break;
    }
  }

  private applyReverse(patch: Patch): void {
    switch (patch.kind) {
      case 'cell':
        this.map.setCell(patch.point, patch.before);
        break;
      case 'poiAdd':
        this.map.removePoI(patch.poi.id);
        break;
      case 'poiRemove':
        this.map.addPoI(patch.poi);
        break;
    }
  }
}

// ---------- helpers ----------

function cellsInBrush(p: Point, brush: Brush, map: GridMap): Point[] {
  if (brush.kind === 'single') {
    return map.inBounds(p) ? [{ ...p }] : [];
  }
  const r = brush.radius;
  if (!Number.isInteger(r) || r < 0) {
    throw new RangeError(`Brush radius must be a non-negative integer (got ${r})`);
  }
  const out: Point[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const q = { x: p.x + dx, y: p.y + dy };
      if (map.inBounds(q)) out.push(q);
    }
  }
  return out;
}

function clonePoI(p: PoI): PoI {
  return { ...p, position: { ...p.position } };
}