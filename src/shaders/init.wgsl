// Seed the distribution buffer with the equilibrium for a uniform flow
// u = (uIn, 0), rho = 1. Also primes the field texture for the first frame.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> dst: array<f32>;
@group(0) @binding(2) var<storage, read> mask: array<u32>;
@group(0) @binding(3) var field: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= P.width || gid.y >= P.height) {
    return;
  }
  let x = gid.x;
  let y = gid.y;
  let base = cellBase(x, y, P.width);
  let coord = vec2<i32>(i32(x), i32(y));

  if (mask[y * P.width + x] != 0u) {
    // Solid cell: equilibrium at rest, flagged with w < 0 for the renderer.
    for (var i = 0u; i < 9u; i++) {
      dst[base + i] = feq(i, 1.0, vec2<f32>(0.0, 0.0));
    }
    textureStore(field, coord, vec4<f32>(0.0, 0.0, 1.0, -1.0));
    return;
  }

  let u = vec2<f32>(P.uIn, 0.0);
  for (var i = 0u; i < 9u; i++) {
    dst[base + i] = feq(i, 1.0, u);
  }
  textureStore(field, coord, vec4<f32>(u.x, u.y, 1.0, length(u)));
}
