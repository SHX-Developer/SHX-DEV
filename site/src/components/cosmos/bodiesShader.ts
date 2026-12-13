/**
 * Physically shaded celestial bodies for the High / Ultra effects tiers.
 *
 * Each body is one fragment shader drawn into a quad: spheres are ray-intersected
 * analytically, lit by a single distant star, and shadow each other (planet on
 * ring, ring on planet, moon on planet, planet on moon). Nothing is a texture:
 * every surface is procedural, so it never blurs and it moves.
 *
 * Conventions: view space is +x right, +y up, +z towards the viewer. `u_light`
 * points TOWARDS the light. `v_uv` runs -1..1 across the quad, y up.
 */

export const bodiesVertex = /* glsl */ `
attribute vec2 a_pos;
uniform vec2 u_res;
uniform vec3 u_box;
varying vec2 v_uv;
void main(){
  v_uv = a_pos;
  vec2 px = vec2(u_box.x + a_pos.x * u_box.z, u_box.y - a_pos.y * u_box.z);
  gl_Position = vec4(px.x / u_res.x * 2.0 - 1.0, 1.0 - px.y / u_res.y * 2.0, 0.0, 1.0);
}
`;

const prelude = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform float u_time;
uniform vec3  u_light;
uniform float u_px;
uniform float u_detail;
varying vec2  v_uv;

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
  for (int i = 0; i < 5; i++){
    if (float(i) >= 3.0 + u_detail) break;
    v += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return v;
}

vec2 rot2(vec2 v, float a){
  float c = cos(a), s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

// Soft shadow of a sphere (centre c, radius r) on point P, looking along light L.
float sphereShadow(vec3 P, vec3 L, vec3 c, float r){
  vec3 oc = P - c;
  float b = dot(oc, L);
  float disc = b * b - (dot(oc, oc) - r * r);
  if (disc <= 0.0 || b > 0.0) return 1.0;
  return 1.0 - 0.94 * smoothstep(0.0, 0.16 * r, sqrt(disc));
}

void emit(vec3 col, float a){
  gl_FragColor = vec4(col * a, a);
}
`;

/* -------------------------------------------------------------------------- */
/*  Moon — airless, cratered, Lommel–Seeliger shading                          */
/* -------------------------------------------------------------------------- */
export const moonFragment = /* glsl */ `${prelude}
const float RAD = 0.72;

float crater(vec3 q, float scale, float seed){
  vec3 g = q * scale + vec3(seed * 3.1, seed * 1.7, seed * 0.9);
  vec3 ip = floor(g);
  vec3 f = fract(g);
  if (hash(ip + seed) > 0.6) return 0.0;
  vec3 c = vec3(0.32 + 0.36 * hash(ip + seed + 1.7),
                0.32 + 0.36 * hash(ip + seed + 3.1),
                0.32 + 0.36 * hash(ip + seed + 5.3));
  float rad = 0.13 + 0.19 * hash(ip + seed + 7.9);
  float d = length(f - c) / rad;
  float bowl = d < 1.0 ? (d * d - 1.0) * 0.5 : 0.0;
  float rim = 0.3 * exp(-pow((d - 1.0) * 3.4, 2.0));
  return (bowl + rim) * rad / scale * 0.6;
}

float height(vec3 n){
  float a = u_time * 0.02;
  vec3 q = vec3(n.x * cos(a) + n.z * sin(a), n.y, -n.x * sin(a) + n.z * cos(a));
  float h = crater(q, 0.95, 1.0) + 0.8 * crater(q, 2.1, 7.3) + 0.6 * crater(q, 4.6, 13.1);
  if (u_detail > 0.5) h += 0.45 * crater(q, 10.0, 21.7);
  if (u_detail > 1.5) h += 0.3 * crater(q, 21.0, 33.3);
  h += 0.004 * noise(q * 14.0);
  return h;
}

void main(){
  vec2 p = v_uv / RAD;
  float d2 = dot(p, p);
  float r = sqrt(d2);
  float aa = 1.6 / (u_px * RAD);
  float cover = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  if (cover <= 0.0) discard;

  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - d2)));
  vec3 L = normalize(u_light);

  vec3 t1 = normalize(cross(vec3(0.0, 1.0, 0.0), n));
  vec3 t2 = cross(n, t1);
  float e = 0.012;
  float hc = height(n);
  float h1 = height(normalize(n + t1 * e));
  float h2 = height(normalize(n + t2 * e));
  vec3 nb = normalize(n - 1.1 * ((h1 - hc) / e * t1 + (h2 - hc) / e * t2));

  float a = u_time * 0.02;
  vec3 q = vec3(n.x * cos(a) + n.z * sin(a), n.y, -n.x * sin(a) + n.z * cos(a));
  float mare = smoothstep(0.46, 0.6, fbm(q * 1.5 + vec3(3.1, 1.2, 4.4)));
  float albedo = mix(0.66, 0.25, mare);
  albedo *= 0.8 + 0.4 * fbm(q * 8.0);
  albedo *= 1.0 + 0.9 * clamp(hc * 1.5, 0.0, 0.5);

  // Lommel–Seeliger: the Moon is nearly flat-lit, with no limb darkening.
  float mu0 = max(dot(nb, L), 0.0);
  float mu = max(nb.z, 0.04);
  float lit = mu0 / (mu0 + mu);
  float terminator = smoothstep(0.0, 0.1, dot(n, L));

  vec3 sun = vec3(1.0, 0.965, 0.9);
  vec3 col = albedo * sun * lit * 2.35 * terminator;
  col += albedo * vec3(0.5, 0.58, 0.85) * 0.05 * (1.0 - terminator);

  emit(col, cover);
}
`;

/* -------------------------------------------------------------------------- */
/*  Ice giant with a moon: banded methane atmosphere, storm, eclipse shadows   */
/* -------------------------------------------------------------------------- */
export const iceFragment = /* glsl */ `${prelude}
const float RAD = 0.42;

