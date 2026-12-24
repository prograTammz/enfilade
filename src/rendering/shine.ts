import type { PlacedLamp, Shade } from '../home-builder/lamps.ts';
import { cross3, dot3, minus3, type Vec3 } from '../home-builder/surface.ts';
import type { Colour } from './sights.ts';
import { aimBeam, clothLight, shineAt } from './glow.ts';

export type FindShine = (eye: Vec3) => Colour;

interface Facet {
  readonly corners: readonly [Vec3, Vec3, Vec3];
  readonly middle: Vec3;
  readonly facing: Vec3;
  readonly light: Colour;
}

const TINY = 1e-9;

function hits(from: Vec3, way: Vec3, [a, b, c]: Facet['corners']): boolean {
  const [one, other] = [minus3(b, a), minus3(c, a)];
  const across = cross3(way, other);
  const scale = dot3(one, across);
  if (Math.abs(scale) < TINY) return false;
  const off = minus3(from, a);
  const u = dot3(off, across) / scale;
  const up = cross3(off, one);
  const [v, far] = [dot3(way, up) / scale, dot3(other, up) / scale];
  return u >= 0 && v >= 0 && u + v <= 1 && far > 0 && far < 1;
}

function listFacets({ positions, indices, material }: Shade, bulb: Vec3, colourOf: (material: string) => Colour): readonly Facet[] {
  const cornerAt = (corner: number): Vec3 => [positions[corner * 3]!, positions[corner * 3 + 1]!, positions[corner * 3 + 2]!];
  return Array.from({ length: indices.length / 3 }, (_, index): Facet => {
    const corners = [0, 1, 2].map((step) => cornerAt(indices[index * 3 + step]!)) as unknown as Facet['corners'];
    const middle = [0, 1, 2].map((axis) => (corners[0][axis]! + corners[1][axis]! + corners[2][axis]!) / 3) as unknown as Vec3;
    const wide = cross3(minus3(corners[1], corners[0]), minus3(corners[2], corners[0]));
    const area = Math.hypot(...wide) / 2;
    const outward = dot3(wide, minus3(middle, bulb)) < 0 ? -1 : 1;
    const facing = wide.map((part) => (part * outward) / (2 * area || 1)) as unknown as Vec3;
    const strength = clothLight(bulb, middle, facing) * area;
    return { corners, middle, facing, light: colourOf(material).map((part) => part * strength) as unknown as Colour };
  });
}

export function findShine({ lamp: { beam, length }, at, radius, shades }: PlacedLamp, colourOf: (material: string) => Colour): FindShine {
  const evenly = (part: number): Colour => [part, part, part];
  const downward = (eye: Vec3): readonly [far: number, down: number] => {
    const far = Math.hypot(...minus3(eye, at));
    return [far, (at[1] - eye[1]) / far];
  };
  if (beam !== undefined) {
    const { depth, share } = aimBeam(beam);
    return (eye) => {
      const [far, down] = downward(eye);
      return evenly(down > 0 ? shineAt(depth, Math.acos(Math.min(down, 1))) / (share * far ** 2) : 0);
    };
  }
  if (length !== undefined) return (eye) => {
    const [far, down] = downward(eye);
    return evenly(Math.max(down, 0) / (Math.PI * far ** 2));
  };
  const facets = shades.flatMap((shade) => listFacets(shade, at, colourOf));
  const spots = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]].map((off) => at.map((part, axis) => part + off[axis]! * radius * 0.7) as unknown as Vec3);
  return (eye) => {
    const seen = spots.filter((spot) => !facets.some(({ corners }) => hits(spot, minus3(eye, spot), corners))).length / spots.length;
    const bare = seen / (4 * Math.PI * Math.hypot(...minus3(eye, at)) ** 2);
    return facets.reduce((sum: Colour, { middle, facing, light }): Colour => {
      const way = minus3(eye, middle);
      const far = Math.hypot(...way);
      const share = Math.max(dot3(way, facing), 0) / far ** 3;
      return [sum[0] + light[0] * share, sum[1] + light[1] * share, sum[2] + light[2] * share];
    }, evenly(bare));
  };
}
