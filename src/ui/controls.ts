import GUI from "lil-gui";
import type { Simulation } from "../sim/simulation";

export interface UIState {
  paused: boolean;
  singleStep: boolean;
  brushRadius: number;
  erase: boolean;
  /** Characteristic length (cells) used for the Reynolds readout. */
  charLen: number;
  // Live readouts (updated by the main loop, displayed via lil-gui .listen()).
  reText: string;
  fpsText: string;
}

export function defaultUIState(sim: Simulation): UIState {
  return {
    paused: false,
    singleStep: false,
    brushRadius: Math.max(2, Math.round(sim.height / 18)),
    erase: false,
    charLen: Math.round(sim.height / 6), // default cylinder diameter
    reText: "—",
    fpsText: "—",
  };
}

export function buildGUI(sim: Simulation, state: UIState): GUI {
  const gui = new GUI({ title: "Wind Tunnel" });

  const flow = gui.addFolder("Flow");
  flow.add(sim.params, "uIn", 0.02, 0.18, 0.005).name("inflow speed");
  flow.add(sim.params, "tau", 0.51, 1.2, 0.005).name("τ (relaxation)");
  flow.add(state, "charLen", 4, sim.height, 1).name("char. length L");

  const display = gui.addFolder("Display");
  display
    .add(sim.params, "mode", { Speed: 0, Vorticity: 1, Density: 2 })
    .name("colormap");
  display.add(sim.params, "steps", 1, 12, 1).name("steps / frame");

  const obstacles = gui.addFolder("Obstacles");
  obstacles.add(state, "brushRadius", 1, Math.round(sim.height / 3), 1).name("brush size");
  obstacles.add(state, "erase").name("erase mode");
  obstacles
    .add(
      {
        cylinder: () => {
          sim.cylinderPreset();
          sim.syncMask();
          state.charLen = Math.round((2 * sim.height) / 12);
        },
      },
      "cylinder",
    )
    .name("cylinder preset");
  obstacles
    .add(
      {
        clear: () => {
          sim.clearMask();
          sim.syncMask();
        },
      },
      "clear",
    )
    .name("clear obstacles");

  const run = gui.addFolder("Run");
  run.add(state, "paused").name("pause").listen();
  run
    .add({ step: () => (state.singleStep = true) }, "step")
    .name("single step");
  run.add({ reset: () => sim.reset() }, "reset").name("reset flow");

  const info = gui.addFolder("Info");
  info.add(state, "reText").name("Reynolds").listen().disable();
  info.add(state, "fpsText").name("FPS").listen().disable();

  return gui;
}

/** Mouse/touch obstacle painting. Returns a disposer. */
export function attachPainting(
  canvas: HTMLCanvasElement,
  sim: Simulation,
  state: UIState,
): () => void {
  let painting = false;

  const toCell = (e: PointerEvent): [number, number] => {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    // Matches the renderer: screen-top maps to field row 0.
    const gx = Math.floor(px * sim.width);
    const gy = Math.floor(py * sim.height);
    return [gx, gy];
  };

  const paint = (e: PointerEvent) => {
    const [gx, gy] = toCell(e);
    // Right button or erase mode removes; left adds.
    const erase = state.erase || e.buttons === 2;
    sim.stampDisk(gx, gy, state.brushRadius, !erase);
    sim.syncMask();
  };

  const onDown = (e: PointerEvent) => {
    painting = true;
    canvas.setPointerCapture(e.pointerId);
    paint(e);
  };
  const onMove = (e: PointerEvent) => {
    if (painting) paint(e);
  };
  const onUp = (e: PointerEvent) => {
    painting = false;
    canvas.releasePointerCapture(e.pointerId);
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  return () => {
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
  };
}
