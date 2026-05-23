# Wind Tunnel Sim

A real-time 2D wind tunnel in the browser. The fluid is solved with the
**Lattice-Boltzmann Method** (D2Q9, BGK collision) running entirely in **WebGPU
compute shaders**; the velocity field is colormapped in a single fullscreen pass.
No three.js — just raw WebGPU + WGSL.

## Run

```bash
npm install
npm run dev
```

Open the printed URL in **Chrome** (best WebGPU devtools) or **Safari 18+**. On a
MacBook Pro M1 Pro it runs comfortably at 60 fps.

```bash
npm run build      # typecheck (tsc) + production bundle
npm run preview    # serve the production build
```

## Controls

- **Left-drag** on the canvas: paint a solid obstacle.
- **Right-drag** or toggle **erase mode**: remove material.
- **Panel** (top-right):
  - *Flow* — inflow speed, `τ` (relaxation time → viscosity), characteristic length `L` for the Reynolds readout.
  - *Display* — colormap (Speed / Vorticity / Density) and substeps per frame.
  - *Obstacles* — brush size, **cylinder preset**, clear.
  - *Run* — pause, single step, reset flow.
  - *Info* — live Reynolds number and FPS.

## The vortex-street check

The built-in correctness test is the **von Kármán vortex street**: load the
**cylinder preset**, keep the defaults (inflow `0.1`, `τ = 0.6` → Re ≈ 135), switch
the colormap to **Vorticity**, and let it run a few seconds. You should see a stable
train of alternating (red/blue) vortices shedding behind the cylinder. That pattern
is the physical signature of a correct solver in this regime.

- Lower `τ` toward `0.5` to raise the Reynolds number (more turbulent, eventually
  unstable — the slider is clamped at `0.51` for stability).
- Raise `τ` for a thicker, more viscous, steadier wake.

## How it works

| Concern | Where |
| --- | --- |
| Lattice constants, equilibrium `f_i^eq` | `src/shaders/common.wgsl` |
| Seed equilibrium flow | `src/shaders/init.wgsl` |
| Collide + stream + boundary conditions | `src/shaders/lbm.wgsl` |
| Colormaps + vorticity | `src/shaders/render.wgsl` |
| Buffers / textures | `src/gpu/buffers.ts` |
| Pipelines + bind groups | `src/gpu/pipelines.ts` |
| Step loop, ping-pong, obstacle editing | `src/sim/simulation.ts` |
| Params packing, viscosity, Reynolds | `src/sim/params.ts` |
| GUI + mouse painting | `src/ui/controls.ts` |
| Entry point | `src/main.ts` |

**Solver sketch.** Two distribution buffers ping-pong. Each step, the fused kernel
*pulls* streamed populations from neighbors (substituting bounce-back where a
neighbor is solid, free-slip at the top/bottom walls, equilibrium at the inlet, and
zero-gradient at the outlet), computes density and velocity, then applies the BGK
collision and writes the result. Macroscopic `(u, ρ)` is written to an
`rgba16float` texture that the render pass samples.

Grid is `480 × 270` by default (`GRID_W` / `GRID_H` in `src/main.ts`).