void main(){
  vec2 p = v_uv / RAD;
  float d2 = dot(p, p);
  float r = sqrt(d2);
  float aa = 1.6 / (u_px * RAD);
  vec3 L = normalize(u_light);

  // Moon on a tilted circular orbit (units of the planet radius).
  float ang = u_time * 0.11 + 1.0;
  vec3 mo = 2.0 * vec3(cos(ang), sin(ang) * 0.5, sin(ang) * 0.87);
  float mr = 0.19;

  vec3 pcol = vec3(0.0);   // premultiplied
  float alpha = 0.0;
  float zPlanet = -9.0;

  // ---- planet ----
  float cover = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  if (cover > 0.0){
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - d2)));
    zPlanet = n.z;
    vec3 ax = normalize(vec3(0.34, 0.93, 0.14));
    vec3 e1 = normalize(cross(ax, vec3(0.0, 0.0, 1.0)));
    vec3 e2 = cross(ax, e1);
    float lat = dot(n, ax);
    float lon = atan(dot(n, e2), dot(n, e1));

    float wind = 0.05 + 0.04 * sin(lat * 6.0);
    float la = lon + u_time * wind;
    vec3 pc = vec3(cos(la), sin(la), 0.0);

    float flow = fbm(vec3(pc.xy * 1.3, lat * 2.4));
    float band = 0.5 + 0.5 * sin(lat * 13.0 + flow * 3.2);
    vec3 deep = vec3(0.045, 0.15, 0.58);
    vec3 mid  = vec3(0.12, 0.42, 0.84);
    vec3 pale = vec3(0.5, 0.82, 0.96);
    vec3 base = mix(deep, mid, band);

    // methane cirrus: bright streaks stretched along the winds
    float cirrus = smoothstep(0.56, 0.86, fbm(vec3(pc.xy * 2.2, lat * 15.0 + 5.0)));
    base = mix(base, pale, cirrus * 0.5);

    // the Great Dark Spot and its bright companion cloud
    float dl = mod(lon - (u_time * 0.035 + 1.0) + 3.14159265, 6.2831853) - 3.14159265;
    vec2 sd = vec2(dl * 1.5, (lat + 0.3) * 3.2);
    float spot = exp(-dot(sd, sd) * 2.4);
    base *= 1.0 - 0.6 * spot;
    base = mix(base, pale, 0.55 * exp(-pow(length(sd + vec2(0.0, 0.55)) * 3.0, 2.0)));

    // light: eclipse shadows from the moon, soft terminator, Rayleigh limb
    float ndl = dot(n, L);
    float shade = sphereShadow(n, L, mo, mr);
    float diffuse = smoothstep(-0.18, 0.75, ndl);
    float mu = n.z;
    vec3 c = base * (0.07 + 1.35 * diffuse * shade) * (0.45 + 0.55 * pow(mu, 0.35));
    float limb = pow(1.0 - mu, 2.4);
    c += vec3(0.22, 0.52, 1.0) * limb * (0.15 + 0.85 * smoothstep(-0.35, 0.65, ndl)) * shade;
    pcol = c * cover;
    alpha = cover;
  }

  // ---- atmosphere halo just beyond the limb ----
  if (r > 1.0 - aa && r < 1.35){
    vec2 dir = p / max(r, 0.001);
    float side = smoothstep(-0.6, 0.7, dot(vec3(dir, 0.0), L));
    float halo = exp(-(r - 1.0) * 26.0) * side * 0.65;
    float outside = 1.0 - cover;
    pcol += vec3(0.28, 0.58, 1.0) * halo * outside;
    alpha = alpha + (1.0 - alpha) * halo * outside * 0.9;
  }

  // ---- the moon ----
  vec2 pm = p - mo.xy;
  float md2 = dot(pm, pm);
  float mrr = sqrt(md2);
  float mcover = 1.0 - smoothstep(mr - aa * 1.2, mr, mrr);
  if (mcover > 0.0){
    float zm = mo.z + sqrt(max(0.0, mr * mr - md2));
    if (zm > zPlanet){
      vec3 mn = vec3(pm, sqrt(max(0.0, mr * mr - md2))) / mr;
      vec3 sp = mo + mn * mr;
      float mdl = max(dot(mn, L), 0.0);
      float eclipse = sphereShadow(sp, L, vec3(0.0), 1.0);
      float alb = 0.5 + 0.35 * noise(mn * 6.0 + 2.0) + 0.1 * noise(mn * 17.0);
      vec3 mc = vec3(0.78, 0.74, 0.7) * alb * (mdl / (mdl + max(mn.z, 0.05))) * 2.1 * eclipse;
      mc += vec3(0.25, 0.4, 0.7) * 0.04 * alb;
      pcol = mc * mcover + pcol * (1.0 - mcover);
      alpha = mcover + alpha * (1.0 - mcover);
    }
  }

  if (alpha <= 0.002) discard;
  gl_FragColor = vec4(pcol, min(1.0, alpha));
}
`;

/* -------------------------------------------------------------------------- */
/*  Ringed gas giant: zonal jets, ring system, mutual shadows                  */
/* -------------------------------------------------------------------------- */
export const gasFragment = /* glsl */ `${prelude}
const float RAD = 0.44;

