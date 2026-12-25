export type Point = readonly [x: number, z: number];

export interface Skirting {
  readonly height?: number;
  readonly material?: string;
}

export interface Fittings {
  readonly material?: string;
}

export interface Casing {
  readonly width?: number;
  readonly material?: string;
}

export interface WindowFrame {
  readonly panes?: number;
  readonly material?: string;
}

export interface Room {
  readonly id: string;
  readonly outline: readonly Point[];
  readonly height: number;
  readonly floor: string;
  readonly walls?: string;
  readonly ceiling?: string;
  readonly skirting?: Skirting | null;
  readonly fittings?: Fittings | null;
}

export interface Texture {
  readonly folder: string;
  readonly covers: number;
}

export interface Tiles {
  readonly across: number;
  readonly up: number;
  readonly joint: number;
}

export interface Material {
  readonly id: string;
  readonly colour: string;
  readonly roughness: number;
  readonly metal?: boolean;
  readonly texture?: Texture;
  readonly wear?: number;
  readonly tiles?: Tiles;
}

export interface Sun {
  readonly compass: number;
  readonly height: number;
}

export interface Sky {
  readonly picture: string;
  readonly sunAt: number;
}

export interface Time {
  readonly id: string;
  readonly sun?: Sun | null;
  readonly sky?: Sky | null;
  readonly on?: readonly string[];
}

export interface Lamp {
  readonly id: string;
  readonly item?: string;
  readonly room?: string;
  readonly at?: Point;
  readonly height?: number;
  readonly lumens: number;
  readonly kelvin: number;
  readonly switch?: string;
  readonly length?: number;
  readonly turn?: number;
  readonly beam?: number;
}

interface Cut {
  readonly id: string;
  readonly wall: readonly [room: string, side: number];
  readonly at: number;
  readonly width: number;
  readonly height: number;
}

export interface Window extends Cut {
  readonly kind: 'window';
  readonly sill: number;
  readonly frame?: WindowFrame | null;
}

export interface Door extends Cut {
  readonly kind: 'door';
  readonly hinge: 'start' | 'end';
  readonly swing: 'in' | 'out';
  readonly gap?: number;
  readonly casing?: Casing | null;
}

export interface Passage extends Cut {
  readonly kind: 'passage';
  readonly casing?: Casing | null;
}

export type Opening = Window | Door | Passage;

export interface Rug {
  readonly kind: 'rug';
  readonly width: number;
  readonly depth: number;
  readonly thickness: number;
  readonly material: string;
}

export interface Throw {
  readonly kind: 'throw';
  readonly width: number;
  readonly depth: number;
  readonly material: string;
}

export interface Closing {
  readonly to: number;
  readonly stays: 'left' | 'right';
  readonly lets: number;
}

export interface Curtain {
  readonly kind: 'curtain';
  readonly width: number;
  readonly height: number;
  readonly material: string;
  readonly rail: string;
  readonly closes?: Closing;
}

export interface Books {
  readonly kind: 'books';
  readonly width: number;
  readonly depth: number;
  readonly material: string;
  readonly paper: string;
  readonly colours?: readonly string[];
}

export interface BookPile {
  readonly kind: 'book-pile';
  readonly count: number;
  readonly material: string;
  readonly paper: string;
  readonly colours?: readonly string[];
}

export interface Basin {
  readonly kind: 'basin';
  readonly width: number;
  readonly depth: number;
  readonly tall: number;
  readonly material: string;
  readonly cabinet: string;
  readonly metal: string;
}

export interface Tap {
  readonly kind: 'tap';
  readonly tall: number;
  readonly reach: number;
  readonly material: string;
}

export interface Toilet {
  readonly kind: 'toilet';
  readonly width: number;
  readonly depth: number;
  readonly tall: number;
  readonly material: string;
  readonly metal: string;
}

export interface Shower {
  readonly kind: 'shower';
  readonly tall: number;
  readonly reach: number;
  readonly material: string;
}

export interface ShowerScreen {
  readonly kind: 'shower-screen';
  readonly width: number;
  readonly tall: number;
  readonly material: string;
  readonly metal: string;
}

export interface GlassTable {
  readonly kind: 'glass-table';
  readonly width: number;
  readonly depth: number;
  readonly tall: number;
  readonly material: string;
  readonly frame: string;
}

export interface FloorLamp {
  readonly kind: 'floor-lamp';
  readonly tall: number;
  readonly wide: number;
  readonly material: string;
  readonly shade: string;
}

export interface Mirror {
  readonly kind: 'mirror';
  readonly width: number;
  readonly tall: number;
  readonly material: string;
  readonly frame: string;
}

export interface CabinetUnit {
  readonly width: number;
  readonly doors?: number;
  readonly hinge?: 'left' | 'right';
  readonly drawers?: readonly number[];
  readonly opens?: 'out' | 'down';
  readonly gap?: boolean;
  readonly style?: FrontStyle;
  readonly shelves?: number;
}

export type FrontStyle = 'flat' | 'framed' | 'slatted';

export interface Cabinets {
  readonly kind: 'cabinets';
  readonly depth: number;
  readonly tall: number;
  readonly foot?: number;
  readonly style: FrontStyle;
  readonly material: string;
  readonly panel?: string;
  readonly inside: string;
  readonly handle: string;
  readonly plinth?: string;
  readonly units: readonly CabinetUnit[];
}

export interface BoardHole {
  readonly at: Point;
  readonly width: number;
  readonly depth: number;
}

export interface Board {
  readonly kind: 'board';
  readonly width: number;
  readonly depth: number;
  readonly tall: number;
  readonly material: string;
  readonly holes?: readonly BoardHole[];
}

export type Made = Rug | Throw | Curtain | Books | BookPile | Basin | Tap | Toilet | Shower | ShowerScreen | GlassTable | FloorLamp | Mirror | Cabinets | Board;

export interface Item {
  readonly id: string;
  readonly model?: string;
  readonly make?: Made;
  readonly room: string;
  readonly at: Point;
  readonly turn: number;
  readonly on?: string;
  readonly height?: number;
}

export interface Home {
  readonly format: 1;
  readonly rooms: readonly Room[];
  readonly openings: readonly Opening[];
  readonly items: readonly Item[];
  readonly materials: readonly Material[];
  readonly times: readonly Time[];
  readonly lamps: readonly Lamp[];
}

export interface Problem {
  readonly item: string;
  readonly problem: string;
  readonly fix: string;
}

export const THINNEST_WALL = 0.05;
export const OUTER_WALL = 0.3;
export const THICKEST_WALL = 0.6;

export const USUAL_TIME = 'day';
export const USUAL_SUN: Sun = { compass: 225, height: 35 };
export const PLASTER = 'plaster';
export const TRIM = 'trim';
export const GLASS = 'glass';
export const USUAL_WEAR = 0.3;

export const OWN_MATERIALS: readonly Material[] = [
  { id: PLASTER, colour: '#f1eee8', roughness: 0.9 },
  { id: TRIM, colour: '#ebe7de', roughness: 0.45 },
  { id: GLASS, colour: '#ffffff', roughness: 0.02 },
  { id: 'door', colour: '#e4dfd4', roughness: 0.5 },
  { id: 'metal', colour: '#a4a5a8', roughness: 0.35, metal: true },
];
