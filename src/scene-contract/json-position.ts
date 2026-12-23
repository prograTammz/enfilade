const SPACE = /\s*/y;
const SIMPLE = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;

class Stopped extends Error {
  readonly position: number;
  constructor(position: number) {
    super('Not valid JSON');
    this.position = position;
  }
}

function match(pattern: RegExp, text: string, from: number): number {
  pattern.lastIndex = from;
  const found = pattern.exec(text);
  if (!found) throw new Stopped(from);
  return pattern.lastIndex;
}

const skipSpace = (text: string, from: number): number => match(SPACE, text, from);

function expectSign(text: string, from: number, signs: string): number {
  const position = skipSpace(text, from);
  if (!signs.includes(text[position] ?? 'end')) throw new Stopped(position);
  return position;
}

function readList(text: string, from: number, close: string, readOne: (from: number) => number): number {
  let position = skipSpace(text, from + 1);
  if (text[position] === close) return position + 1;
  for (;;) {
    position = expectSign(text, readOne(position), `,${close}`);
    if (text[position] === close) return position + 1;
    position += 1;
  }
}

function readValue(text: string, from: number): number {
  const start = skipSpace(text, from);
  if (text[start] === '[') return readList(text, start, ']', (next) => readValue(text, next));
  if (text[start] !== '{') return match(SIMPLE, text, start);
  return readList(text, start, '}', (next) => {
    const name = expectSign(text, next, '"');
    return readValue(text, expectSign(text, match(SIMPLE, text, name), ':') + 1);
  });
}

export function findJsonMistake(text: string): { readonly line: number; readonly column: number } {
  let position = text.length;
  try {
    position = skipSpace(text, readValue(text, 0));
  } catch (error) {
    if (!(error instanceof Stopped)) throw error;
    position = error.position;
  }
  const before = text.slice(0, position).split('\n');
  return { line: before.length, column: before.at(-1)!.length + 1 };
}
