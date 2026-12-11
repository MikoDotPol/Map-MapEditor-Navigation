import { GridMap } from '../map/GridMap.js';
import { Viewport } from '../render/Viewport.js';
import { CanvasRenderer } from '../render/CanvasRenderer.js';
import { MapView } from '../render/MapView.js';

const canvas = document.getElementById('map') as HTMLCanvasElement;
const toolbar = document.getElementById('toolbar') as HTMLDivElement;
const status = document.getElementById('status') as HTMLDivElement;
const errorBox = document.getElementById('error') as HTMLDivElement;

async function loadMap(): Promise<GridMap> {
  const res = await fetch('/map.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load map: HTTP ${res.status}`);
  return GridMap.fromJSON(await res.json());
}

async function main(): Promise<void> {
  let map: GridMap;
  try {
    map = await loadMap();
  } catch (e) {
    errorBox.hidden = false;
    errorBox.textContent = `Не удалось загрузить карту: ${(e as Error).message}`;
    return;
  }

  const viewport = new Viewport({ initialScale: 32 });
  const renderer = new CanvasRenderer(canvas);
  const view = new MapView(canvas, map, /* editor */ null, viewport, renderer);
  view.attach();
  view.mode = 'route';

  requestAnimationFrame(() => {
    const rect = canvas.getBoundingClientRect();
    viewport.fitToMap(map.width, map.height, rect.width, rect.height, 40);
    view.render();
    updateUI();
  });

  view.onStateChange = () => updateUI();

  function updateUI(): void {
    for (const btn of toolbar.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === view.mode);
    }
    canvas.style.cursor = view.mode === 'view' ? 'grab' : 'crosshair';
    const parts = [`mode: ${view.mode}`];
    if (view.mode === 'route') {
      parts.push(`start: ${view.start ? `(${view.start.x},${view.start.y})` : '—'}`);
      parts.push(`goal: ${view.goal ? `(${view.goal.x},${view.goal.y})` : '—'}`);
      parts.push(`path: ${view.path ? `${view.path.length} cells` : '—'}`);
    }
    if (view.hover) parts.push(`hover: (${view.hover.x},${view.hover.y})`);
    parts.push(`zoom: ${viewport.scale.toFixed(1)}px/cell`);
    status.textContent = parts.join(' · ');
  }

  toolbar.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLButtonElement)) return;
    if (target.dataset.mode) {
      const mode = target.dataset.mode as 'view' | 'route';
      if (mode === 'view' || mode === 'route') {
        view.mode = mode;
        view.render();
        updateUI();
      }
      return;
    }
    if (target.id === 'clear-route') { view.clearRoute(); return; }
    if (target.id === 'fit') {
      const rect = canvas.getBoundingClientRect();
      viewport.fitToMap(map.width, map.height, rect.width, rect.height, 40);
      view.render();
      updateUI();
    }
  });
}

main();