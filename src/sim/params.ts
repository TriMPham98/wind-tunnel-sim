export type VizMode = 0 | 1 | 2; // 0 speed, 1 vorticity, 2 density

export interface SimParams {
  width: number;
  height: number;
  mode: VizMode;
  steps: number; // substeps per frame
  uIn: number; // inflow speed (lattice units)
  tau: number; // relaxation time (> 0.5)
}

export const PARAMS_BYTE_SIZE = 32; // 4 x u32 + 4 x f32

// Kinematic viscosity in lattice units.
export function viscosity(tau: number): number {
  return (tau - 0.5) / 3.0;
}

// Reynolds number for a characteristic length L (in cells).
export function reynolds(p: SimParams, lengthCells: number): number {
  const nu = viscosity(p.tau);
  return nu > 0 ? (p.uIn * lengthCells) / nu : Infinity;
}

// Pack into the std140-compatible layout the shaders expect.
export function writeParams(
  device: GPUDevice,
  buffer: GPUBuffer,
  p: SimParams,
): void {
  const ab = new ArrayBuffer(PARAMS_BYTE_SIZE);
  const u = new Uint32Array(ab);
  const f = new Float32Array(ab);
  u[0] = p.width;
  u[1] = p.height;
  u[2] = p.mode;
  u[3] = p.steps;
  f[4] = p.uIn;
  f[5] = 1.0 / p.tau; // omega
  // f[6], f[7] reserved padding
  device.queue.writeBuffer(buffer, 0, ab);
}
