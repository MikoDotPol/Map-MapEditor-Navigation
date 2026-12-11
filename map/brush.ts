export type Brush =
  | { kind: 'single' }
  | { kind: 'square'; radius: number };

export const singleBrush: Brush = { kind: 'single' };
export const squareBrush = (radius: number): Brush => ({ kind: 'square', radius });