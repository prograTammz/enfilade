/** Pixels as four bytes each: red, green, blue, alpha. The same shape as the browser's ImageData. */
export interface Image {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface ImageDifference {
  /** Share of pixels that differ, 0 to 1. */
  readonly differentShare: number;
  /** Average of every pixel's own brightness change, 0 to 1. A moved shadow counts twice, not zero. */
  readonly brightnessDifference: number;
}

/** A pixel differs when any colour channel is off by more than this, out of 255. */
const CHANNEL_TOLERANCE = 2;

export function compareImages(a: Image, b: Image): ImageDifference {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Cannot compare images of ${a.width}x${a.height} and ${b.width}x${b.height}`);
  }
  const pixels = a.width * a.height;
  if (pixels === 0) throw new Error('Cannot compare empty images');

  let different = 0;
  let brightness = 0;
  for (let i = 0; i < pixels * 4; i += 4) {
    const red = a.data[i]! - b.data[i]!;
    const green = a.data[i + 1]! - b.data[i + 1]!;
    const blue = a.data[i + 2]! - b.data[i + 2]!;
    if (Math.max(Math.abs(red), Math.abs(green), Math.abs(blue)) > CHANNEL_TOLERANCE) different += 1;
    brightness += Math.abs(0.2126 * red + 0.7152 * green + 0.0722 * blue);
  }
  return { differentShare: different / pixels, brightnessDifference: brightness / pixels / 255 };
}
