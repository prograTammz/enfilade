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
  turn(on: ReadonlySet<string>, isSlow?: boolean): void;
  fade(gone: number): void;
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
  const changes = groups.map(({ group, strength }) => ({ group, strength, isOn: false, from: new THREE.Vector3(), to: new THREE.Vector3() }));
  const turn: Switches['turn'] = (wanted, isSlow = false) => {
    for (const change of changes) {
      const { group, strength, from, to } = change;
      const isOn = wanted.has(group.switch);
      if (isSlow) from.copy(strength.value);
      if (isOn === change.isOn) continue;
      change.isOn = isOn;
      to.set(...(isOn ? findStrength(group) : ([0, 0, 0] as const)));
      if (!isSlow) strength.value.copy(from.copy(to));
    }
  };
  turn(on);
  return {
    groups,
    turn,
    fade(gone) {
      for (const { strength, from, to } of changes) strength.value.lerpVectors(from, to, gone);
    },
  };
}
