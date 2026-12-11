import type { Cell, MapData, PoI, Point } from './types.js'
import { validateMapData } from './validate.js';

const DEFAULT_CELL: Readonly<Cell> = { walkable: true, cost: 1};

export class GridMap {
    private readonly data: MapData;

    private constructor(data: MapData) {
        this.data = data;
    }

    static create(width: number, height: number): GridMap {
        if (
            !Number.isInteger(width) ||
            !Number.isInteger(height) ||
            width <= 0 ||
            height <= 0
        ) {
            throw new RangeError('Invalid map size: ${width}x${height}');
        }
        const cells: Cell[][] = Array.from({ length: height}, () => Array.from({ length: width }, () => ({ ...DEFAULT_CELL })),);
        return new GridMap({ version: 1, width, height, cells, pois: [] });
    }

    /** Собирает карту из произвольных данных (JSON.parse, БД и т.п.), валидируя. */
    static fromJSON(input: unknown): GridMap {
        return new GridMap(validateMapData(input));
  }

    /** Глубокая копия снимка карты — безопасно сериализовать/хранить. */
    toJSON(): MapData {
        return {
            version: 1,
            width: this.data.width,
            height: this.data.height,
            cells: this.data.cells.map((row) => row.map((c) => ({ ...c }))),
            pois: this.data.pois.map((p) => ({ ...p, position: { ...p.position } })),
        };
    }

    get width(): number {
        return this.data.width
    }

    get height(): number {
        return this.data.height;
    }

    get pois(): readonly PoI[] {
        return this.data.pois;
    }

    inBounds(p: Point): boolean {
        return p.x >= 0 && p.y >= 0 && p.x < this.width && p.y < this.height;
    }

    getCell(p: Point): Cell {
        this.assertInBounds(p);
        return this.data.cells[p.y][p.x];
    }

    setCell(p: Point, cell: Cell): void {
        this.assertInBounds(p);
        if (!(cell.cost > 0)) {
            throw new RangeError(`Cell cost must be > 0 (got ${cell.cost})`);
        }
        this.data.cells[p.y][p.x] = { ...cell };
    }

    isWalkable(p: Point): boolean {
        return this.inBounds(p) && this.data.cells[p.y][p.x].walkable;
    }

    getCost(p: Point): number {
        this.assertInBounds(p);
        return this.data.cells[p.y][p.x].cost;
    }

    forEachCell(fn: (cell: Cell, p: Point) => void): void {
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                fn(this.data.cells[y][x], { x, y });
            }
        }
    }

    private assertInBounds(p: Point): void {
        if (!this.inBounds(p)) {
            throw new RangeError(
            `Point (${p.x},${p.y}) is out of bounds ${this.width}×${this.height}`,
        );
        }
    }




    addPoI(poi: PoI): void {
        if (this.data.pois.some((p) => p.id === poi.id)) {
            throw new Error(`POI with id "${poi.id}" already exists`);
        }
        if (!this.inBounds(poi.position)) {
            throw new RangeError(`POI position out of bounds: (${poi.position.x},${poi.position.y})`,);
        }
        this.data.pois.push({ ...poi, position: { ...poi.position } });
    }

    removePoI(id: string): boolean {
        const idx = this.data.pois.findIndex((p) => p.id === id);
        if (idx < 0) return false;
        this.data.pois.splice(idx, 1);
        return true;
    }

    getPoI(id: string): PoI | undefined {
        return this.data.pois.find((p) => p.id === id);
    }

    /**
 * Меняет размеры карты. Старое содержимое сохраняется в пересечении.
 * Новые клетки — дефолтные (walkable: true, cost: 1).
 * POI, оказавшиеся вне новых границ, удаляются и возвращаются в removedPOIs.
 */
resize(newWidth: number, newHeight: number): { removedPOIs: PoI[] } {
  if (!Number.isInteger(newWidth) || newWidth <= 0) {
    throw new RangeError(`Invalid width: ${newWidth}`);
  }
  if (!Number.isInteger(newHeight) || newHeight <= 0) {
    throw new RangeError(`Invalid height: ${newHeight}`);
  }

  const oldW = this.data.width;
  const oldH = this.data.height;
  if (newWidth === oldW && newHeight === oldH) {
    return { removedPOIs: [] };
  }

  const newCells: Cell[][] = [];
  for (let y = 0; y < newHeight; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < newWidth; x++) {
      if (y < oldH && x < oldW) {
        const old = this.data.cells[y][x];
        row.push({ walkable: old.walkable, cost: old.cost });
      } else {
        row.push({ walkable: true, cost: 1 });
      }
    }
    newCells.push(row);
  }

  const removedPOIs: PoI[] = [];
  const keptPOIs: PoI[] = [];
  for (const poi of this.data.pois) {
    if (poi.position.x < newWidth && poi.position.y < newHeight) {
      keptPOIs.push(poi);
    } else {
      removedPOIs.push(poi);
    }
  }

  this.data.width = newWidth;
  this.data.height = newHeight;
  this.data.cells = newCells;
  this.data.pois = keptPOIs;

  return { removedPOIs };
}
}