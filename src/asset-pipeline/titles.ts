import type { Random } from '../home-builder/seeded.ts';

const QUALITIES = 'QUIET NORTHERN LAST LONG HIDDEN SECOND EMPTY BRIGHT SLOW DISTANT SMALL OPEN SILENT OLD WINTER PAPER SALT COPPER BORROWED UNFINISHED'.split(' ');
const THINGS = 'HARBOUR GARDEN RIVER LETTER HOUSE ISLAND ORCHARD WINDOW MAP SEASON FIELD BRIDGE LANTERN TIDE FOREST STATION ROOM SHORE KITCHEN CLOCK VALLEY MIRROR ROAD ATLAS'.split(' ');
const MATTERS = 'STONE LIGHT WATER BREAD COLOUR SILENCE WEATHER MEMORY FORM TIME IRON WOOD GLASS SLEEP DISTANCE MUSIC'.split(' ');
const NAMES = 'HALVORSEN OKAFOR LINDQVIST MARCHETTI DUARTE NOVAK ASHBY TANAKA BRANDT ELMASRY WHITLOCK PEREIRA KOVACS SORENSEN ABELARD FENWICK MORI CASTELLANOS VANCE IBARRA'.split(' ');
const INITIALS = 'ABCDEFGHJKLMNPRSTVW';

const pick = <T>(random: Random, choices: ArrayLike<T>): T => choices[Math.floor(random() * choices.length)]!;

export function inventTitle(random: Random): string {
  const style = random();
  if (style < 0.35) return `THE ${pick(random, QUALITIES)} ${pick(random, THINGS)}`;
  if (style < 0.6) {
    const first = pick(random, MATTERS);
    return `${first} AND ${pick(random, MATTERS.filter((matter) => matter !== first))}`;
  }
  if (style < 0.75) {
    const thing = pick(random, THINGS);
    return `${/^[AEIOU]/.test(thing) ? 'AN' : 'A'} ${thing} OF ${pick(random, MATTERS)}`;
  }
  if (style < 0.9) return `${pick(random, QUALITIES)} ${pick(random, MATTERS)}`;
  return `ON ${pick(random, MATTERS)}`;
}

export const inventAuthor = (random: Random): string => (random() < 0.4 ? `${pick(random, INITIALS)}. ` : '') + pick(random, NAMES);
