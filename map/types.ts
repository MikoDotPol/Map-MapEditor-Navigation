export interface Point {
    x: number;
    y: number;
}

export interface Cell {
    walkable: boolean;
    cost: number;
}

export interface PoI {
    id: string;
    name: string;
    type: string;
    position: Point;
}

export interface MapData {
    version: 1;
    width: number;
    height: number;
    cells: Cell[][];
    pois: PoI[];
}
