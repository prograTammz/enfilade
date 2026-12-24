import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { findHoles, type Hole } from '../home-builder/openings.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { countOpenEdges, reachOf, volumeOf } from './mesh-checks.ts';
import type { MadePart } from './made-shape.ts';
import { buildWindowFrame } from './window-frame.ts';

type Loose = Record<string, any>;

function windowWith(change: (window: Loose) => void = () => {}): Hole {
  const words = JSON.parse(readFileSync(new URL('../../homes/fixtures/plain/home.json', import.meta.url), 'utf8'));
  delete words.openings[0].frame;
  change(words.openings[0]);
  return findHoles(checkHome(JSON.stringify(words)).home!).find(({ opening }) => opening.kind === 'window')!;
}

const glassOf = (parts: readonly MadePart[]): readonly MadePart[] => parts.filter(({ look }) => look === 'glass');
const near = (reach: readonly [number, number]): readonly number[] => reach.map((metres) => Number(metres.toFixed(3)));

describe('a window frame', () => {
  test('fills the opening exactly and stays inside the wall, but for the sill', () => {
    const parts = buildWindowFrame(windowWith());
    expect(near(reachOf(parts, 0))).toEqual([1.5, 3.5]);
    expect(near(reachOf(parts, 1))).toEqual([0.9, 2.3]);
    expect(near(reachOf(parts, 2))).toEqual([-0.24, 0.025]);
  });

  test('has solid handles', () => {
    const handles = buildWindowFrame(windowWith()).filter(({ material }) => material === 'metal');
    expect(handles).toHaveLength(6);
    for (const handle of handles) {
      expect(countOpenEdges([handle])).toBe(0);
      expect(volumeOf(handle)).toBeGreaterThan(0);
    }
  });

  test('has a pane for every metre, or as many as the home asks for', () => {
    expect(glassOf(buildWindowFrame(windowWith()))).toHaveLength(2);
    expect(glassOf(buildWindowFrame(windowWith((window) => (window['width'] = 0.9))))).toHaveLength(1);
    expect(glassOf(buildWindowFrame(windowWith((window) => (window['frame'] = { panes: 4 }))))).toHaveLength(4);
  });

  test('lets most of the light in', () => {
    const area = glassOf(buildWindowFrame(windowWith())).reduce((sum, pane) => sum + (reachOf([pane], 0)[1] - reachOf([pane], 0)[0]) * (reachOf([pane], 1)[1] - reachOf([pane], 1)[0]), 0);
    expect(area / (2 * 1.4)).toBeGreaterThan(0.7);
  });

  test('is left out when the home says so, and is made of what it asks for', () => {
    expect(buildWindowFrame(windowWith((window) => (window['frame'] = null)))).toEqual([]);
    expect(new Set(buildWindowFrame(windowWith((window) => (window['frame'] = { material: 'oak' }))).map(({ material }) => material))).toEqual(new Set(['oak', 'glass', 'metal']));
  });
});
