export const blackHoleVertex = /* glsl */ `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

/**
 * Ray-marched Schwarzschild black hole with a turbulent, Doppler-beamed
 * accretion disk in a violet palette. Output is premultiplied-alpha so the
 * event horizon occludes the starfield behind it while lensed light stays
 * additive.
 */
export const blackHoleFragment = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  u_res;
uniform float u_time;
uniform vec3  u_cam;
uniform vec2  u_center;
uniform float u_fov;
uniform float u_steps;
uniform float u_fade;
uniform float u_roll;
uniform float u_detail;
// Render pixels that span one viewport height (the canvas may be a crop of the viewport).
uniform float u_ref;
// 0..1: how much of the hole exists. The whole picture is scaled about the hole's centre.
uniform float u_zoom;
// 0..1 birth ripple phase (1 = finished): a pinch of spacetime that runs out from the centre.
uniform float u_ripple;
// Ray-march step multiplier (phones take fewer, longer steps).
uniform float u_stepScale;
// 1 when the canvas is a crop that ends above the viewport bottom: fade the cut edge.
uniform float u_crop;

// x*x, never pow(x, 2.0): pow with a negative base is undefined in GLSL (NaN on some drivers).
float sq(float x){
  return x * x;
}

float hash(vec3 p){
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x){
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

// Everything behind the hole, sampled along the *bent* ray: pinprick stars and a
// faint nebula. Because it is looked up by the deflected direction, the lens
// stretches it into arcs and an Einstein ring, and rotating the camera sweeps
// the whole warped sky around the shadow.
vec3 lensedSky(vec3 dir){
  vec3 col = vec3(0.0);
  for (int i = 0; i < 3; i++){
    if (u_detail < 0.5 && i > 0) break;
    float fi = float(i);
    float scale = 240.0 + fi * 190.0;
    vec3 p = dir * scale;
    vec3 ip = floor(p);
    float h = hash(ip + fi * 11.7);
    if (h > 0.985 + fi * 0.004){
      vec3 fp = fract(p) - 0.5;
      float b = pow(smoothstep(0.5, 0.0, length(fp)), 5.0);
      float tw = 0.7 + 0.3 * sin(u_time * (1.0 + h * 4.0) + h * 30.0);
      vec3 tint = mix(vec3(0.75, 0.7, 1.0), vec3(1.0, 0.82, 0.95), hash(ip + 3.3));
      col += b * tw * tint * (1.3 + h * 1.6 - fi * 0.25);
    }
  }
  if (u_detail < 0.5) return col;
  float n = fbm(dir * 2.6 + vec3(1.3, 4.1, 2.2));
  float cloud = smoothstep(0.42, 0.84, n);
  vec3 neb = mix(vec3(0.34, 0.1, 0.8), vec3(0.16, 0.3, 0.96), noise(dir * 5.0));
  col += neb * cloud * 0.4;
  return col;
}

vec3 diskColor(vec3 pos, vec3 vel){
  float r = length(pos.xz);
  float inner = 2.2;
  float outer = 9.2;
  if (r < inner || r > outer) return vec3(0.0);

  float t = (r - inner) / (outer - inner);
  float ang = atan(pos.z, pos.x);

  // Keplerian shear: gas near the horizon orbits far faster than the outer rim
  // (angular speed ~ r^-1.5), so the streaks visibly slide past each other.
  // Two phase-shifted copies cross-fade so the winding never grows unbounded.
  float cyc = 9.0;
  float ta = mod(u_time, cyc);
  float tb = mod(u_time + cyc * 0.5, cyc);
  float wa = 1.0 - abs(1.0 - 2.0 * ta / cyc);
  float om = 1.15 * pow(inner / r, 1.5);
  float pa = ang - om * ta;
  float pb = ang - om * tb;
  vec2 ca = vec2(cos(pa), sin(pa));
  vec2 cb = vec2(cos(pb), sin(pb));
  float tex = mix(fbm(vec3(cb * 3.1, r * 2.1 + 7.0)), fbm(vec3(ca * 3.1, r * 2.1)), wa);
  tex = clamp((tex - 0.5) * 1.3 + 0.5, 0.0, 1.0);
  float bands = mix(noise(vec3(cb * 5.5, r * 7.0 + 3.0)), noise(vec3(ca * 5.5, r * 7.0)), wa);
  bands = 0.6 + 0.4 * bands;

  // Ring structure: fine concentric lanes, three bold bright rings and two
  // dark gaps (Cassini-style), so the disk reads as a system of rings.
  float lanes = 0.8 + 0.2 * sin(r * 24.0 + noise(vec3(r * 3.0, 4.0, 0.0)) * 6.0);
  float ringA = exp(-sq((r - 3.1) * 5.0));
  float ringB = exp(-sq((r - 4.9) * 4.0));
  float ringC = exp(-sq((r - 7.2) * 3.2));
  float gapA  = exp(-sq((r - 4.0) * 8.0));
  float gapB  = exp(-sq((r - 6.2) * 7.0));
  float structure = lanes * (1.0 + 0.85 * ringA + 0.55 * ringB + 0.4 * ringC);
  structure *= 1.0 - 0.72 * gapA - 0.6 * gapB;

  // White-hot lip right at the inner edge.
  float lip = exp(-sq((r - inner) * 4.5));

  vec3 hot  = vec3(0.96, 0.80, 1.00);
  vec3 mid  = vec3(0.58, 0.26, 1.00);
  vec3 cool = vec3(0.26, 0.05, 0.62);
  vec3 col = mix(hot, mid, smoothstep(0.0, 0.42, t));
  col = mix(col, cool, smoothstep(0.38, 1.0, t));
  col = mix(col, vec3(0.92, 0.74, 1.0), lip * 0.42);

  float bright = (1.0 - smoothstep(0.0, 1.0, t));
  bright *= 0.55 + 0.95 * tex;
  bright *= bands;
  bright *= structure;
  bright += lip * 0.5;

  // Hot spots: dense clumps orbiting at their own Keplerian speed, smeared into
  // comet-like arcs trailing behind the motion.
  if (u_detail > 0.5){
    for (int i = 0; i < 3; i++){
      float fi = float(i);
      float ri = 3.0 + fi * 1.55 + 0.25 * sin(fi * 5.0);
      float oi = 1.15 * pow(inner / ri, 1.5);
      float da = mod(ang - (fi * 2.1 + oi * u_time) + 3.14159265, 6.2831853) - 3.14159265;
      float len = da < 0.0 ? 1.7 : 0.4;
      float spot = exp(-sq((r - ri) / 0.17)) * exp(-sq(da * ri / len));
      bright += spot * 1.1 * (1.0 - t * 0.5);
    }
  }

  bright *= smoothstep(1.0, 0.82, t);
  bright *= smoothstep(0.0, 0.08, t);

  vec3 orbitDir = normalize(vec3(-pos.z, 0.0, pos.x));
  float doppler = dot(orbitDir, normalize(vel));
  float beam = clamp(1.0 + 0.95 * doppler, 0.22, 2.3);
  col = mix(col, col + vec3(0.05, 0.32, 0.62), max(0.0, doppler) * 0.6);
  col = mix(col, col * vec3(1.15, 0.55, 0.9), max(0.0, -doppler) * 0.55);

  return col * bright * beam * 1.9;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - u_center * u_res) / u_ref;
  float cr = cos(u_roll);
  float sr = sin(u_roll);
  uv = mat2(cr, -sr, sr, cr) * uv;

  // Birth ripple: a ring of pinched space runs out from the centre while the hole opens.
  if (u_ripple < 0.999){
    float front = u_ripple * 1.7;
    float bump = exp(-sq((length(uv) / max(u_zoom, 0.05) - front) / 0.17));
    uv *= 1.0 - 0.075 * (1.0 - u_ripple) * bump;
  }
  // Appear / vanish by scaling the whole picture about the hole.
  uv /= max(u_zoom, 0.015);

  // Past this radius the soft edge below multiplies everything by zero: don't march those pixels.
  if (dot(uv, uv) > 1.85) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 ro = u_cam;
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd + (uv.x * right + uv.y * up) * u_fov);

  vec3 pos = ro;
  vec3 vel = rd;
  vec3 h = cross(pos, vel);
  float h2 = dot(h, h);

  // Impact parameter of this ray: the shadow is exactly the set of rays with b below the
  // critical value 3*sqrt(3)/2 (in units of the horizon radius). Using it directly gives the
  // shadow a perfectly round, anti-aliased edge however coarse the render resolution is.
  float b = sqrt(h2);
  const float B_CRIT = 2.598;
  // Far from the hole the path is nearly straight: the step may grow with the radius for longer.
  const float STEP_MAX = 5.0;
  float aa = 1.15 * length(u_cam) * u_fov / (u_ref / max(u_zoom, 0.015));

  vec3 color = vec3(0.0);
  vec3 haze = vec3(0.0);
  float transmit = 1.0;
  bool captured = false;

  for (int i = 0; i < 220; i++){
    if (float(i) >= u_steps) break;
    float r = length(pos);

    if (r < 1.0){ captured = true; break; }
    if (r > 26.0 && dot(pos, vel) > 0.0) break;

    float stepLen = 0.17 * clamp(r * 0.24, 0.32, STEP_MAX) * u_stepScale;
    vec3 prev = pos;

    float r2 = r * r;
    vec3 acc = (-1.5 * h2 / (r2 * r2 * r)) * pos;
    vel += acc * stepLen;
    pos += vel * stepLen;

    float rr = length(pos.xz);
    if (u_detail > 0.5 && rr > 2.0 && rr < 10.5){
      float k = (rr - 2.0) / 8.5;
      float slab = exp(-sq(pos.y / (0.14 + 0.07 * rr)));
      vec3 hz = mix(vec3(0.62, 0.34, 1.0), vec3(0.3, 0.08, 0.74), k);
      haze += hz * slab * pow(1.0 - k, 1.6) * stepLen * 0.11 * transmit;
    }

    if (prev.y * pos.y < 0.0){
      float f = prev.y / (prev.y - pos.y);
      vec3 hit = mix(prev, pos, f);
      vec3 dc = diskColor(hit, vel);
      float dens = clamp(length(dc) * 0.6, 0.0, 1.0);
      color += dc * transmit;
      transmit *= (1.0 - dens * 0.85);
    }
  }

  // A ray that ran out of steps while still circling close to the hole is one of the rays that
  // hug the critical orbit: it has no meaningful exit direction. Inside the critical impact
  // parameter it is part of the shadow; outside it only contributes the photon ring below.
  // The shadow itself is decided by the impact parameter alone (the march only supplies what the
  // ray passed on the way), so its edge is a perfect circle at any resolution or step count.
  bool inShadow = b < B_CRIT;
  bool exhausted = !captured && length(pos) < 25.0;
  if (captured && !inShadow) { captured = false; exhausted = true; }
  if (!captured && inShadow) captured = true;

  // Fog in front of the horizon must not lift the shadow: a ray that fell in carries almost none.
  color += haze * (captured ? 0.12 : 1.0);

  if (!captured){
    // Fade the warped sky in only around the hole so it melts into the page.
    float rs = 2.8 / (length(u_cam) * u_fov);
    float sky = smoothstep(7.5, 2.0, length(uv) / rs);
    if (!exhausted) color += lensedSky(normalize(vel)) * transmit * sky;

    // Photon ring: the stack of higher-order images piling up on the critical orbit. It is a
    // hair-thin line that hugs the shadow, brighter on the side the gas is rushing towards
    // us, and it carries no halo: the glow belongs to the disk, not to the shadow.
    float side = 0.5 + 0.5 * clamp(uv.x / max(length(uv), 0.0001), -1.0, 1.0);
    float ring = exp(-sq((b - B_CRIT - 0.015) / max(0.055, aa * 1.8)));
    ring += 0.04 * exp(-sq((b - B_CRIT) / 0.35));
    color += vec3(0.84, 0.7, 1.0) * ring * (0.1 + 0.3 * side) * transmit;
  }

  color = color / (color + vec3(1.0));
  color = pow(color, vec3(0.72));

  float alpha = max(max(color.r, color.g), color.b);
  alpha = max(alpha, 1.0 - transmit);

  // The shadow is opaque and black (only the disk passing in front of it is drawn over it).
  // Its rim is anti-aliased analytically: pixels straddling the critical radius get partial
  // coverage, so the disc is crisp but never stair-stepped.
  float cover = 1.0 - smoothstep(B_CRIT - aa * 1.4, B_CRIT + aa * 1.4, b);
  alpha = max(alpha, cover);

  // Soft fall-off towards the viewport edges so the lensing never crops hard.
  float edge = smoothstep(1.35, 0.55, length(uv));
  float cut = mix(1.0, smoothstep(0.0, 0.12, gl_FragCoord.y / u_res.y), u_crop);
  edge *= cut;
  color *= edge;
  alpha *= edge;

  gl_FragColor = vec4(color, alpha) * u_fade;
}
`;
