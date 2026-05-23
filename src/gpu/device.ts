export interface GPUContext {
  device: GPUDevice;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
  canvas: HTMLCanvasElement;
}

export class WebGPUUnavailableError extends Error {}

export async function initWebGPU(canvas: HTMLCanvasElement): Promise<GPUContext> {
  if (!("gpu" in navigator) || !navigator.gpu) {
    throw new WebGPUUnavailableError(
      "navigator.gpu is undefined — this browser has no WebGPU.",
    );
  }

  const adapter = await navigator.gpu.requestAdapter({
    powerPreference: "high-performance",
  });
  if (!adapter) {
    throw new WebGPUUnavailableError(
      "No suitable GPU adapter (requestAdapter returned null).",
    );
  }

  const device = await adapter.requestDevice();
  const context = canvas.getContext("webgpu");
  if (!context) {
    throw new WebGPUUnavailableError("canvas.getContext('webgpu') returned null.");
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "opaque" });

  return { device, context, format, canvas };
}
