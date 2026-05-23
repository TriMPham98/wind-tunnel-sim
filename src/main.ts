import { initWebGPU, WebGPUUnavailableError } from "./gpu/device";
import { Simulation } from "./sim/simulation";
import { reynolds, type SimParams } from "./sim/params";
import {
  attachPainting,
  buildGUI,
  defaultUIState,
} from "./ui/controls";

const GRID_W = 480;
const GRID_H = 270;

const DEFAULT_PARAMS: SimParams = {
  width: GRID_W,
  height: GRID_H,
  mode: 0, // speed
  steps: 6,
  uIn: 0.1,
  tau: 0.6, // -> Re ~135 with the default cylinder, in the vortex-shedding range
};

function showError(message: string): void {
  const el = document.getElementById("error")!;
  const stage = document.getElementById("stage")!;
  stage.hidden = true;
  el.hidden = false;
  el.innerHTML = `
    <div>
      <h2>WebGPU not available</h2>
      <p>${message}</p>
      <p>Try the latest <strong>Chrome</strong> or <strong>Safari 18+</strong> on macOS.
      See <a href="https://caniuse.com/webgpu" target="_blank" rel="noreferrer">caniuse.com/webgpu</a>.</p>
    </div>`;
}

function fitCanvas(canvas: HTMLCanvasElement): void {
  const margin = 48;
  const scale = Math.max(
    1,
    Math.floor(
      Math.min(
        (window.innerWidth - margin) / GRID_W,
        (window.innerHeight - margin) / GRID_H,
      ),
    ),
  );
  const cssW = GRID_W * scale;
  const cssH = GRID_H * scale;
  canvas.width = cssW;
  canvas.height = cssH;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
}

async function main(): Promise<void> {
  const canvas = document.getElementById("gfx") as HTMLCanvasElement;
  fitCanvas(canvas);

  let gpu;
  try {
    gpu = await initWebGPU(canvas);
  } catch (err) {
    showError(err instanceof Error ? err.message : String(err));
    if (!(err instanceof WebGPUUnavailableError)) console.error(err);
    return;
  }

  const { device, context } = gpu;
  device.lost.then((info) => {
    showError(`GPU device was lost: ${info.message}`);
  });

  const sim = new Simulation(device, gpu.format, { ...DEFAULT_PARAMS });
  sim.cylinderPreset();
  sim.reset();

  const state = defaultUIState(sim);
  buildGUI(sim, state);
  attachPainting(canvas, sim, state);

  const hud = document.getElementById("hud")!;
  hud.textContent =
    "Left-drag: draw obstacle\nRight-drag / erase mode: remove\nUse the panel to switch colormap, tune flow, reset.";

  window.addEventListener("resize", () => fitCanvas(canvas));

  // FPS tracking.
  let frames = 0;
  let lastFpsAt = performance.now();

  const loop = () => {
    const now = performance.now();
    frames++;
    if (now - lastFpsAt >= 500) {
      const fps = (frames * 1000) / (now - lastFpsAt);
      state.fpsText = fps.toFixed(0);
      frames = 0;
      lastFpsAt = now;
    }
    state.reText = reynolds(sim.params, state.charLen).toFixed(0);

    const target = context.getCurrentTexture().createView();
    if (state.paused && !state.singleStep) {
      sim.renderOnly(target);
    } else {
      sim.frame(target);
      state.singleStep = false;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main();
