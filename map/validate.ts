import type { Cell, MapData, PoI, Point } from './types.js';

/**
 * Проверяет произвольные данные и возвращает нормализованный MapData.
 * Кидает Error с понятным сообщением при первой проблеме.
 *
 * Принципы:
 * - не доверяем ничему во входных данных;
 * - нормализуем (например, отбрасываем лишние поля, копируем объекты);
 * - сообщения указывают путь к проблемному полю.
 */
export function validateMapData(input: unknown): MapData {
if (!isObject(input)) {
    throw new Error('MapData: expected an object');
}

// version
if (input.version !== 1) {
    throw new Error(`MapData.version: expected 1, got ${String(input.version)}`);
}

// width / height
const width = readPositiveInt(input, 'width');
const height = readPositiveInt(input, 'height');

// cells
if (!Array.isArray(input.cells)) {
    throw new Error('MapData.cells: expected an array');
}
if (input.cells.length !== height) {
    throw new Error(
    `MapData.cells: expected ${height} rows, got ${input.cells.length}`,
    );
}
const cells: Cell[][] = input.cells.map((row, y) => {
    if (!Array.isArray(row)) {
    throw new Error(`MapData.cells[${y}]: expected an array`);
    }
    if (row.length !== width) {
    throw new Error(
        `MapData.cells[${y}]: expected ${width} cells, got ${row.length}`,
    );
    }
    return row.map((raw, x) => validateCell(raw, x, y));
});

// pois
if (!Array.isArray(input.pois)) {
    throw new Error('MapData.pois: expected an array');
}
const seenIds = new Set<string>();
const pois: PoI[] = input.pois.map((raw, i) => {
    const poi = validatePoI(raw, i, width, height);
    if (seenIds.has(poi.id)) {
    throw new Error(`MapData.pois[${i}].id: duplicate id "${poi.id}"`);
    }
    seenIds.add(poi.id);
    return poi;
});

return { version: 1, width, height, cells, pois };
}

// ---------- helpers ----------

function isObject(v: unknown): v is Record<string, unknown> {
return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readPositiveInt(obj: Record<string, unknown>, key: string): number {
const v = obj[key];
if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
    throw new Error(`MapData.${key}: expected positive integer, got ${String(v)}`);
}
return v;
}

function validateCell(raw: unknown, x: number, y: number): Cell {
if (!isObject(raw)) {
    throw new Error(`MapData.cells[${y}][${x}]: expected an object`);
}
if (typeof raw.walkable !== 'boolean') {
    throw new Error(
    `MapData.cells[${y}][${x}].walkable: expected boolean, got ${typeof raw.walkable}`,
    );
}
if (typeof raw.cost !== 'number' || !Number.isFinite(raw.cost) || raw.cost <= 0) {
    throw new Error(
    `MapData.cells[${y}][${x}].cost: expected finite number > 0, got ${String(raw.cost)}`,
    );
}
return { walkable: raw.walkable, cost: raw.cost };
}

function validatePoI(
raw: unknown,
i: number,
width: number,
height: number,
): PoI {
if (!isObject(raw)) {
    throw new Error(`MapData.pois[${i}]: expected an object`);
}
if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new Error(`MapData.pois[${i}].id: expected non-empty string`);
}
if (typeof raw.name !== 'string') {
    throw new Error(`MapData.pois[${i}].name: expected string`);
}
if (typeof raw.type !== 'string') {
    throw new Error(`MapData.pois[${i}].type: expected string`);
}
const position = validatePoint(raw.position, `MapData.pois[${i}].position`);
if (position.x >= width || position.y >= height) {
    throw new Error(
    `MapData.pois[${i}].position: (${position.x},${position.y}) out of bounds ${width}×${height}`,
    );
}
return { id: raw.id, name: raw.name, type: raw.type, position };
}

function validatePoint(raw: unknown, path: string): Point {
if (!isObject(raw)) {
    throw new Error(`${path}: expected an object`);
}
if (typeof raw.x !== 'number' || !Number.isInteger(raw.x)) {
    throw new Error(`${path}.x: expected integer`);
}
if (typeof raw.y !== 'number' || !Number.isInteger(raw.y)) {
    throw new Error(`${path}.y: expected integer`);
}
return { x: raw.x, y: raw.y };
}