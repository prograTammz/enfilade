import type { LightSwitch } from '../runtime/engine.ts';

export interface PanelShows {
  readonly times: readonly string[];
  readonly time: () => string;
  readonly switches: () => readonly LightSwitch[];
  readonly chooseTime: (id: string) => void;
  readonly turnSwitch: (id: string) => void;
  readonly opened: () => void;
}

export interface Panel {
  readonly isNeeded: boolean;
  show(isOpen: boolean): void;
  refresh(): void;
}

const OPEN_KEY = 'KeyL';

export function nameOf(id: string): string {
  const words = id.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function createButton(id: string, press: () => void): HTMLButtonElement {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: nameOf(id) });
  button.addEventListener('click', ({ detail }) => {
    press();
    if (detail > 0) button.blur();
  });
  return button;
}

export function createPanel({ times, time, switches, chooseTime, turnSwitch, opened }: PanelShows): Panel {
  const [toggle, panel] = [document.querySelector<HTMLButtonElement>('#lights')!, document.querySelector<HTMLElement>('#panel')!];
  const addGroup = (label: string, buttons: readonly HTMLButtonElement[]): void => {
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    group.append(...buttons);
    if (buttons.length > 0) panel.append(group);
  };
  const show = (isOpen: boolean): void => {
    panel.hidden = !isOpen;
    toggle.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) opened();
  };

  const ofTime = times.length > 1 ? times.map((id) => ({ id, button: createButton(id, () => chooseTime(id)) })) : [];
  const ofSwitch = new Map(switches().map(({ id }) => [id, Object.assign(createButton(id, () => turnSwitch(id)), { role: 'switch' })]));
  const refresh = (): void => {
    for (const { id, button } of ofTime) button.ariaPressed = String(id === time());
    for (const { id, isOn } of switches()) ofSwitch.get(id)!.ariaChecked = String(isOn);
  };
  addGroup('Time of day', ofTime.map(({ button }) => button));
  addGroup('Lamps', [...ofSwitch.values()]);
  refresh();
  const isNeeded = panel.childElementCount > 0;
  toggle.hidden = !isNeeded;
  toggle.addEventListener('click', ({ detail }) => {
    show(panel.hidden !== false);
    if (detail > 0) toggle.blur();
  });
  addEventListener('keydown', ({ code, metaKey, ctrlKey, altKey, repeat }) => {
    if (isNeeded && code === OPEN_KEY && !(metaKey || ctrlKey || altKey || repeat)) show(panel.hidden !== false);
  });
  return { isNeeded, show, refresh };
}
