import { note, watchForErrors } from '../../phone/log.ts';
import type { Drawn, FromBars, ToBars, Trial } from './messages.ts';

const TRIALS_EACH = 5;
const ANSWERS = ['Top', 'Bottom', 'They looked the same'] as const;

const message = document.querySelector<HTMLElement>('#message')!;
const buttons = document.querySelector<HTMLElement>('#buttons')!;
const canvas = document.querySelector('canvas')!;
const scroller = document.querySelector<HTMLElement>('#scroller')!;
const query = new URLSearchParams(location.search);
const seconds = Number(query.get('seconds') ?? 7);
const by = query.get('by') ?? 'iphone';

function choose(labels: readonly string[]): Promise<string> {
  return new Promise((resolve) => {
    buttons.replaceChildren(
      ...labels.map((label) => {
        const button = document.createElement('button');
        button.textContent = label;
        button.addEventListener('click', () => {
          buttons.replaceChildren();
          resolve(label);
        });
        return button;
      }),
    );
  });
}

function shuffle<T>(values: readonly T[]): readonly T[] {
  return values
    .map((value) => ({ value, order: Math.random() }))
    .toSorted((a, b) => a.order - b.order)
    .map(({ value }) => value);
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

watchForErrors((text) => {
  note(text);
  message.textContent = 'Something went wrong, and the laptop has been told.';
});

const thread = new Worker(new URL('./thread.ts', import.meta.url), { type: 'module' });
const send = (data: ToBars, moved: Transferable[] = []): void => thread.postMessage(data, moved);
const hear = <Kind extends FromBars['kind']>(kind: Kind): Promise<Extract<FromBars, { kind: Kind }>> =>
  new Promise((resolve, reject) => {
    const listen = ({ data }: MessageEvent<FromBars>): void => {
      if (data.kind === 'failed') reject(new Error(data.reason));
      if (data.kind !== kind) return;
      thread.removeEventListener('message', listen);
      resolve(data as Extract<FromBars, { kind: Kind }>);
    };
    thread.addEventListener('message', listen);
  });

const offscreen = canvas.transferControlToOffscreen();
const ready = hear('ready');
send({ kind: 'start', canvas: offscreen, width: innerWidth, height: innerHeight, scale: Math.min(devicePixelRatio, 2) }, [offscreen]);
await ready;

const followScreen = (atMs: number): void => {
  send({ kind: 'screen', atMs: performance.timeOrigin + atMs });
  requestAnimationFrame(followScreen);
};
requestAnimationFrame(followScreen);
let down = false;
setInterval(() => scroller.scrollTo({ top: (down = !down) ? 4000 : 0, behavior: 'smooth' }), 300);

message.textContent = 'Two groups of thin lines slide across the dark band. Follow them with your eyes, then say which group looked sharper and smoother. Ten short rounds, about two minutes.';
await choose(['Start']);
await navigator.wakeLock?.request('screen').catch(() => {});

const trials = shuffle([true, false].flatMap((locked) => Array.from({ length: TRIALS_EACH }, (): Trial => ({ locked, fullOnTop: Math.random() < 0.5 }))));
const answers: (Trial & { answer: string; right: boolean; drawn: Drawn })[] = [];
for (const [index, trial] of trials.entries()) {
  message.textContent = `Round ${index + 1} of ${trials.length}. Follow the lines with your eyes.`;
  send({ kind: 'trial', trial });
  await wait(seconds * 1000);
  const rested = hear('rested');
  send({ kind: 'rest' });
  const { drawn } = await rested;
  message.textContent = 'Which group looked sharper and smoother?';
  const answer = await choose(ANSWERS);
  answers.push({ ...trial, answer, right: answer === (trial.fullOnTop ? 'Top' : 'Bottom'), drawn });
}
const countRight = (locked: boolean): number => answers.filter((given) => given.locked === locked && given.right).length;
await fetch(`/report/${by}-120-bars`, {
  method: 'POST',
  body: JSON.stringify({ browser: navigator.userAgent, date: new Date().toISOString(), trialsEach: TRIALS_EACH, rightWithOwnTimer: countRight(false), rightInStepWithScreen: countRight(true), answers }),
});
message.textContent = 'All done, and the laptop has your answers. You can close this page.';
