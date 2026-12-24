import { TRIM, type Casing, type Fittings, type Opening, type Room, type Skirting, type WindowFrame } from './home.ts';

export const USUAL_SKIRTING = { height: 0.08, material: TRIM };
export const USUAL_CASING = { width: 0.07, material: TRIM };
const WIDEST_PANE = 1;

export const skirtingOf = ({ skirting }: Room): Required<Skirting> | null => (skirting === null ? null : { ...USUAL_SKIRTING, ...skirting });

export const fittingsOf = ({ fittings }: Room): Required<Fittings> | null => (fittings === null ? null : { material: TRIM, ...fittings });

export function casingOf(opening: Opening): Required<Casing> | null {
  if (opening.kind === 'window' || opening.casing === null || (opening.kind === 'passage' && opening.casing === undefined)) return null;
  return { ...USUAL_CASING, ...opening.casing };
}

export function frameOf(opening: Opening): Required<WindowFrame> | null {
  if (opening.kind !== 'window' || opening.frame === null) return null;
  return { material: TRIM, panes: Math.ceil(opening.width / WIDEST_PANE - 1e-6), ...opening.frame };
}
