# Map + Navigation MVP

Карта помещения с редактором и построением маршрута (A\*, 4 направления).

## Что умеет

- **Публичная карта** — просмотр, пан/зум, клик S/G строит маршрут.
- **Админка** — редактор: стены, cost-зоны, POI, undo/redo, resize, import/export JSON.

## Стек

TypeScript (strict, ESM), Canvas 2D, Vite, tsx. Без фреймворков в логике.

## Запуск

```bash
npm install
npm run dev
```

- Публичка: http://localhost:5173/
- Админка: http://localhost:5173/admin.html

## Скрипты

| Команда | Что делает |
|---|---|
| `npm run dev` | Vite dev-server |
| `npm run build` | прод-сборка в `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run demo` | смоук-тест `GridMap` |
| `npm run path` | сценарии A\* |
| `npm run edit` | сценарии редактора |

## Структура

```
map/       — доменная логика (GridMap, A*, Editor) — без DOM
render/    — Canvas-рендер, Viewport, MapView
web/       — entrypoints (viewer / admin)
public/    — map.json (данные карты)
```

## Формат карты

JSON (`MapData`), см. `map/types.ts`. Карта = данные, а не код: админ редактирует → Export → `public/map.json`.
