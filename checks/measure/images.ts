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

export interface PixelChange {
  readonly differs: boolean;
  /** 0 to 255. */
  readonly brightness: number;
}

/** Compares one pixel. `offset` is where its four bytes start. */
export function comparePixel(a: Image, b: Image, offset: number): PixelChange {
  const red = a.data[offset]! - b.data[offset]!;
  const green = a.data[offset + 1]! - b.data[offset + 1]!;
  const blue = a.data[offset + 2]! - b.data[offset + 2]!;
  return {
    differs: Math.max(Math.abs(red), Math.abs(green), Math.abs(blue)) > CHANNEL_TOLERANCE,
    brightness: Math.abs(0.2126 * red + 0.7152 * green + 0.0722 * blue),
  };
}

export function compareImages(a: Image, b: Image): ImageDifference {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Cannot compare images of ${a.width}x${a.height} and ${b.width}x${b.height}`);
  }
  const pixels = a.width * a.height;
  if (pixels === 0) throw new Error('Cannot compare empty images');

  let different = 0;
  let brightness = 0;
  for (let i = 0; i < pixels * 4; i += 4) {
    const change = comparePixel(a, b, i);
    if (change.differs) different += 1;
    brightness += change.brightness;
  }
  return { differentShare: different / pixels, brightnessDifference: brightness / pixels / 255 };
}
