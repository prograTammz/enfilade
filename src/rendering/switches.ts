import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { Home } from '../scene-contract/home.ts';
import { groupLamps, type LampGroup } from '../scene-contract/lamps.ts';
import type { Colour } from './eye.ts';
import { findLampColour } from './lamp-colour.ts';

export interface LitGroup {
  readonly group: LampGroup;
  readonly rooms: readonly string[];
  readonly strength: THREE.UniformNode<'vec3', THREE.Vector3>;
}

export interface Switches {
  readonly groups: readonly LitGroup[];
  turn(on: ReadonlySet<string>): void;
}

const BAKED_LUMENS = 1000;

export function findStrength({ lumens, kelvin }: Pick<LampGroup, 'lumens' | 'kelvin'>): Colour {
  return findLampColour(kelvin).map((part) => (part * lumens) / BAKED_LUMENS) as unknown as Colour;
}

export function createSwitches({ lamps, items }: Pick<Home, 'lamps' | 'items'>, on: ReadonlySet<string>): Switches {
  const groups = groupLamps(lamps).map((group): LitGroup => ({
    group,
    rooms: [...new Set(group.lamps.map(({ room, item }) => room ?? items.find(({ id }) => id === item)!.room))],
    strength: uniform(new THREE.Vector3()),
  }));
  const turn: Switches['turn'] = (wanted) => {
    for (const { group, strength } of groups) strength.value.set(...(wanted.has(group.switch) ? findStrength(group) : ([0, 0, 0] as const)));
  };
  turn(on);
  return { groups, turn };
}
