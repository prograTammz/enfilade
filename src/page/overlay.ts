import type { Ahead } from '../runtime/engine.ts';
import { STICK_REACH, type Stick } from '../controls/touch.ts';

const LIGHTS_GUIDE = '\nL: lamps and time of day';

const GUIDES = {
  touch: 'Left thumb: walk\nRight thumb: look around\nTap a door or a light switch to use it',
  desktop: 'W A S D or the up and down arrows: walk\nDrag, or the left and right arrows: look around\nShift: go faster\nTrackpad: swipe with two fingers\nE, or a click: use a door or a light switch',
};

export interface Overlay {
  tell(share: number): void;
  fail(reason: string): void;
  lift(): void;
  tellResult(text: string): void;
  offerHelp(hasPanel: boolean, opened: () => void): void;
  offerUse(ahead: Ahead | null): void;
  hideGuide(): void;
  drawStick(stick: Stick | null): void;
}

const describe = (ahead: Ahead): string => (ahead.kind === 'switch' ? `Turn the light ${ahead.isOn ? 'off' : 'on'}` : `${ahead.isOpen ? 'Close' : 'Open'}${ahead.kind === 'door' ? ' the door' : ''}`);

const find = <Found extends HTMLElement>(id: string): Found => document.getElementById(id) as Found;

export function createOverlay(): Overlay {
  const [cover, message, guide, help, stick] = ['cover', 'message', 'guide', 'help', 'stick'].map((id) => find(id)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const use = find('use');
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const progress = find<HTMLProgressElement>('progress');
  const thumb = stick.querySelector('i')!;
  let drawn: Stick | null = null;

  const showGuide = (shown: boolean): void => {
    guide.hidden = !shown;
    help.setAttribute('aria-expanded', String(shown));
  };

  return {
    tell(share) {
      progress.value = share;
    },
    fail(reason) {
      message.textContent = reason;
      progress.hidden = true;
      cover.classList.remove('lifted');
    },
    lift() {
      message.textContent = '';
      progress.hidden = true;
      cover.classList.add('lifted');
    },
    tellResult(text) {
      guide.textContent = text;
      showGuide(true);
    },
    offerHelp(hasPanel, opened) {
      guide.textContent = isTouch ? GUIDES.touch : GUIDES.desktop + (hasPanel ? LIGHTS_GUIDE : '');
      help.hidden = false;
      showGuide(true);
      help.addEventListener('click', () => {
        showGuide(guide.hidden !== false);
        if (!guide.hidden) opened();
        help.blur();
      });
    },
    offerUse(ahead) {
      const words = ahead ? `${describe(ahead)}${isTouch ? '' : ' (E)'}` : '';
      if (use.textContent === words) return;
      use.textContent = words;
      use.hidden = !ahead;
    },
    hideGuide: () => showGuide(false),
    drawStick(next) {
      if (next === drawn) return;
      drawn = next;
      stick.hidden = !next;
      if (!next) return;
      const [x, y] = [next.thumb[0] - next.centre[0], next.thumb[1] - next.centre[1]];
      const share = Math.min(STICK_REACH / Math.max(Math.hypot(x, y), 1), 1);
      stick.style.transform = `translate(${next.centre[0]}px, ${next.centre[1]}px)`;
      thumb.style.transform = `translate(${x * share}px, ${y * share}px)`;
    },
  };
}
