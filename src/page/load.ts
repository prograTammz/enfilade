import { checkHome } from '../scene-contract/check-home.ts';
import type { Home } from '../scene-contract/home.ts';

const HOME_FILE = 'home.json';

export async function loadFile(path: string): Promise<Blob> {
  const response = await fetch(`/home/${path}`);
  if (!response.ok) throw new Error(path === HOME_FILE ? 'The home could not be loaded.' : `A picture of this home could not be loaded: ${path}.`);
  return response.blob();
}

export async function loadHome(): Promise<Home> {
  const { home, problems } = checkHome(await (await loadFile(HOME_FILE)).text());
  if (!home || problems.length > 0) throw new Error(problems.map(({ item, problem, fix }) => `${item}: ${problem} ${fix}`).join('\n'));
  return home;
}
