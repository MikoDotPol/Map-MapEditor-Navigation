import { GridMap } from '../map/GridMap.js';
import { Editor } from '../map/Editor.js';
import { Viewport } from '../render/Viewport.js';
import { CanvasRenderer } from '../render/CanvasRenderer.js';
import { MapView, type Mode } from '../render/MapView.js';

const canvas = document.getElementById('map') as HTMLCanvasElement;
const toolbar = document.getElementById('toolbar') as HTMLDivElement;
const status = document.getElementById('status') as HTMLDivElement;

async function loadInitialMap(): Promise<GridMap> {
  try {
    const res = await fetch('/map.json', { cache: 'no-cache' });
    if (res.ok) return GridMap.fromJSON(await res.json());
  } catch {
    // ignore — fallback ниже
  }
  // fallback: пустая карта с рамкой
  const map = GridMap.create(30, 20);
  for (let x = 0; x < map.width; x++) {
    map.setCell({ x, y: 0 }, { walkable: false, cost: 1 });
    map.setCell({ x, y: map.height - 1 }, { walkable: false, cost: 1 });
  }
  for (let y = 0; y < map.height; y++) {
    map.setCell({ x: 0, y }, { walkable: false, cost: 1 });
    map.setCell({ x: map.width - 1, y }, { walkable: false, cost: 1 });
  }
  return map;
}

async function main(): Promise<void> {
  const map = await loadInitialMap();
  const editor = new Editor(map);
  const viewport = new Viewport({ initialScale: 32 });
  const renderer = new CanvasRenderer(canvas);
  const view = new MapView(canvas, map, editor, viewport, renderer);
  view.attach();

  requestAnimationFrame(() => {
    const rect = canvas.getBoundingClientRect();
    viewport.fitToMap(map.width, map.height, rect.width, rect.height, 40);
    view.render();
    updateUI();
  });

  view.onStateChange = () => updateUI();

  function setMode(mode: Mode): void {
    view.mode = mode;
    view.render();
    updateUI();
  }

  function updateUI(): void {
    for (const btn of toolbar.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === view.mode);
    }
    for (const btn of toolbar.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
      btn.classList.toggle('active', btn.dataset.tool === view.editTool.kind);
      btn.disabled = view.mode !== 'edit';
    }
    (document.getElementById('undo') as HTMLButtonElement).disabled = !editor.canUndo();
    (document.getElementById('redo') as HTMLButtonElement).disabled = !editor.canRedo();
    (document.getElementById('edit-controls') as HTMLElement).style.opacity =
      view.mode === 'edit' ? '1' : '0.5';
    (document.getElementById('route-controls') as HTMLElement).style.opacity =
      view.mode === 'route' ? '1' : '0.5';
    canvas.style.cursor = view.mode === 'view' ? 'grab' : 'crosshair';

    const parts = [`mode: ${view.mode}`];
    if (view.mode === 'edit') parts.push(`tool: ${view.editTool.kind}`);
    if (view.mode === 'route') {
      parts.push(`start: ${view.start ? `(${view.start.x},${view.start.y})` : '—'}`);
      parts.push(`goal: ${view.goal ? `(${view.goal.x},${view.goal.y})` : '—'}`);
      parts.push(`path: ${view.path ? `${view.path.length} cells` : '—'}`);
    }
    if (view.hover) parts.push(`hover: (${view.hover.x},${view.hover.y})`);
    parts.push(`zoom: ${viewport.scale.toFixed(1)}px/cell`);
    status.textContent = parts.join(' · ');
  }

  // ---------- Import / Export ----------

  function exportMap(): void {
    const data = map.toJSON();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'map.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importMap(file: File): Promise<void> {
    try {
      const text = await file.text();
      const incoming = GridMap.fromJSON(JSON.parse(text));
      // Заменяем содержимое текущей карты по клеткам и POI.
      // (Editor.history при этом не трогаем — импорт глобальнее undo.)
      map.forEachCell((_cell, p) => {
        map.setCell(p, incoming.getCell(p));
      });
      for (const poi of [...map.pois]) map.removePoI(poi.id);
      for (const poi of incoming.pois) map.addPoI(poi);
      view.recomputePath();
      view.render();
      updateUI();
    } catch (e) {
      alert(`Ошибка импорта: ${(e as Error).message}`);
    }
  }

  function countNonDefaultCellsOutside(map: GridMap, newW: number, newH: number): number {
  let count = 0;
  map.forEachCell((cell, p) => {
    if (p.x < newW && p.y < newH) return;
    if (!cell.walkable || cell.cost !== 1) count++;
  });
  return count;
}

