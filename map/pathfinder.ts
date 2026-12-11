import type { Point } from './types.js';
import type { GridMap } from './GridMap.js';
import { MinHeap } from './MinHeap.js';

/**
 * A* по 4 направлениям (без диагоналей). Стоимость шага = cost целевой клетки.
 * Стены (walkable:false) и клетки вне карты не рассматриваются.
 *
 * Возвращает массив точек от start до goal включительно, либо null,
 * если путь не существует (или превышен лимит итераций).
 */
export interface PathOptions {
  /** Лимит итераций; по умолчанию width*height*4 — с запасом покрывает любой путь. */
  maxIterations?: number;
}

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, -1], // up
  [1, 0],  // right
  [0, 1],  // down
  [-1, 0], // left
];

interface OpenNode {
  x: number;
  y: number;
  /** Стоимость пути от start до этого узла. */
  g: number;
  /** g + эвристика. По этому полю сортирует куча. */
  f: number;
}

export function findPath(
  map: GridMap,
  start: Point,
  goal: Point,
  options: PathOptions = {},
): Point[] | null {
  if (!map.inBounds(start) || !map.inBounds(goal)) return null;
  if (!map.isWalkable(start) || !map.isWalkable(goal)) return null;
  if (start.x === goal.x && start.y === goal.y) {
    return [{ x: start.x, y: start.y }];
  }

  const width = map.width;
  const maxIterations = options.maxIterations ?? width * map.height * 4;
  const keyOf = (x: number, y: number): number => y * width + x;

  const startKey = keyOf(start.x, start.y);
  const goalKey = keyOf(goal.x, goal.y);

  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  gScore.set(startKey, 0);

  const open = new MinHeap<OpenNode>((a, b) => a.f - b.f);
  open.push({
    x: start.x,
    y: start.y,
    g: 0,
    f: heuristic(start, goal),
  });

  let iterations = 0;

  while (!open.isEmpty()) {
    if (++iterations > maxIterations) return null;

    const current = open.pop()!;
    const currentKey = keyOf(current.x, current.y);

    if (currentKey === goalKey) {
      return reconstructPath(cameFrom, goalKey, width);
    }

    // Узел мог быть положен в кучу несколько раз (при улучшении g).
    // Устаревшую запись пропускаем.
    const knownG = gScore.get(currentKey);
    if (knownG !== undefined && current.g > knownG) continue;

    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      const neighbor: Point = { x: nx, y: ny };

      if (!map.isWalkable(neighbor)) continue;

      const nKey = keyOf(nx, ny);
      const tentativeG = current.g + map.getCost(neighbor);
      const prevG = gScore.get(nKey);

      if (prevG === undefined || tentativeG < prevG) {
        gScore.set(nKey, tentativeG);
        cameFrom.set(nKey, currentKey);
        open.push({
          x: nx,
          y: ny,
          g: tentativeG,
          f: tentativeG + heuristic(neighbor, goal),
        });
      }
    }
  }

  return null;
}

/**
 * Эвристика Манхэттена. Допустима при 4 направлениях и min(cost) >= 1:
 * реальная стоимость пути >= число шагов (каждый шаг стоит >= 1).
 */
function heuristic(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function reconstructPath(
  cameFrom: Map<number, number>,
  goalKey: number,
  width: number,
): Point[] {
  const path: Point[] = [];
  let cur: number | undefined = goalKey;
  while (cur !== undefined) {
    path.push({ x: cur % width, y: Math.floor(cur / width) });
    cur = cameFrom.get(cur);
  }
  return path.reverse();
}