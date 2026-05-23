import { createResources, destroyResources, type SimResources } from "../gpu/buffers";
import {
  createBindGroups,
  createPipelines,
  type BindGroups,
  type Pipelines,
} from "../gpu/pipelines";
import { writeParams, type SimParams } from "./params";

const WG = 8; // workgroup size in each dimension (matches @workgroup_size(8,8))

export class Simulation {
  readonly width: number;
  readonly height: number;
  params: SimParams;

  private device: GPUDevice;
  private res: SimResources;
  private pipelines: Pipelines;
  private bind: BindGroups;
  private maskCPU: Uint32Array;
  private parity: 0 | 1 = 0;
  private readonly groupsX: number;
  private readonly groupsY: number;

  constructor(device: GPUDevice, format: GPUTextureFormat, params: SimParams) {
    this.device = device;
    this.width = params.width;
    this.height = params.height;
    this.params = params;

    this.res = createResources(device, this.width, this.height);
    this.pipelines = createPipelines(device, format);
    this.bind = createBindGroups(device, this.pipelines, this.res);
    this.maskCPU = new Uint32Array(this.width * this.height);

    this.groupsX = Math.ceil(this.width / WG);
    this.groupsY = Math.ceil(this.height / WG);
  }

  get fieldView(): GPUTextureView {
    return this.res.fieldView;
  }

  get renderBindGroup(): GPUBindGroup {
    return this.bind.render;
  }

  /** Push the current params block to the GPU. Call after any param change. */
  syncParams(): void {
    writeParams(this.device, this.res.params, this.params);
  }

  /** Upload the local mask to the GPU. */
  syncMask(): void {
    this.device.queue.writeBuffer(this.res.mask, 0, this.maskCPU.buffer);
  }

  // --- obstacle editing (operates on the local mask; call syncMask after) ---

  clearMask(): void {
    this.maskCPU.fill(0);
  }

  stampDisk(cx: number, cy: number, radius: number, solid: boolean): void {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          this.maskCPU[y * this.width + x] = solid ? 1 : 0;
        }
      }
    }
  }

  /** A circular cylinder near the inlet — the classic vortex-street setup. */
  cylinderPreset(): void {
    this.clearMask();
    this.stampDisk(this.width * 0.25, this.height * 0.5, this.height / 12, true);
  }

  // --- simulation lifecycle ---

  /** Re-seed distributions from equilibrium and reset ping-pong parity. */
  reset(): void {
    this.syncParams();
    this.syncMask();
    const enc = this.device.createCommandEncoder({ label: "init" });
    const pass = enc.beginComputePass();
    pass.setPipeline(this.pipelines.init);
    pass.setBindGroup(0, this.bind.init);
    pass.dispatchWorkgroups(this.groupsX, this.groupsY);
    pass.end();
    this.device.queue.submit([enc.finish()]);
    this.parity = 0;
  }

  /** Advance `params.steps` substeps and render to the given target view. */
  frame(target: GPUTextureView): void {
    this.syncParams();
    const enc = this.device.createCommandEncoder({ label: "frame" });

    const cpass = enc.beginComputePass();
    cpass.setPipeline(this.pipelines.lbm);
    for (let s = 0; s < this.params.steps; s++) {
      cpass.setBindGroup(0, this.bind.lbm[this.parity]);
      cpass.dispatchWorkgroups(this.groupsX, this.groupsY);
      this.parity = (this.parity ^ 1) as 0 | 1;
    }
    cpass.end();

    this.encodeRender(enc, target);
    this.device.queue.submit([enc.finish()]);
  }

  /** Render the current field without advancing the simulation (e.g. paused). */
  renderOnly(target: GPUTextureView): void {
    this.syncParams();
    const enc = this.device.createCommandEncoder({ label: "render-only" });
    this.encodeRender(enc, target);
    this.device.queue.submit([enc.finish()]);
  }

  private encodeRender(enc: GPUCommandEncoder, target: GPUTextureView): void {
    const rpass = enc.beginRenderPass({
      colorAttachments: [
        {
          view: target,
          loadOp: "clear",
          storeOp: "store",
          clearValue: { r: 0.05, g: 0.05, b: 0.07, a: 1 },
        },
      ],
    });
    rpass.setPipeline(this.pipelines.render);
    rpass.setBindGroup(0, this.bind.render);
    rpass.draw(3);
    rpass.end();
  }

  destroy(): void {
    destroyResources(this.res);
  }
}
