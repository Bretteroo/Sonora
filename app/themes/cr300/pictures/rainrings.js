// Rain Rings: a pond in the first minute of a shower, looked at straight down: every drop sends out its rings, they
// go through one another and come out the other side, and the sky in the water bends as they pass. A few petals ride
// them.
export default { fine: true, source: `
// A drop: where it fell (xy), how long ago in seconds (z), and how heavy it was (w). Fourteen at a time are looked after.
vec4 rrDrop(float i, float t) {
  float long_ = 5.6;
  float v = t / long_ + i / 14.0 + 0.021 * sin(i * 5.0);
  float n = floor(v);
  vec2 h = hash22(vec2(i * 3.0 + 1.0, mod(n, 131.0)));
  return vec4(-30.0 + 860.0 * h.x, -20.0 + 490.0 * h.y, (v - n) * long_, 0.55 + 0.45 * hash1(i + 17.0 * mod(n, 41.0)));
}
// How the water leans at a place, from all of them.
vec2 rrLean(vec2 p, float t) {
  vec2 lean = vec2(0.0);
  for (int i = 0; i < 14; i++) {
    vec4 d = rrDrop(float(i), t);
    vec2 e = p - d.xy;
    float r = length(e) + 0.01;
    // A train of waves: the front goes out at one pace, the ripples in it close up behind.
    float front = 46.0 * d.z;
    float x = r - front;
    if (x > 9.0 || x < -92.0) continue;
    float train = exp(-pow((x + 21.0) / 25.0, 2.0)) * smoothstep(9.0, 0.0, x);
    float weak = d.w * exp(-d.z * 0.62) * smoothstep(0.0, 0.16, d.z) * 13.0 / sqrt(r + 26.0);
    lean += e / r * weak * train * cos(x * 0.5 + 0.0009 * x * x);
  }
  return lean;
}
float rrPetal(vec2 e, float s) {
  float v = clamp(0.5 + 0.5 * e.y / s, 0.0, 1.0);
  float wide = 1.02 * s * pow(v, 0.62) * sqrt(max(1.0 - v * v * v, 0.0));
  float nick = e.y - s * (0.93 - 0.3 * smoothstep(0.26, 0.0, abs(e.x) / s));
  return max(max((abs(e.x) - wide) * 0.8, nick), -s - e.y);
}
vec3 rrSky(vec2 q, float t) {
  // What is overhead: a pale break in the cloud, blue behind, and something pink a long way down one side.
  vec2 g = q * 0.0043 + vec2(0.012 * t, 0.004 * t) + own(1.0);
  float cloud = fbm3(g + 0.7 * vec2(noise(g * 1.7 + 3.0), noise(g * 1.7 + 8.0)));
  vec3 sky = mix(u_c1, u_c0, smoothstep(0.3, 0.66, cloud));
  sky = mix(sky, u_c2, 0.8 * smoothstep(0.44, 0.24, cloud));
  sky = mix(sky, u_c3, 0.75 * smoothstep(420.0, 60.0, length(q - vec2(120.0, 60.0))) * smoothstep(0.34, 0.6, cloud));
  return mix(sky, u_c4, 0.55 * smoothstep(0.46, 0.7, fbm3(q * 0.0031 + vec2(-0.01 * t, 5.0) + 0.3 * g.yx)));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.15 * g_pan;
  vec2 lean = rrLean(q, t);
  // The wind, hardly there: small waves, three ways at once, and calmer in some places than in others.
  vec2 k1 = vec2(0.062, 0.031);
  vec2 k2 = vec2(-0.038, 0.071);
  vec2 k3 = vec2(0.117, -0.052);
  float calm = 0.35 + 0.65 * smoothstep(0.3, 0.7, noise(q * 0.008 + 0.05 * t));
  lean += calm * (0.36 * k1 * cos(dot(k1, q) - 1.1 * t) + 0.3 * k2 * cos(dot(k2, q) - 1.3 * t + 2.0) + 0.17 * k3 * cos(dot(k3, q) - 1.9 * t + 4.0));
  vec3 col = rrSky(q + 190.0 * lean, t);
  // Where it leans to us it shows deeper water; where it leans to the light, the light.
  float to = dot(lean, vec2(-0.6, -0.8));
  col = mix(col, u_c2 * 0.94, clamp(-0.95 * to, 0.0, 0.8));
  col = mix(col, vec3(1.0), clamp(1.35 * to, 0.0, 1.0));
  spark = -vec3(0.12, 0.08, 0.05) * smoothstep(0.28, 0.75, -to);
  // Where a drop has just gone in: a crown, and the bead that jumps up after it.
  for (int i = 0; i < 14; i++) {
    vec4 d = rrDrop(float(i), t);
    if (d.z > 0.7) continue;
    vec2 e = q - d.xy;
    float r = length(e);
    if (r > 26.0) continue;
    float a = d.z / 0.3;
    float crown = abs(r - 3.0 - 9.0 * sqrt(min(a, 1.0))) - 1.1 * (1.0 - min(a, 1.0));
    col = mix(col, vec3(1.0), 0.9 * smoothstep(0.8, -0.5, crown) * smoothstep(1.0, 0.7, a));
    float bead = r - 2.6 * sin(3.14159 * clamp((d.z - 0.2) / 0.42, 0.0, 1.0));
    col = mix(col, mix(u_c2, vec3(1.0), smoothstep(1.5, -1.5, e.x + e.y)), smoothstep(0.7, -0.4, bead) * step(0.2, d.z));
  }
  // Petals, from a tree that is not in the picture. They go where the water goes, a very little.
  for (int i = 0; i < 9; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f + 2.0, 9.0 + floor(u_seed)));
    vec2 c = vec2(mod(900.0 * h.x + (1.6 + 1.3 * h.y) * t, 900.0) - 50.0, 30.0 + 390.0 * fract(h.y * 3.7 + 0.11 * f) + 6.0 * sin(0.21 * t + 4.0 * f));
    vec2 e = q - c;
    // (Only where one is: the water has to be worked out again at the middle of it.)
    if (dot(e, e) > 900.0) continue;
    vec2 push = rrLean(c, t);
    e -= 9.0 * push;
    e = turn(e, TAU * h.y + 0.12 * sin(0.4 * t + f) + 0.6 * push.x);
    float s = 12.0 + 4.0 * h.x;
    // A petal: narrow where it was held, broad at the other end, with a nick in it.
    float d = rrPetal(e, s);
    float under = rrPetal(e - turn(vec2(2.0, 3.6), TAU * h.y), s);
    col *= 1.0 - 0.15 * smoothstep(3.5, -3.0, under) * smoothstep(-0.4, 0.8, d);
    float v = 0.5 + 0.5 * e.y / s;
    vec3 pet = mix(vec3(1.0, 0.55, 0.67), u_c5, smoothstep(0.0, 0.4, v));
    pet = mix(pet, vec3(1.0, 0.93, 0.95), 0.8 * smoothstep(0.3, 1.0, v));
    // Veins fan out from the narrow end, and it is cupped a little: one side of it is in the light.
    pet *= 0.985 + 0.02 * cos(30.0 * atan(e.x, e.y + 1.35 * s));
    pet *= 1.0 + 0.06 * dot(e / s, turn(vec2(-0.5, -0.86), TAU * h.y));
    col = mix(col, pet, smoothstep(0.6, -0.6, d));
    col = mix(col, vec3(1.0), 0.55 * smoothstep(1.3, 0.2, abs(d + 0.9)));
  }
  return mix(col, u_c0, 0.45 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
