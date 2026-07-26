import type { GridCoordinate } from "./grid";

export interface GridBounds {
  columns: number;
  rows: number;
}

export type Walkability = (coordinate: GridCoordinate) => boolean;

const DIRECTIONS: readonly GridCoordinate[] = [
  { x: 0, y: -1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
];

function key(coordinate: GridCoordinate): string {
  return `${coordinate.x},${coordinate.y}`;
}

function manhattan(a: GridCoordinate, b: GridCoordinate): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function isInside(coordinate: GridCoordinate, bounds: GridBounds): boolean {
  return (
    coordinate.x >= 0 &&
    coordinate.y >= 0 &&
    coordinate.x < bounds.columns &&
    coordinate.y < bounds.rows
  );
}

function reconstructPath(
  end: GridCoordinate,
  cameFrom: ReadonlyMap<string, GridCoordinate>,
): GridCoordinate[] {
  const path = [end];
  let cursor = end;
  while (cameFrom.has(key(cursor))) {
    cursor = cameFrom.get(key(cursor))!;
    path.push(cursor);
  }
  return path.reverse();
}

export function findPath(
  start: GridCoordinate,
  goal: GridCoordinate,
  isWalkable: Walkability,
  bounds: GridBounds,
): GridCoordinate[] | null {
  if (!isInside(start, bounds) || !isInside(goal, bounds) || !isWalkable(goal)) {
    return null;
  }
  if (start.x === goal.x && start.y === goal.y) {
    return [{ ...start }];
  }

  const open: GridCoordinate[] = [{ ...start }];
  const cameFrom = new Map<string, GridCoordinate>();
  const gScore = new Map<string, number>([[key(start), 0]]);
  const closed = new Set<string>();

  while (open.length > 0) {
    open.sort((a, b) => {
      const scoreDifference =
        (gScore.get(key(a)) ?? Infinity) +
        manhattan(a, goal) -
        ((gScore.get(key(b)) ?? Infinity) + manhattan(b, goal));
      return scoreDifference || a.y - b.y || a.x - b.x;
    });
    const current = open.shift()!;
    const currentKey = key(current);
    if (closed.has(currentKey)) {
      continue;
    }
    if (current.x === goal.x && current.y === goal.y) {
      return reconstructPath(current, cameFrom);
    }
    closed.add(currentKey);

    for (const direction of DIRECTIONS) {
      const neighbor = {
        x: current.x + direction.x,
        y: current.y + direction.y,
      };
      const neighborKey = key(neighbor);
      if (!isInside(neighbor, bounds) || !isWalkable(neighbor) || closed.has(neighborKey)) {
        continue;
      }
      const tentativeScore = (gScore.get(currentKey) ?? Infinity) + 1;
      if (tentativeScore >= (gScore.get(neighborKey) ?? Infinity)) {
        continue;
      }
      cameFrom.set(neighborKey, current);
      gScore.set(neighborKey, tentativeScore);
      open.push(neighbor);
    }
  }

  return null;
}

export function findPathToTarget(
  start: GridCoordinate,
  target: GridCoordinate,
  isWalkable: Walkability,
  bounds: GridBounds,
): GridCoordinate[] | null {
  if (isWalkable(target)) {
    return findPath(start, target, isWalkable, bounds);
  }

  const candidates = DIRECTIONS.map((direction) => ({
    x: target.x + direction.x,
    y: target.y + direction.y,
  }))
    .filter((coordinate) => isInside(coordinate, bounds) && isWalkable(coordinate))
    .map((coordinate) => ({
      coordinate,
      path: findPath(start, coordinate, isWalkable, bounds),
    }))
    .filter(
      (
        candidate,
      ): candidate is { coordinate: GridCoordinate; path: GridCoordinate[] } =>
        candidate.path !== null,
    )
    .sort(
      (a, b) =>
        a.path.length - b.path.length ||
        a.coordinate.y - b.coordinate.y ||
        a.coordinate.x - b.coordinate.x,
    );

  return candidates[0]?.path ?? null;
}