function applyResize(): void {
  const wInput = document.getElementById('map-width') as HTMLInputElement;
  const hInput = document.getElementById('map-height') as HTMLInputElement;
  const w = parseInt(wInput.value, 10);
  const h = parseInt(hInput.value, 10);

  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    alert('Некорректные размеры');
    return;
  }
  if (w === map.width && h === map.height) return;

  // Собираем список потерь
  const issues: string[] = [];
  const shrinking = w < map.width || h < map.height;
  if (shrinking) {
    const lostCells = countNonDefaultCellsOutside(map, w, h);
    if (lostCells > 0) issues.push(`${lostCells} клеток (стены/cost)`);
    const lostPOIs = map.pois.filter(
      (p) => p.position.x >= w || p.position.y >= h,
    ).length;
    if (lostPOIs > 0) issues.push(`${lostPOIs} POI`);
  }
  if (editor.canUndo() || editor.canRedo()) issues.push('история undo');

  if (issues.length > 0) {
    const ok = confirm(
      `При изменении размера будет потеряно: ${issues.join(', ')}. Продолжить?`,
    );
    if (!ok) return;
  }

  const { removedPOIs } = map.resize(w, h);
  editor.resetHistory();

  // Сбросить start/goal, если они вышли за границы
  if (view.start && !map.inBounds(view.start)) view.start = null;
  if (view.goal && !map.inBounds(view.goal)) view.goal = null;
  view.recomputePath();

  // Вписать новую карту в canvas
  const rect = canvas.getBoundingClientRect();
  viewport.fitToMap(map.width, map.height, rect.width, rect.height, 40);
  view.render();
  updateUI();

  if (removedPOIs.length > 0) {
    console.log('Удалены POI:', removedPOIs.map((p) => p.id));
  }
}

  // ---------- UI ----------

  toolbar.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLButtonElement)) return;

    if (target.dataset.mode) {
      setMode(target.dataset.mode as Mode);
      return;
    }
    if (target.dataset.tool) {
      const kind = target.dataset.tool;
      if (kind === 'wall') view.editTool = { kind: 'wall' };
      else if (kind === 'erase') view.editTool = { kind: 'erase' };
      else if (kind === 'cost') {
        const value = Number((document.getElementById('cost-value') as HTMLInputElement).value) || 3;
        view.editTool = { kind: 'cost', value };
      } else if (kind === 'poi') {
        view.editTool = { kind: 'poi', poiType: 'custom', poiName: 'POI' };
      }
      updateUI();
      return;
    }
    if (target.id === 'undo') { editor.undo(); return; }
    if (target.id === 'redo') { editor.redo(); return; }
    if (target.id === 'clear') { editor.clear(); return; }
    if (target.id === 'clear-route') { view.clearRoute(); return; }
    if (target.id === 'fit') {
      const rect = canvas.getBoundingClientRect();
      viewport.fitToMap(map.width, map.height, rect.width, rect.height, 40);
      view.render();
      updateUI();
      return;
    }
    if (target.id === 'resize') { applyResize(); return; }
    if (target.id === 'export') { exportMap(); return; }
    if (target.id === 'import') {
      (document.getElementById('import-file') as HTMLInputElement).click();
      return;
    }
  });

  (document.getElementById('cost-value') as HTMLInputElement).addEventListener('input', () => {
    if (view.editTool.kind === 'cost') {
      const value = Number((document.getElementById('cost-value') as HTMLInputElement).value) || 3;
      view.editTool = { kind: 'cost', value };
    }
  });

  (document.getElementById('import-file') as HTMLInputElement).addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) await importMap(file);
    input.value = '';
  });
  
  (document.getElementById('map-width') as HTMLInputElement).value = String(map.width);
  (document.getElementById('map-height') as HTMLInputElement).value = String(map.height);

  setMode('view');
}

main();