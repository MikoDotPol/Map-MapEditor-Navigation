import type { Point } from './types.js';
import type { GridMap } from './GridMap.js';

export interface RenderOptions {
  /** Путь для отрисовки как '*'. */
  path?: readonly Point[] | null;
  /** Явный старт (рисуется как 'S'), перекрывает path. */
  start?: Point;
  /** Явная цель (рисуется как 'G'), перекрывает path. */
  goal?: Point;
}

/**
 * ASCII-рендер карты. Приоритет отрисовки клетки:
 * start/goal > path > POI > wall > cost > default.
 * Пустые клетки — '.', cost 1..9 — цифрой, cost >= 10 — 'X'.
 */
export function renderMap(map: GridMap, opts: RenderOptions = {}): string {
  const pathSet = new Set<string>();
  if (opts.path) for (const p of opts.path) pathSet.add(`${p.x},${p.y}`);

  const poiSet = new Set<string>();
  for (const poi of map.pois) poiSet.add(`${poi.position.x},${poi.position.y}`);

  const lines: string[] = [];
  for (let y = 0; y < map.height; y++) {
    let row = '';
    for (let x = 0; x < map.width; x++) {
      if (opts.start && opts.start.x === x && opts.start.y === y) {
        row += 'S';
        continue;
      }
      if (opts.goal && opts.goal.x === x && opts.goal.y === y) {
        row += 'G';
        continue;
      }
      if (pathSet.has(`${x},${y}`)) {
        row += '*';
        continue;
      }
      if (poiSet.has(`${x},${y}`)) {
        row += 'P';
        continue;
      }
      const cell = map.getCell({ x, y });
      if (!cell.walkable) {
        row += '#';
        continue;
      }
      row += cell.cost === 1 ? '.' : costChar(cell.cost);
    }
    lines.push(row);
  }
  return lines.join('\n');
}

function costChar(cost: number): string {
  return cost >= 1 && cost <= 9 ? String(Math.floor(cost)) : 'X';
}