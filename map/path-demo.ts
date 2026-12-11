import { GridMap } from './GridMap.js';
import { findPath } from './pathfinder.js';
import { renderMap } from './render.js';
import type { Point } from './types.js';

function scenario(
  title: string,
  map: GridMap,
  start: Point,
  goal: Point,
  verbose = false,
): void {
  console.log(`\n=== ${title} ===`);
  const path = findPath(map, start, goal);
  console.log(renderMap(map, { path, start, goal }));
  if (path) {
    console.log(`path length: ${path.length} cells, cost:`, pathCost(map, path));
    if (verbose) console.log('path:', path);
  } else {
    console.log('no path');
  }
}

function pathCost(map: GridMap, path: Point[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += map.getCost(path[i]);
  return total;
}

// ---- 1. Пустая карта ----
{
  const m = GridMap.create(7, 5);
  scenario('empty map', m, { x: 0, y: 0 }, { x: 6, y: 4 });
}

// ---- 2. Обход стены ----
{
  const m = GridMap.create(7, 5);
  for (let y = 0; y < 4; y++) m.setCell({ x: 3, y }, { walkable: false, cost: 1 });
  scenario('wall with gap', m, { x: 0, y: 0 }, { x: 6, y: 0 });
}

// ---- 3. Полностью закрытый старт ----
{
  const m = GridMap.create(5, 5);
  m.setCell({ x: 1, y: 0 }, { walkable: false, cost: 1 });
  m.setCell({ x: 0, y: 1 }, { walkable: false, cost: 1 });
  m.setCell({ x: 1, y: 1 }, { walkable: false, cost: 1 });
  scenario('enclosed start', m, { x: 0, y: 0 }, { x: 4, y: 4 });
}

// ---- 4. Дорогая зона (обход выгоднее) ----
{
  const m = GridMap.create(7, 5);
  for (let y = 1; y <= 3; y++) {
    for (let x = 2; x <= 4; x++) {
      m.setCell({ x, y }, { walkable: true, cost: 5 });
    }
  }
  scenario('expensive zone (cost=5)', m, { x: 0, y: 2 }, { x: 6, y: 2 });
}

// ---- 5. start или goal — стена ----
{
  const m = GridMap.create(5, 5);
  m.setCell({ x: 0, y: 0 }, { walkable: false, cost: 1 });
  scenario('start is wall', m, { x: 0, y: 0 }, { x: 4, y: 4 });
  scenario('goal is wall', m, { x: 4, y: 4 }, { x: 0, y: 0 });
}

// ---- 6. start === goal ----
{
  const m = GridMap.create(5, 5);
  scenario('start === goal', m, { x: 2, y: 2 }, { x: 2, y: 2 }, true);
}