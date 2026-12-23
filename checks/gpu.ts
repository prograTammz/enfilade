/** The parts of GPUAdapterInfo we rely on. Browsers may leave any of them empty. */
export interface AdapterInfo {
  readonly vendor: string;
  readonly architecture: string;
  readonly description: string;
  readonly isFallbackAdapter?: boolean;
}

export interface GpuReport {
  readonly name: string;
  /** True when the browser is drawing on the CPU, which makes speed results meaningless. */
  readonly software: boolean;
}

export function describeGpu(info: AdapterInfo): GpuReport {
  const name = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || 'unnamed GPU';
  const software = info.isFallbackAdapter === true || /swiftshader|llvmpipe|software/i.test(name);
  return { name, software };
}

/** Returns null when this browser has no WebGPU, or no GPU it is willing to use. */
export async function findGpu(): Promise<GpuReport | null> {
  const adapter = await navigator.gpu?.requestAdapter();
  return adapter ? describeGpu(adapter.info) : null;
}
