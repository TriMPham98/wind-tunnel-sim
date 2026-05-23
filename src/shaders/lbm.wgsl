// One LBM timestep: fused pull-streaming + BGK collision, with boundary
// conditions. `src` holds post-collision distributions from the previous step;
// `dst` receives this step's post-collision distributions. Macroscopic (u, rho)
// is written to the field texture for visualization.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<f32>;
@group(0) @binding(3) var<storage, read> mask: array<u32>;
@group(0) @binding(4) var field: texture_storage_2d<rgba16float, write>;

fn solid(x: i32, y: i32) -> bool {
  return mask[u32(y) * P.width + u32(x)] != 0u;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let W = i32(P.width);
  let H = i32(P.height);
  if (i32(gid.x) >= W || i32(gid.y) >= H) {
    return;
  }
  let x = i32(gid.x);
  let y = i32(gid.y);
  let base = cellBase(gid.x, gid.y, P.width);
  let coord = vec2<i32>(x, y);

  // Solid obstacle: hold rest equilibrium, flag for renderer.
  if (mask[gid.y * P.width + gid.x] != 0u) {
    for (var i = 0u; i < 9u; i++) {
      dst[base + i] = feq(i, 1.0, vec2<f32>(0.0, 0.0));
    }
    textureStore(field, coord, vec4<f32>(0.0, 0.0, 1.0, -1.0));
    return;
  }

  // Hard inlet (left column): prescribe u = (uIn, 0), rho = 1.
  if (x == 0) {
    let u = vec2<f32>(P.uIn, 0.0);
    for (var i = 0u; i < 9u; i++) {
      dst[base + i] = feq(i, 1.0, u);
    }
    textureStore(field, coord, vec4<f32>(u.x, u.y, 1.0, length(u)));
    return;
  }

  // Gather streamed distributions (pull scheme) with boundary handling.
  var f: array<f32, 9>;
  for (var i = 0u; i < 9u; i++) {
    let nx = x - i32(CX[i]);
    let ny = y - i32(CY[i]);
    if (nx < 0) {
      // Inlet equilibrium (only reachable for safety; x >= 1 here).
      f[i] = feq(i, 1.0, vec2<f32>(P.uIn, 0.0));
    } else if (nx >= W) {
      // Outlet: zero-gradient open boundary (copy own population).
      f[i] = src[base + i];
    } else if (ny < 0 || ny >= H) {
      // Top/bottom: free-slip via specular reflection.
      f[i] = src[base + MIR[i]];
    } else if (solid(nx, ny)) {
      // No-slip wall: halfway bounce-back.
      f[i] = src[base + OPP[i]];
    } else {
      f[i] = src[cellBase(u32(nx), u32(ny), P.width) + i];
    }
  }

  // Macroscopic moments.
  var rho = 0.0;
  var mom = vec2<f32>(0.0, 0.0);
  for (var i = 0u; i < 9u; i++) {
    rho += f[i];
    mom += cvec(i) * f[i];
  }
  let u = mom / max(rho, 1e-6);
  textureStore(field, coord, vec4<f32>(u.x, u.y, rho, length(u)));

  // BGK collision.
  for (var i = 0u; i < 9u; i++) {
    let fe = feq(i, rho, u);
    dst[base + i] = f[i] - P.omega * (f[i] - fe);
  }
}
