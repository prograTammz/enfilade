import type { Cabinets, CabinetUnit, Problem } from './home.ts';

export const USUAL_FOOT = 0;

const NEARLY = 0.0015;
const NARROWEST_PAIR = 0.3;

const inCentimetres = (metres: number): string => `${Number((metres * 100).toFixed(1))} cm`;

export const frontHeightOf = ({ tall, foot = USUAL_FOOT }: Cabinets): number => tall - foot;
export const widthOf = ({ units }: Cabinets): number => units.reduce((sum, { width }) => sum + width, 0);

function checkUnit(unit: CabinetUnit, high: number): Omit<Problem, 'item'> | null {
  const { width, doors, hinge, drawers, opens, gap } = unit;
  const kinds = Object.entries({ doors, drawers, opens, gap: gap || undefined }).filter(([, value]) => value !== undefined).map(([name]) => `"${name}"`);
  if (kinds.length > 1) return { problem: `It has ${kinds.join(' and ')}.`, fix: 'Keep one of them. Split it into two cabinets if it needs both.' };
  if (doors === 1 && hinge === undefined) return { problem: 'Nobody knows where the hinges of its door are.', fix: 'Add "hinge": "left" or "right", seen from the front.' };
  if (doors === 2 && width < NARROWEST_PAIR) return { problem: `It is ${inCentimetres(width)} wide, which is too narrow for two doors.`, fix: `Use "doors": 1, or make it at least ${inCentimetres(NARROWEST_PAIR)} wide.` };
  if (!drawers) return null;
  const total = drawers.reduce((sum, height) => sum + height, 0);
  const over = total - high;
  if (Math.abs(over) <= NEARLY) return null;
  return { problem: `Its drawers are ${inCentimetres(total)} high together, which is ${inCentimetres(Math.abs(over))} ${over > 0 ? 'more' : 'less'} than the ${inCentimetres(high)} of its front.`, fix: `Make the last drawer ${inCentimetres(Math.max(drawers.at(-1)! - over, 0))} high, or change the others.` };
}

export function findCabinetProblems(item: string, cabinets: Cabinets): readonly Problem[] {
  const { foot, plinth, units } = cabinets;
  const high = frontHeightOf(cabinets);
  if (high < 0.08) return [{ item, problem: `Its fronts would be ${inCentimetres(high)} high.`, fix: 'Make "tall" larger or "foot" smaller.' }];
  if (foot !== undefined && plinth === undefined) return [{ item, problem: 'It stands on a "foot", but nobody knows what the plinth is made of.', fix: 'Add "plinth": the "id" of one of the "materials".' }];
  return units.flatMap((unit, index) => {
    const found = checkUnit(unit, high);
    return found ? [{ item, problem: `In "units", number ${index + 1}: ${found.problem}`, fix: found.fix }] : [];
  });
}
