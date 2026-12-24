// Balloon Fiesta: hot-air balloons going up on a still morning, near and far, their stripes in the
// colors of what plays, each lit from inside for a moment when its burner is opened.
export default { fine: true, source: `
// Half the width of a balloon at v, from -1 at its crown to 1.32 at its mouth.
float bagHalf(float v) {
  return v < 0.28 ? sqrt(max(1.0 - v * v, 0.0)) : mix(0.96, 0.17, pow(clamp((v - 0.28) / 1.04, 0.0, 1.0), 1.12));
}
vec3 bagPaint(float gore, float v, float kind) {
  float i = floor(gore);
  float two = mod(i, 2.0);
  vec3 white = vec3(1.0, 0.98, 0.94);
  if (kind < 0.25) return mix(u_c2, u_c3, two);
  if (kind < 0.5) { float w = mod(i, 3.0); return w < 0.5 ? u_c4 : w < 1.5 ? white : u_c3; }
  if (kind < 0.75) {
    // A band of chevrons round its waist.
    float z = v + 0.16 * abs(2.0 * fract(gore * 0.5) - 1.0) - 0.05;
    return abs(z) < 0.12 ? white : abs(z) < 0.3 ? u_c3 : z < 0.0 ? u_c4 : u_c2;
  }
  return mod(i + floor(v * 5.0 + 8.0), 2.0) < 0.5 ? u_c2 : white;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y / H;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.95, y));
  vec2 sun = vec2(700.0, 372.0);
  col = mix(col, vec3(1.0, 0.95, 0.84), 0.75 * exp(-distance(p, sun) / 170.0));
  // Low hills in the haze.
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float x = (p.x + (0.08 + 0.1 * f) * g_pan.x) * (0.0035 + 0.001 * f) + own(f).x;
    float top = 0.845 + 0.05 * f - 0.09 * fbm3(vec2(x, 4.0 + f)) + 0.012 * noise(vec2(x * 11.0, f));
    vec3 land = mix(mix(u_c5, u_c1, 0.55), u_c5 * 0.93, 0.5 * f);
    col = mix(col, mix(land, u_c1, 0.5 * smoothstep(top, top + 0.11, y)), smoothstep(top - 0.002, top + 0.002, y));
  }
  for (int i = 0; i < 10; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f, 3.0 + floor(u_seed)));
    float near = f / 9.0;
    float R = 13.0 + 58.0 * near * near + 5.0 * h.x;
    float span = H + 5.0 * R + 60.0;
    // Each goes up at its own pace, and wanders with what air there is.
    float rise = mod(t * (2.6 + 6.5 * near) + h.y * span, span);
    vec2 at = vec2(mod(0.618 * f + 0.09, 1.0) * 740.0 + 30.0 + (10.0 + 24.0 * near) * sin(t * 0.045 + 6.0 * h.x), H + 1.6 * R - rise);
    at += (0.1 + 0.6 * near) * g_pan;
    vec2 d = turn(p - at, 0.045 * sin(t * 0.21 + 5.0 * h.y)) / R;
    if (abs(d.x) > 1.15 || d.y < -1.1 || d.y > 2.0) continue;
    float px = 0.8 / R;
    float w = bagHalf(d.y);
    vec3 look = vec3(0.0);
    float there = 0.0;
    if (d.y < 1.32) {
      float u = d.x / max(w, 0.02);
      there = smoothstep(px, -px, abs(d.x) - w) * smoothstep(px, -px, d.y - 1.32);
      float a = asin(clamp(u, -1.0, 1.0));
      float gore = (a / 3.14159265 + 0.5) * 8.0 + 0.16 * t * (h.x - 0.5) + 8.0 * h.y;
      look = bagPaint(gore, d.y, hash1(f + 4.0));
      // Each gore swells between its seams.
      float swell = abs(fract(gore) - 0.5);
      look *= 1.0 - 0.16 * smoothstep(0.3, 0.5, swell);
      // Lit from the low sun at the right; its own shade at the left and under it.
      float lit = 0.5 + 0.5 * dot(vec2(u, d.y * 0.75), vec2(0.74, 0.35));
      look *= 0.7 + 0.5 * lit;
      look = mix(look, vec3(1.0), 0.32 * exp(-pow((u - 0.42) / 0.2, 2.0) - pow((d.y + 0.3) / 0.45, 2.0)));
      // The burner: a warm light inside, from the mouth up.
      float burn = smoothstep(0.7, 0.85, noise(vec2(t * 0.55, 7.0 * f))) * (0.8 + 0.2 * sin(t * 23.0 + f));
      look = mix(look, look * vec3(1.3, 1.12, 0.8) + vec3(0.28, 0.16, 0.0), burn * smoothstep(-0.8, 1.25, d.y));
      spark += vec3(0.5, 0.35, 0.12) * burn * there * exp(-length((d - vec2(0.0, 1.3)) * vec2(3.2, 2.0)) * 2.4);
    }
    // The basket and its lines.
    float basket = max(abs(d.x) - 0.115, abs(d.y - 1.72) - 0.1);
    float line = max(abs(abs(d.x) - mix(0.16, 0.11, (d.y - 1.32) / 0.3)) - 0.6 * px, max(1.32 - d.y, d.y - 1.62));
    float hung = max(smoothstep(px, -px, basket), 0.6 * smoothstep(px, 0.0, line));
    look = mix(look, vec3(0.42, 0.3, 0.2), hung * (1.0 - there));
    there = max(there, hung);
    // The far ones are paler for the air between.
    look = mix(look, mix(u_c1, u_c0, 0.4), 0.52 * (1.0 - near));
    col = mix(col, look, there);
  }
  return col;
}
` }
