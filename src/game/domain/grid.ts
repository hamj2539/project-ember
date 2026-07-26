import {
  GAME_WIDTH,
  HUD_HEIGHT,
  TILE_SIZE,
  WORLD_COLUMNS,
  WORLD_ROWS,
  WORLD_VIEWPORT_HEIGHT,
} from "../constants";

export interface GridCoordinate {
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Viewport {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const EXPLORATION_VIEWPORT: Readonly<Viewport> = {
  x: 0,
  y: HUD_HEIGHT,
  width: GAME_WIDTH,
  height: WORLD_VIEWPORT_HEIGHT,
};

export function isGridCoordinateInBounds(
  coordinate: GridCoordinate,
  columns = WORLD_COLUMNS,
  rows = WORLD_ROWS,
): boolean {
  return (
    Number.isInteger(coordinate.x) &&
    Number.isInteger(coordinate.y) &&
    coordinate.x >= 0 &&
    coordinate.y >= 0 &&
    coordinate.x < columns &&
    coordinate.y < rows
  );
}

export function gridToWorldCenter(coordinate: GridCoordinate): Point {
  return {
    x: coordinate.x * TILE_SIZE + TILE_SIZE / 2,
    y: coordinate.y * TILE_SIZE + TILE_SIZE / 2,
  };
}

export function worldToGrid(point: Point): GridCoordinate {
  return {
    x: Math.floor(point.x / TILE_SIZE),
    y: Math.floor(point.y / TILE_SIZE),
  };
}

export function isPointInsideViewport(point: Point, viewport: Viewport): boolean {
  return (
    point.x >= viewport.x &&
    point.y >= viewport.y &&
    point.x < viewport.x + viewport.width &&
    point.y < viewport.y + viewport.height
  );
}

export function screenToGrid(
  screenPoint: Point,
  cameraScroll: Point,
  viewport: Viewport = EXPLORATION_VIEWPORT,
): GridCoordinate | null {
  if (!isPointInsideViewport(screenPoint, viewport)) {
    return null;
  }

  return worldToGrid({
    x: screenPoint.x - viewport.x + cameraScroll.x,
    y: screenPoint.y - viewport.y + cameraScroll.y,
  });
}

export function isWalkablePlaceholderTile(coordinate: GridCoordinate): boolean {
  if (!isGridCoordinateInBounds(coordinate)) {
    return false;
  }

  const isBorder =
    coordinate.x === 0 ||
    coordinate.y === 0 ||
    coordinate.x === WORLD_COLUMNS - 1 ||
    coordinate.y === WORLD_ROWS - 1;
  const isRockCluster =
    (coordinate.x === 4 && coordinate.y >= 5 && coordinate.y <= 9) ||
    (coordinate.y === 14 && coordinate.x >= 8 && coordinate.x <= 12) ||
    (coordinate.x + coordinate.y) % 17 === 0;

  return !isBorder && !isRockCluster;
}
