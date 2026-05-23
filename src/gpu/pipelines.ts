import common from "../shaders/common.wgsl?raw";
import initSrc from "../shaders/init.wgsl?raw";
import lbmSrc from "../shaders/lbm.wgsl?raw";
import renderSrc from "../shaders/render.wgsl?raw";
import type { SimResources } from "./buffers";

export interface Pipelines {
  init: GPUComputePipeline;
  lbm: GPUComputePipeline;
  render: GPURenderPipeline;
}

export function createPipelines(
  device: GPUDevice,
  format: GPUTextureFormat,
): Pipelines {
  const initModule = device.createShaderModule({
    label: "init",
    code: common + "\n" + initSrc,
  });
  const lbmModule = device.createShaderModule({
    label: "lbm",
    code: common + "\n" + lbmSrc,
  });
  const renderModule = device.createShaderModule({
    label: "render",
    code: renderSrc,
  });

  const init = device.createComputePipeline({
    label: "init",
    layout: "auto",
    compute: { module: initModule, entryPoint: "main" },
  });

  const lbm = device.createComputePipeline({
    label: "lbm",
    layout: "auto",
    compute: { module: lbmModule, entryPoint: "main" },
  });

  const render = device.createRenderPipeline({
    label: "render",
    layout: "auto",
    vertex: { module: renderModule, entryPoint: "vmain" },
    fragment: {
      module: renderModule,
      entryPoint: "fmain",
      targets: [{ format }],
    },
    primitive: { topology: "triangle-list" },
  });

  return { init, lbm, render };
}

export interface BindGroups {
  /** init writes dist[0]. */
  init: GPUBindGroup;
  /** lbm[parity]: reads dist[parity], writes dist[1-parity]. */
  lbm: [GPUBindGroup, GPUBindGroup];
  render: GPUBindGroup;
}

export function createBindGroups(
  device: GPUDevice,
  pipelines: Pipelines,
  r: SimResources,
): BindGroups {
  const init = device.createBindGroup({
    label: "init",
    layout: pipelines.init.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: r.params } },
      { binding: 1, resource: { buffer: r.dist[0] } },
      { binding: 2, resource: { buffer: r.mask } },
      { binding: 3, resource: r.fieldView },
    ],
  });

  const lbmBG = (src: 0 | 1): GPUBindGroup =>
    device.createBindGroup({
      label: `lbm-${src}`,
      layout: pipelines.lbm.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: r.params } },
        { binding: 1, resource: { buffer: r.dist[src] } },
        { binding: 2, resource: { buffer: r.dist[1 - src] } },
        { binding: 3, resource: { buffer: r.mask } },
        { binding: 4, resource: r.fieldView },
      ],
    });

  const render = device.createBindGroup({
    label: "render",
    layout: pipelines.render.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: r.params } },
      { binding: 1, resource: r.fieldView },
    ],
  });

  return { init, lbm: [lbmBG(0), lbmBG(1)], render };
}
