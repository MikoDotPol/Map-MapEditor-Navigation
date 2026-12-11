import { GridMap } from './GridMap.js';
import { Editor, singleBrush, squareBrush } from './Editor.js';
import { renderMap } from './render.js';

const map = GridMap.create(12, 8);
const editor = new Editor(map);

const show = (label: string): void => {
  console.log(`\n--- ${label} ---`);
  console.log(renderMap(map));
  console.log(
    `undo=${editor.canUndo()} redo=${editor.canRedo()}`,
  );
};

// 1. Кисть 3×3 — стена
editor.paintWall({ x: 5, y: 4 }, squareBrush(1));
show('paintWall 3x3 at (5,4)');

// 2. Undo
editor.undo();
show('undo');

// 3. Redo
editor.redo();
show('redo');

// 4. Multi-cell stroke: горизонтальная линия из 5 клеток, одна запись в истории
editor.beginStroke();
for (let x = 0; x < 5; x++) editor.paintWall({ x, y: 0 }, singleBrush);
editor.endStroke('hline');
show('stroke: wall row 0..4 at y=0');

// 5. Undo — вся линия уходит одним действием
editor.undo();
show('undo stroke (whole line)');

// 6. Дорогая зона 2×3
editor.beginStroke();
for (let y = 2; y <= 3; y++) {
  for (let x = 7; x <= 8; x++) editor.paintCost({ x, y }, 5, singleBrush);
}
editor.endStroke('cost-zone');
show('cost=5 in 2x3');

// 7. POI
editor.placePoI({
  id: 'exit1',
  name: 'Выход',
  type: 'exit',
  position: { x: 11, y: 7 },
});
show('placePOI exit1');

// 8. POI в той же клетке — заменит старый
editor.placePoI({
  id: 'wc1',
  name: 'Туалет',
  type: 'wc',
  position: { x: 11, y: 7 },
});
show('replace POI in same cell');

// 9. Undo замены — вернётся старый POI
editor.undo();
show('undo POI replace');

// 10. clear
editor.clear();
show('clear');

// 11. Undo clear
editor.undo();
show('undo clear');

// 12. Кисть выходит за границы — не падает
editor.paintWall({ x: 0, y: 0 }, squareBrush(2));
show('brush at corner (clipped)');