float ringOpacity(float r){
  float c = smoothstep(1.22, 1.28, r) * (1.0 - smoothstep(1.50, 1.54, r)) * 0.17;
  float b = smoothstep(1.52, 1.57, r) * (1.0 - smoothstep(1.92, 1.97, r)) * 0.92;
  float a = smoothstep(2.03, 2.07, r) * (1.0 - smoothstep(2.25, 2.28, r)) * 0.64;
  float o = max(c, max(b, a));
  o *= 1.0 - 0.88 * exp(-pow((r - 2.215) / 0.009, 2.0));
  float ripple = 0.8 + 0.2 * sin(r * 110.0 + 3.0 * sin(r * 31.0));
  return clamp(o * ripple, 0.0, 1.0);
}

vec3 ringColor(float r){
  vec3 inner = vec3(0.5, 0.44, 0.42);
  vec3 b = vec3(0.95, 0.87, 0.8);
  vec3 a = vec3(0.8, 0.74, 0.72);
  vec3 col = mix(inner, b, smoothstep(1.46, 1.6, r));
  col = mix(col, a, smoothstep(1.94, 2.06, r));
  return col * vec3(0.98, 0.95, 1.0);
}

void main(){
  vec2 p = v_uv / RAD;
  float d2 = dot(p, p);
  float r = sqrt(d2);
  float aa = 1.6 / (u_px * RAD);
  vec3 L = normalize(u_light);

  // Spin axis = ring normal, tipped towards the viewer.
  vec3 sA = normalize(vec3(0.16, 0.9, 0.4));
  float side = sign(sA.z) * sign(dot(L, sA));

  vec3 pcol = vec3(0.0);   // premultiplied
  float alpha = 0.0;
  float zPlanet = -9.0;

  float cover = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  if (cover > 0.0){
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - d2)));
    zPlanet = n.z;

    vec3 e1 = normalize(cross(sA, vec3(0.0, 0.0, 1.0)));
    vec3 e2 = cross(sA, e1);
    float lat = dot(n, sA);
    float lon = atan(dot(n, e2), dot(n, e1));

    // zonal jets: neighbouring bands slide past each other at different speeds
    float wind = 0.05 + 0.07 * sin(lat * 8.0 + 1.0);
    float la = lon + u_time * wind;
    vec3 pc = vec3(cos(la), sin(la), 0.0);

    float flow = fbm(vec3(pc.xy * 1.5, lat * 3.0));
    float b = 0.62 * sin(lat * 19.0 + flow * 3.8) + 0.38 * sin(lat * 43.0 + flow * 5.5 + 1.3);
    vec3 zone = vec3(0.83, 0.72, 0.66);
    vec3 belt = vec3(0.6, 0.46, 0.57);
    vec3 base = mix(belt, zone, smoothstep(-0.75, 0.75, b));
    base *= 0.84 + 0.3 * fbm(vec3(pc.xy * 3.2, lat * 40.0));
    // muted, hazy poles
    base = mix(base, vec3(0.52, 0.5, 0.62), smoothstep(0.68, 0.96, abs(lat)) * 0.65);

    // a long-lived storm
    float dl = mod(lon - (u_time * 0.04 + 2.2) + 3.14159265, 6.2831853) - 3.14159265;
    vec2 sd = vec2(dl * 1.7, (lat + 0.33) * 4.4);
    float storm = exp(-dot(sd, sd) * 2.6);
    base = mix(base, vec3(0.62, 0.34, 0.5), storm * 0.65);
    base += 0.12 * exp(-pow(length(sd - vec2(0.0, 0.5)) * 2.4, 2.0));

    // polar hexagon (Ultra)
    if (u_detail > 1.5){
      float psi = acos(clamp(lat, -1.0, 1.0));
      float k = mod(lon + u_time * 0.012, 1.0471976) - 0.5235988;
      float hexR = 0.36 * cos(0.5235988) / cos(k);
      float hex = exp(-pow((psi - hexR) / 0.03, 2.0));
      base = mix(base, vec3(0.36, 0.33, 0.58), hex * 0.55);
    }

    // sunlight, with the ring's shadow combed across the globe
    float ndl = dot(n, L);
    float shadow = 1.0;
    float denom = dot(L, sA);
    if (abs(denom) > 0.02){
      float t = -dot(n, sA) / denom;
      if (t > 0.0){
        vec3 hit = n + L * t;
        float hr = length(hit);
        if (hr > 1.2 && hr < 2.3) shadow = 1.0 - 0.9 * ringOpacity(hr);
      }
    }
    float diffuse = smoothstep(-0.1, 0.55, ndl);
    float mu = n.z;
    vec3 c = base * (0.05 + 1.0 * diffuse * shadow) * (0.55 + 0.45 * pow(mu, 0.3));
    c += vec3(0.95, 0.78, 0.6) * pow(1.0 - mu, 3.0) * 0.12 * diffuse * shadow;
    pcol = c * cover;
    alpha = cover;
  }

  // ---- rings: intersect the (orthographic) view ray with the equatorial plane ----
  if (abs(sA.z) > 0.05){
    float z = -(sA.x * p.x + sA.y * p.y) / sA.z;
    vec3 q = vec3(p, z);
    float rr = length(q);
    if (rr > 1.2 && rr < 2.3){
      float o = ringOpacity(rr);
      if (o > 0.004){
        float psh = sphereShadow(q, L, vec3(0.0), 1.0);
        float facing = side > 0.0 ? 1.0 : 0.16 + 0.55 * (1.0 - o);
        vec3 rc = ringColor(rr) * (0.1 + 1.25 * psh) * facing;
        // fine sparkle of icy particles
        if (u_detail > 1.5) rc *= 0.9 + 0.3 * noise(vec3(q.xy * 90.0, rr * 30.0));
        // in front of the globe it is drawn over it; behind, the globe hides it
        if (q.z > zPlanet){
          pcol = rc * o + pcol * (1.0 - o);
          alpha = o + alpha * (1.0 - o);
        }
      }
    }
  }

  // thin atmospheric rim just beyond the limb
  if (r > 1.0 - aa && r < 1.25){
    vec2 dir = p / max(r, 0.001);
    float lit = smoothstep(-0.5, 0.7, dot(vec3(dir, 0.0), L));
    float halo = exp(-(r - 1.0) * 30.0) * lit * 0.4 * (1.0 - cover);
    pcol += vec3(0.9, 0.75, 0.9) * halo;
    alpha = alpha + (1.0 - alpha) * halo;
  }

  if (alpha <= 0.002) discard;
  gl_FragColor = vec4(pcol, min(1.0, alpha));
}
`;

/* -------------------------------------------------------------------------- */
/*  Spiral galaxy: density-wave arms, differential rotation, dust, HII regions */
/* -------------------------------------------------------------------------- */
export const galaxyFragment = /* glsl */ `${prelude}
void main(){
  vec2 p = v_uv;
  float edge = smoothstep(1.0, 0.8, length(p));
  if (edge <= 0.0) discard;

  float pa = 0.62;
  float inc = 0.46;
  vec2 q = rot2(p, -pa);
  vec2 g = vec2(q.x, q.y / inc) / 0.95;
  float rho = length(g);
  float th = atan(g.y, g.x);
  float t = u_time;

  // Logarithmic spiral density wave. The pattern turns slowly and rigidly;
  // the stars inside it orbit much faster, faster still near the core.
  float pattern = 0.07 * t;
  float wind = log(max(rho, 0.02) / 0.06) * 3.0;
  float warp = 0.4 * (fbm(vec3(g * 2.6, 1.3)) - 0.5);
  float delta = th - wind - pattern + warp;
  float arms = pow(0.5 + 0.5 * cos(2.0 * delta), 1.7);
  float fine = pow(0.5 + 0.5 * cos(4.0 * delta + 1.2), 2.0);
  float armDens = 0.22 + 1.15 * arms + 0.3 * fine;

  float disk = exp(-rho * 3.0) * smoothstep(1.0, 0.5, rho) * smoothstep(0.0, 0.07, rho);
  float dens = disk * armDens;

  // dust lanes trail the inner edge of each arm
  float dust = pow(0.5 + 0.5 * cos(2.0 * (delta + 0.42)), 3.0);
  dust *= smoothstep(0.08, 0.32, rho) * (0.45 + 0.55 * fbm(vec3(g * 6.5, 3.0)));
  dens *= 1.0 - 0.78 * dust;

  vec3 young = vec3(0.56, 0.66, 1.0);
  vec3 old = vec3(1.0, 0.82, 0.58);
  vec3 body = mix(old, young, smoothstep(0.08, 0.62, rho));
  vec3 col = body * dens * 2.3;

  // bulge: round, old and warm, so not squashed by the inclination
  vec2 qb = vec2(q.x, q.y / 0.78);
  float rb = length(qb);
  float bulge = exp(-rb * rb / 0.011) * 1.5 + exp(-rb / 0.1) * 0.3;
  col += vec3(1.0, 0.86, 0.64) * bulge;

  // individual stars in annuli, each rotating at its own orbital speed (flat rotation curve)
  float annulus = floor(rho * 34.0);
  float rc = (annulus + 0.5) / 34.0;
  float om = 0.5 / (rc * 0.95 + 0.1);
  vec2 gr = rot2(g, -om * t * 0.14);
  vec2 cell = gr * 120.0;
  vec2 ic = floor(cell);
  vec2 fc = fract(cell) - 0.5;
  float h = hash(vec3(ic, 3.7));
  float limit = 1.0 - clamp(dens * 0.42 + bulge * 0.16, 0.0, 0.6);
  float star = step(limit, h) * smoothstep(0.42, 0.0, length(fc));
  col += star * mix(vec3(1.0, 0.9, 0.78), vec3(0.72, 0.82, 1.0), smoothstep(0.1, 0.55, rho)) * (1.0 + 2.2 * h);

  if (u_detail > 1.5){
    vec2 cell2 = rot2(g, -om * t * 0.14 + 1.7) * 180.0;
    vec2 ic2 = floor(cell2);
    float h2 = hash(vec3(ic2, 9.1));
    float s2 = step(limit + 0.05, h2) * smoothstep(0.45, 0.0, length(fract(cell2) - 0.5));
    col += s2 * vec3(0.8, 0.85, 1.0) * 0.9;
  }

  // HII regions glow pink where the arms are densest
  float knots = pow(noise(vec3(rot2(g, -0.02 * t) * 52.0, 1.0)), 9.0) * arms * arms;
  col += vec3(1.0, 0.45, 0.78) * knots * 1.7 * smoothstep(0.14, 0.4, rho) * smoothstep(1.0, 0.6, rho);

  // faint stellar halo
  col += vec3(0.4, 0.3, 0.9) * exp(-length(p) * 2.4) * 0.05;

  col = 1.0 - exp(-col * 1.1);
  col *= edge;
  float a = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
  if (a <= 0.002) discard;
  gl_FragColor = vec4(min(col, vec3(a)), a);
}
`;

/* -------------------------------------------------------------------------- */
/*  Pulsar: tilted dipole, lighthouse beams, closed field lines, wind nebula   */
/* -------------------------------------------------------------------------- */
export const pulsarFragment = /* glsl */ `${prelude}
void main(){
  vec2 p = v_uv;
  float r = length(p);
  float edge = smoothstep(1.0, 0.7, r);
  if (edge <= 0.0) discard;

  float period = 2.6;
  float phase = u_time * 6.2831853 / period;

  // Spin axis, 66 degrees off the line of sight; the magnetic axis is tilted 60 degrees from it
  // and so sweeps a cone as the star turns.
  float zeta = 1.15;
  float psi = 0.42;
  vec3 s = vec3(sin(zeta) * cos(psi), sin(zeta) * sin(psi), cos(zeta));
  vec3 e1 = normalize(cross(s, vec3(0.0, 0.0, 1.0)));
  vec3 e2 = cross(s, e1);
  float alpha = 1.05;
  vec3 m = cos(alpha) * s + sin(alpha) * (cos(phase) * e1 + sin(phase) * e2);

  // the lighthouse: a flash whenever either pole swings through the line of sight
  float pulse = exp(-pow(acos(clamp(m.z, -1.0, 1.0)) / 0.34, 2.0))
              + exp(-pow(acos(clamp(-m.z, -1.0, 1.0)) / 0.34, 2.0));

  vec3 col = vec3(0.0);

  // ---- pulsar wind nebula: equatorial torus + polar jets, brighter on the approaching side ----
  vec2 sp = normalize(s.xy);
  vec2 sn = vec2(-sp.y, sp.x);
  float ua = dot(p, sn);
  float ub = dot(p, sp) / max(abs(s.z), 0.3);
  float rt = length(vec2(ua, ub));
  float fil = pow(fbm(vec3(p * 4.5, u_time * 0.04)), 2.4);
  float torus = exp(-pow((rt - 0.34) / 0.07, 2.0)) * (0.55 + 1.1 * fil) * (1.0 + 0.55 * sign(ua) * s.z);
  float jet = exp(-pow(ua / (0.025 + 0.1 * abs(dot(p, sp))), 2.0)) * exp(-abs(dot(p, sp)) * 2.4) * 0.55;
  float shell = exp(-pow((r - 0.72) / 0.16, 2.0)) * fil * 0.8;
  col += vec3(0.38, 0.5, 1.0) * torus * 0.55;
  col += vec3(0.6, 0.78, 1.0) * jet * 0.45;
  col += vec3(0.62, 0.34, 0.98) * shell * 0.34;
  col += vec3(0.4, 0.45, 1.0) * exp(-r * r / 0.05) * 0.28;

  // ---- closed dipole field lines, turning with the magnet ----
  vec2 ax = m.xy;
  float axl = length(ax);
  vec2 dh = axl > 0.05 ? ax / axl : vec2(1.0, 0.0);
  vec2 perp = vec2(-dh.y, dh.x);
  float across = dot(p, perp);
  float Lval = max(r * r * r / (across * across + 0.0016), 0.0001);
  float lc = 0.4;
  float k = log(Lval / 0.04) / log(1.32);
  float lines = exp(-pow((fract(k) - 0.5) / 0.09, 2.0));
  float closed = smoothstep(lc, lc * 0.78, Lval) * smoothstep(0.02, 0.09, r);
  col += vec3(0.5, 0.78, 1.0) * lines * closed * 0.5 * (0.6 + 0.4 * pulse);

  // the light cylinder, where the field would have to move at the speed of light
  col += vec3(0.7, 0.6, 1.0) * exp(-pow((r - 0.4) / 0.006, 2.0)) * 0.22;

  // ---- the two beams ----
  for (int i = 0; i < 2; i++){
    vec3 d = i == 0 ? m : -m;
    vec2 d2 = d.xy;
    float len2 = length(d2);
    if (len2 > 0.04){
      vec2 dn = d2 / len2;
      float along = dot(p, dn);
      float side = dot(p, vec2(-dn.y, dn.x));
      float reach = 0.18 + 0.82 * len2;
      float w = 0.012 + 0.16 * max(along, 0.0);
      float beam = exp(-pow(side / w, 2.0)) * smoothstep(0.0, 0.04, along)
                 * exp(-max(along, 0.0) / (reach * 0.7)) * (0.016 / w);
      float toward = 0.5 + 0.9 * max(d.z, 0.0);
      vec3 bc = mix(vec3(0.82, 0.94, 1.0), vec3(0.6, 0.4, 1.0), smoothstep(0.0, reach, along));
      col += bc * beam * toward * 1.8;
    }
  }

  // ---- the star ----
  float core = exp(-pow(r / 0.024, 2.0)) * 2.6 + 0.014 / (r + 0.012);
  col += vec3(0.78, 0.9, 1.0) * core * (0.85 + 1.5 * pulse);
  col += vec3(0.55, 0.62, 1.0) * pulse * exp(-r * r / 0.06) * 0.9;

  // a shock ring leaves with every turn, one per pole
  float f1 = fract(u_time / period);
  float f2 = fract(u_time / period + 0.5);
  col += vec3(0.7, 0.62, 1.0) * exp(-pow((r - f1 * 0.95) / 0.014, 2.0)) * pow(1.0 - f1, 2.0) * 0.55;
  col += vec3(0.5, 0.72, 1.0) * exp(-pow((r - f2 * 0.95) / 0.014, 2.0)) * pow(1.0 - f2, 2.0) * 0.4;

  col *= edge;
  float a = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
  if (a <= 0.002) discard;
  gl_FragColor = vec4(min(col, vec3(a)), a);
}
`;

export const BODY_SHADERS = {
  moon: moonFragment,
  ice: iceFragment,
  ringed: gasFragment,
  galaxy: galaxyFragment,
  pulsar: pulsarFragment,
} as const;

/** Half-extent of each body's quad, in units of half its configured size. */
export const BODY_REACH = { moon: 1.12, ice: 1.4, ringed: 1.5, galaxy: 1.0, pulsar: 1.0 } as const;
