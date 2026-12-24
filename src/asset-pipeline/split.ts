import { lengthOf } from '../scene-contract/length.ts';

export interface Split {
  readonly indices: readonly number[];
  readonly parents: readonly (readonly [number, number])[];
}

export function splitLongEdges(positions: ArrayLike<number>, indices: ArrayLike<number>, longest: number): Split {
  const places = Array.from(positions);
  const parents: (readonly [number, number])[] = [];
  let triangles = Array.from(indices);
  for (;;) {
    const middles = new Map<string, number>();
    const middleOf = (a: number, b: number): number | null => {
      const [low, high] = a < b ? [a, b] : [b, a];
      const key = `${low},${high}`;
      const known = middles.get(key);
      if (known !== undefined) return known;
      if (lengthOf(places[a * 3]! - places[b * 3]!, places[a * 3 + 1]! - places[b * 3 + 1]!, places[a * 3 + 2]! - places[b * 3 + 2]!) <= longest) return null;
      const middle = places.length / 3;
      for (let axis = 0; axis < 3; axis += 1) places.push((places[low * 3 + axis]! + places[high * 3 + axis]!) / 2);
      parents.push([low, high]);
      middles.set(key, middle);
      return middle;
    };
    const next: number[] = [];
    for (let first = 0; first < triangles.length; first += 3) {
      const corners = [0, 1, 2].map((step) => triangles[first + step]!) as [number, number, number];
      const cut = corners.map((corner, side) => middleOf(corner, corners[(side + 1) % 3]!)) as [number | null, number | null, number | null];
      const count = cut.filter((middle) => middle !== null).length;
      const turn = count === 1 ? cut.findIndex((middle) => middle !== null) : count === 2 ? (cut.findIndex((middle) => middle === null) + 1) % 3 : 0;
      const [a, b, c] = [0, 1, 2].map((step) => corners[(turn + step) % 3]!) as [number, number, number];
      const [ab, bc, ca] = [0, 1, 2].map((step) => cut[(turn + step) % 3]!) as [number, number, number];
      if (count === 0) next.push(a, b, c);
      if (count === 1) next.push(a, ab, c, ab, b, c);
      if (count === 2) next.push(ab, b, bc, a, ab, c, ab, bc, c);
      if (count === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    triangles = next;
    if (middles.size === 0) return { indices: triangles, parents };
  }
}
