import { PARAMS_BYTE_SIZE } from "../sim/params";

export interface SimResources {
  width: number;
  height: number;
  /** Ping-pong distribution buffers, each W*H*9 floats. */
  dist: [GPUBuffer, GPUBuffer];
  /** Solid mask, one u32 per cell (1 = solid). CPU-writable. */
  mask: GPUBuffer;
  /** Macroscopic field: (u.x, u.y, rho, |u|) per cell; w < 0 flags solids. */
  field: GPUTexture;
  fieldView: GPUTextureView;
  /** Params uniform buffer. */
  params: GPUBuffer;
}

export function createResources(
  device: GPUDevice,
  width: number,
  height: number,
): SimResources {
  const cells = width * height;
  const distBytes = cells * 9 * 4;

  const makeDist = () =>
    device.createBuffer({
      size: distBytes,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

  const mask = device.createBuffer({
    size: cells * 4,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  const field = device.createTexture({
    size: [width, height],
    format: "rgba16float",
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
  });

  const params = device.createBuffer({
    size: PARAMS_BYTE_SIZE,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  return {
    width,
    height,
    dist: [makeDist(), makeDist()],
    mask,
    field,
    fieldView: field.createView(),
    params,
  };
}

export function destroyResources(r: SimResources): void {
  r.dist[0].destroy();
  r.dist[1].destroy();
  r.mask.destroy();
  r.field.destroy();
  r.params.destroy();
}
