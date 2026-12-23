import { compareImages, type Image } from '../measure/images.ts';
import type { MoveResult } from './main.ts';

const OPTIONS = {
  a: 'A. Bake everything, spread over frames',
  'a-shipped': 'A, the way three.js does it',
  b: 'B. Bake the building only',
  c: 'C. Live light, no bake',
} as const;
type Option = keyof typeof OPTIONS;
const names = Object.keys(OPTIONS) as Option[];

const VIEWS = { 'after-main': 'Main room', 'after-dark': 'Dark second room', 'after-window': 'Towards the window' } as const;

const address = (option: Option | 'reference', view: string): string => `/results/light-${option}/${view}.png`;

async function readPicture(url: string): Promise<Image> {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
}

function row(tag: 'th' | 'td', cells: readonly string[], verdict?: boolean): HTMLTableRowElement {
  const element = document.createElement('tr');
  for (const text of cells) element.append(Object.assign(document.createElement(tag), { textContent: text }));
  if (verdict !== undefined) element.lastElementChild!.className = verdict ? 'pass' : 'fail';
  return element;
}

function figure(url: string, caption: string): HTMLElement {
  const link = Object.assign(document.createElement('a'), { href: url });
  link.append(Object.assign(new Image(), { src: url, alt: caption }));
  const element = document.createElement('figure');
  element.append(link, Object.assign(document.createElement('figcaption'), { textContent: caption }));
  return element;
}

const table = document.querySelector('#numbers')!;
table.append(row('th', ['Option', 'Settles in', 'Longest frame', 'Usual frame', 'Off the reference: main room', 'Dark room', 'Result']));

const off = async (option: Option, view: string): Promise<string> => {
  const pictures = await Promise.all([address(option, view), address('reference', view)].map(readPicture));
  return `${(compareImages(pictures[0]!, pictures[1]!).brightnessDifference * 100).toFixed(1)}%`;
};

for (const option of names) {
  const report = (await (await fetch(`/results/light-${option}.json`)).json()) as { passed: boolean; moves: MoveResult[] };
  const worst = (pick: (move: MoveResult) => number): string => `${Math.max(...report.moves.map(pick)).toFixed(1)} ms`;
  const cells = [
    OPTIONS[option],
    worst((move) => move.settledMs ?? Infinity),
    worst((move) => move.frames.longestMs),
    worst((move) => move.frames.medianMs),
    await off(option, 'after-main'),
    await off(option, 'after-dark'),
    report.passed ? 'Passed' : 'Failed',
  ];
  table.append(row('td', cells, report.passed));
}

for (const [view, title] of Object.entries(VIEWS)) {
  const pictures = Object.assign(document.createElement('div'), { className: 'pictures' });
  pictures.append(figure(address('reference', view), 'Reference: a long, careful bake'));
  for (const option of names) if (option !== 'a-shipped') pictures.append(figure(address(option, view), OPTIONS[option]));
  document.querySelector('#views')!.append(Object.assign(document.createElement('h2'), { textContent: title }), pictures);
}
document.documentElement.dataset.ready = 'true';
