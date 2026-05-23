// Fullscreen pass: sample the field texture and colormap it. No common.wgsl
// prepend (this is a render shader with its own Params layout).

struct Params {
  width:  u32,
  height: u32,
  mode:   u32,
  steps:  u32,
  uIn:    f32,
  omega:  f32,
  _pad0:  f32,
  _pad1:  f32,
};

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var field: texture_2d<f32>;

struct VOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vmain(@builtin(vertex_index) vi: u32) -> VOut {
  // Single oversized triangle covering the viewport.
  var p = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0),
  );
  var o: VOut;
  o.pos = vec4<f32>(p[vi], 0.0, 1.0);
  o.uv = 0.5 * (p[vi] + vec2<f32>(1.0, 1.0));
  return o;
}

// 5-stop speed ramp: dark blue -> cyan -> green -> yellow -> red.
fn ramp(t: f32) -> vec3<f32> {
  let x = clamp(t, 0.0, 1.0);
  let c0 = vec3<f32>(0.0, 0.02, 0.25);
  let c1 = vec3<f32>(0.0, 0.55, 1.0);
  let c2 = vec3<f32>(0.1, 1.0, 0.55);
  let c3 = vec3<f32>(1.0, 0.95, 0.1);
  let c4 = vec3<f32>(1.0, 0.15, 0.05);
  if (x < 0.25) {
    return mix(c0, c1, x / 0.25);
  } else if (x < 0.5) {
    return mix(c1, c2, (x - 0.25) / 0.25);
  } else if (x < 0.75) {
    return mix(c2, c3, (x - 0.5) / 0.25);
  }
  return mix(c3, c4, (x - 0.75) / 0.25);
}

// Diverging blue <- white -> red for signed fields. t in [-1, 1].
fn diverge(t: f32) -> vec3<f32> {
  let a = clamp(t, -1.0, 1.0);
  let white = vec3<f32>(0.96, 0.96, 0.96);
  if (a >= 0.0) {
    return mix(white, vec3<f32>(0.85, 0.12, 0.1), a);
  }
  return mix(white, vec3<f32>(0.12, 0.3, 0.95), -a);
}

@fragment
fn fmain(in: VOut) -> @location(0) vec4<f32> {
  let W = i32(P.width);
  let H = i32(P.height);
  let xc = clamp(i32(in.uv.x * f32(W)), 0, W - 1);
  // Flip Y so row 0 of the field renders at the top of the screen.
  let yc = clamp(i32((1.0 - in.uv.y) * f32(H)), 0, H - 1);

  let s = textureLoad(field, vec2<i32>(xc, yc), 0);

  // Obstacle (flagged w < 0).
  if (s.w < 0.0) {
    return vec4<f32>(0.16, 0.17, 0.2, 1.0);
  }

  if (P.mode == 2u) {
    // Density / pressure deviation from rest.
    return vec4<f32>(diverge((s.z - 1.0) * 8.0), 1.0);
  } else if (P.mode == 1u) {
    // Vorticity = d(uy)/dx - d(ux)/dy via central differences.
    let xr = clamp(xc + 1, 0, W - 1);
    let xl = clamp(xc - 1, 0, W - 1);
    let yt = clamp(yc + 1, 0, H - 1);
    let yb = clamp(yc - 1, 0, H - 1);
    let uyR = textureLoad(field, vec2<i32>(xr, yc), 0).y;
    let uyL = textureLoad(field, vec2<i32>(xl, yc), 0).y;
    let uxT = textureLoad(field, vec2<i32>(xc, yt), 0).x;
    let uxB = textureLoad(field, vec2<i32>(xc, yb), 0).x;
    let curl = 0.5 * (uyR - uyL) - 0.5 * (uxT - uxB);
    return vec4<f32>(diverge(curl * 35.0), 1.0);
  }
  // Speed magnitude, scaled so the inflow sits mid-ramp.
  let sp = s.w / max(P.uIn * 1.8, 1e-4);
  return vec4<f32>(ramp(sp), 1.0);
}
