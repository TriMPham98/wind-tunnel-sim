// Shared D2Q9 lattice definitions, prepended to every compute shader.
//
// Direction ordering (index : velocity):
//   0:( 0, 0)  1:( 1, 0)  2:( 0, 1)  3:(-1, 0)  4:( 0,-1)
//   5:( 1, 1)  6:(-1, 1)  7:(-1,-1)  8:( 1,-1)

struct Params {
  width:  u32,
  height: u32,
  mode:   u32,  // 0 = speed, 1 = vorticity, 2 = density
  steps:  u32,
  uIn:    f32,  // inflow speed (lattice units)
  omega:  f32,  // relaxation rate = 1 / tau
  _pad0:  f32,
  _pad1:  f32,
};

const CX = array<f32, 9>(0.0, 1.0, 0.0, -1.0, 0.0, 1.0, -1.0, -1.0, 1.0);
const CY = array<f32, 9>(0.0, 0.0, 1.0, 0.0, -1.0, 1.0, 1.0, -1.0, -1.0);
const W9 = array<f32, 9>(
  0.4444444444444444,                                   // 4/9
  0.1111111111111111, 0.1111111111111111,               // 1/9
  0.1111111111111111, 0.1111111111111111,
  0.0277777777777778, 0.0277777777777778,               // 1/36
  0.0277777777777778, 0.0277777777777778,
);
// Opposite direction (for bounce-back at solids).
const OPP = array<u32, 9>(0u, 3u, 4u, 1u, 2u, 7u, 8u, 5u, 6u);
// Same cx, mirrored cy (for free-slip top/bottom walls).
const MIR = array<u32, 9>(0u, 1u, 4u, 3u, 2u, 8u, 7u, 6u, 5u);

fn cvec(i: u32) -> vec2<f32> {
  return vec2<f32>(CX[i], CY[i]);
}

// Discrete equilibrium distribution f_i^eq.
fn feq(i: u32, rho: f32, u: vec2<f32>) -> f32 {
  let cu = CX[i] * u.x + CY[i] * u.y;
  let usq = u.x * u.x + u.y * u.y;
  return W9[i] * rho * (1.0 + 3.0 * cu + 4.5 * cu * cu - 1.5 * usq);
}

// Flat index of the 9-vector for cell (x, y).
fn cellBase(x: u32, y: u32, width: u32) -> u32 {
  return (y * width + x) * 9u;
}
