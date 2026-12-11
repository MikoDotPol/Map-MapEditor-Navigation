import { GridMap } from './GridMap.js';

const map = GridMap.create(5,4)

map.setCell({ x: 1, y: 1 }, { walkable: false, cost: 1 });

map.addPoI({
    id: "exit1",
    name: "MainEntr",
    type: "exit",
    position: { x: 4, y: 3 },
})

console.log('size:', map.width, '×', map.height);
console.log('walkable (0,0):', map.isWalkable({ x: 0, y: 0 })); // true
console.log('walkable (1,1):', map.isWalkable({ x: 1, y: 1 })); // false
console.log('walkable (-1,0):', map.isWalkable({ x: -1, y: 0 })); // false (out of bounds)
console.log('POI exit1:', map.getPoI('exit1'));
console.log('remove exit1:', map.removePoI('exit1')); // true
console.log('remove exit1 again:', map.removePoI('exit1')); // false

map.forEachCell((cell, p) => {
  if (!cell.walkable) console.log('wall at', p);
});

// ---------- сериализация ----------

console.log('\n--- serialization ---');

// вернём POI, чтобы карта была "полной"
map.addPoI({
  id: 'exit1',
  name: 'Главный выход',
  type: 'exit',
  position: { x: 4, y: 3 },
});

const snapshot = map.toJSON();
const json = JSON.stringify(snapshot);
console.log('json length:', json.length);

// round-trip
const restored = GridMap.fromJSON(JSON.parse(json));
console.log('restored size:', restored.width, '×', restored.height);
console.log('restored wall (1,1):', restored.isWalkable({ x: 1, y: 1 }));
console.log('restored POI exit1:', restored.getPoI('exit1'));

// изоляция: мутация snapshot не должна влиять на оригинал
snapshot.cells[0][0].walkable = false;
console.log('original (0,0) after snapshot mutation:', map.isWalkable({ x: 0, y: 0 }));

// ошибки валидации
console.log('\n--- validation errors ---');
const badCases: Array<[string, unknown]> = [
  ['not an object', 42],
  ['wrong version', { ...snapshot, version: 2 }],
  ['bad width', { ...snapshot, width: 0 }],
  ['cells rows mismatch', { ...snapshot, cells: [] }],
  ['bad cell', { ...snapshot, cells: [[{ walkable: 'yes', cost: 1 }]] }],
  ['duplicate poi', {
    ...snapshot,
    pois: [
      { id: 'a', name: 'A', type: 'x', position: { x: 0, y: 0 } },
      { id: 'a', name: 'B', type: 'y', position: { x: 1, y: 1 } },
    ],
  }],
];

for (const [label, input] of badCases) {
  try {
    GridMap.fromJSON(input);
    console.log(`❌ ${label}: expected throw, got success`);
  } catch (e) {
    console.log(`✓ ${label}:`, (e as Error).message);
  }
}