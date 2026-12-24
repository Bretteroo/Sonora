// Chiffon: lengths of it let out into a draft, floating across one another, each a color of its own, and where two
// cross, the color between them.
export default { fine: true, source: `
// One length of it: what it lets through of the light behind, and how much it shines, by its folds.
vec3 chVeil(vec2 p, float t, float k, vec3 dye, out float shine) {
  shine = 0.0;
  float a = -0.3 - 0.16 * k + 0.32 * mod(k, 2.0) + 0.05 * sin(0.13 * t + 2.0 * k);
  vec2 q = turn(p - vec2(400.0, 225.0), -a) / 100.0;
  // It snakes, and turns over as it goes, so that it is wide in one place and narrow in the next.
  float x = q.x;
  float mid = 1.02 * (k - 2.0) + 0.42 * sin(0.72 * x - 0.46 * t + 1.9 * k) + 0.2 * sin(1.43 * x + 0.31 * t + 0.8 * k);
  float wide = 0.98 + 0.34 * sin(0.61 * x - 0.35 * t + 2.3 * k) + 0.14 * sin(1.9 * x - 0.6 * t + k);
  float u = (q.y - mid) / wide;
  float d = (1.0 - abs(u)) * wide * 100.0;
  if (d < -1.0) return vec3(1.0);
  // Folds run along it, gathering and opening.
  float w1 = 3.1 * u + 1.1 * sin(0.83 * x - 0.5 * t + k) + 2.0 * k;
  float w2 = 7.3 * u + 1.7 * sin(1.27 * x - 0.72 * t + 2.0 * k) + 0.8 * sin(2.6 * x + 0.4 * t);
  float w3 = 15.0 * u + 2.3 * sin(1.1 * x - 0.9 * t + 3.0 * k);
  float steep = 0.95 * cos(w1) + 0.85 * cos(w2) + 0.6 * cos(w3) * (0.5 + 0.5 * sin(0.9 * x + k));
  // Edge on, there is more of it to look through; flat, and it catches the light.
  float thick = 0.34 + 0.66 * smoothstep(0.3, 2.0, abs(steep));
  float ridge = smoothstep(0.6, 0.0, abs(steep));
  float on = smoothstep(-0.8, 0.8, d);
  shine = on * ridge * (0.45 + 0.55 * sin(w1 + 0.7));
  float hem = smoothstep(2.4, 0.5, abs(d - 1.8));
  float weave = 0.95 + 0.05 * sin(q.x * 190.0) * sin(q.y * 190.0);
  return mix(vec3(1.0), dye, on * clamp(thick * 0.72 * weave + 0.3 * hem, 0.0, 1.0));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.25 * g_pan;
  float sun = exp(-pow(length((q - vec2(170.0, 120.0)) / vec2(420.0, 330.0)), 2.0));
  vec3 col = mix(vec3(0.965, 0.95, 0.955), u_c0, sun);
  float all_ = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    vec3 dye = i == 0 ? u_c4 : i == 1 ? u_c3 : i == 2 ? u_c5 : i == 3 ? u_c1 : u_c2;
    float shine;
    col *= chVeil(q + (0.1 + 0.08 * k) * g_pan, t, k, dye, shine);
    col = mix(col, mix(dye, vec3(1.0), 0.78), 0.42 * shine * (0.6 + 0.4 * sun));
    all_ += shine;
  }
  col = mix(col, vec3(1.0), 0.07 * all_ * sun);
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
