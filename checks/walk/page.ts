import { SOLIDS } from '../room/room.ts';
import { takeAllWalks, type WalkResults } from './walks.ts';
import { createWalker } from './world.ts';

declare global {
  interface Window {
    walkResults: Promise<WalkResults>;
  }
}

window.walkResults = createWalker(SOLIDS).then((walker) => takeAllWalks(walker, SOLIDS));
const results = await window.walkResults;

const report = new URLSearchParams(location.search).get('report');
if (report) await fetch(`/report/${report}`, { method: 'POST', body: JSON.stringify({ browser: navigator.userAgent, ...results }) });
document.querySelector('#result')!.textContent =
  `${results.walks} walks, ${results.snags} snags, deepest wall contact ${(results.deepestContactMetres * 1000).toFixed(1)} mm, fingerprint ${results.fingerprint}. You can close this tab.`;
