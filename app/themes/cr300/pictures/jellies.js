// Moon Jellies: jellyfish going up through deep water, near and far, each bell closing and opening
// as it swims and its long threads trailing after it, lit from within.
export default { fine: true, source: `
// One jellyfish: its bell R across its half, its light as color, what of it is bright past the bound in w.
vec4 jelly(vec2 p, vec2 at, float R, float lean, float beat, float k, float t) {
  vec2 q = turn(p - at, -lean) / R;
  if (abs(q.x) > 1.7 || q.y < -1.25 || q.y > 4.2) return vec4(0.0);
  float px = 1.0 / R;
  float shut = 0.5 + 0.5 * sin(beat);
  shut *= shut;
  float w = 1.04 - 0.24 * shut;
  float tall = 0.72 + 0.24 * shut;
  vec3 col = vec3(0.0);
  float hot = 0.0;
  float X = q.x / w;
  float Y = q.y / tall;
  float rho = length(vec2(X, min(Y, 0.0)));
  float hem = 0.1 * (1.0 - X * X) + 0.02 * cos(X * 24.0) + 0.05 * shut;
  float bell = smoothstep(px, -px, (rho - 1.0) * 0.8) * smoothstep(px, -px, q.y - hem);
  if (bell > 0.0) {
    float skin = pow(clamp(rho, 0.0, 1.0), 5.0);
    // The canals that run down it from its crown, seen on a round thing.
    float round_ = X / max(sqrt(max(1.0 - Y * Y, 0.02)), 0.12);
    float ribs = 0.5 + 0.5 * cos(asin(clamp(round_, -1.0, 1.0)) * 13.0);
    float low = smoothstep(-0.35, 0.05, q.y);
    vec3 body = u_c2 * (0.1 + 0.42 * skin + 0.1 * low + 0.09 * ribs * smoothstep(-0.8, 0.0, q.y));
    // The four rings in its middle.
    for (int i = 0; i < 4; i++) {
      float a = 0.785 + 1.5708 * float(i) + 0.4 * sin(t * 0.05 + k);
      vec2 o = q - vec2(0.3 * cos(a) * w, -0.33 * tall + 0.1 * sin(a));
      float ring = abs(length(o * vec2(1.0, 1.5)) - 0.15);
      // Each open toward the middle, a horseshoe and not a ring.
      float open = smoothstep(-0.9, 0.2, dot(normalize(o + 0.0001), vec2(cos(a), -sin(a))));
      body += u_c3 * (0.3 * open * exp(-ring * ring / 0.0026) + 0.13 * exp(-ring / 0.1));
    }
    col += body * bell;
    hot += bell * (0.45 * skin * skin + 0.35 * exp(-pow((q.y - hem + 0.02) / 0.02, 2.0)));
  }
  float y = q.y - hem * 0.5;
  if (y > -0.02) {
    // The threads from its hem, each its own length, and the waves that run down them.
    float len = 2.3 + 1.2 * hash1(k + 2.0);
    float fade = smoothstep(len, 0.2, y);
    for (int i = 0; i < 9; i++) {
      float f = float(i) / 8.0 * 2.0 - 1.0;
      float x = 0.93 * w * f * (1.0 - 0.1 * y) + (0.02 + 0.075 * y) * sin(3.0 * y - 1.5 * t - 0.5 * beat + 2.4 * float(i) + k) + 0.05 * y * y * sin(0.31 * t + k);
      float o = (q.x - x) * R;
      float mine = fade * smoothstep(1.0, 0.55, y / (len * (0.6 + 0.4 * hash1(float(i) + 9.0 * k))));
      float line = exp(-o * o / 0.9);
      col += (0.27 * line + 0.05 * exp(-abs(o) / 4.0)) * mine * mix(u_c2, u_c3, clamp(0.35 * y, 0.0, 1.0));
      hot += 0.05 * line * mine;
    }
    // The frilled arms under its middle.
    for (int i = 0; i < 3; i++) {
      float f = float(i) - 1.0;
      float x = 0.15 * f + 0.1 * (0.3 + y) * sin(2.1 * y - 1.1 * t + 1.9 * f + k);
      float wide = 0.1 * smoothstep(1.75, 0.0, y) * (1.0 + 0.45 * sin(19.0 * y - 2.0 * t + 3.0 * f));
      float o = abs(q.x - x) - wide;
      col += mix(u_c3, u_c4, 0.3) * smoothstep(0.02 + px, -px, o) * (0.1 + 0.2 * smoothstep(-0.05, 0.0, o)) * smoothstep(1.75, 0.7, y);
    }
  }
  return vec4(col, hot);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  float y = p.y / H;
  vec3 col = mix(u_c1, u_c0, smoothstep(-0.25, 0.85, y + 0.12 * sin(p.x * 0.004 + 1.0)));
  // Light comes down from the surface in shafts that waver.
  float slant = (p.x + 0.55 * p.y) / 140.0;
  float shaft = noise(vec2(slant + t * 0.05, t * 0.09)) * noise(vec2(slant * 2.7 - t * 0.07, 3.0 + t * 0.05));
  col += u_c1 * 0.75 * smoothstep(0.2, 0.7, shaft) * smoothstep(0.95, 0.0, y);
  spark = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f, 7.0 + floor(u_seed)));
    float near = f / 5.0;
    float R = 21.0 + 60.0 * near * near + 10.0 * h.x;
    float beat = t * (1.35 - 0.6 * near) + 9.0 * h.y;
    float span = H + 6.0 * R;
    // It rises in strokes: quicker as the bell closes, then gliding.
    float rise = t * (5.0 + 8.0 * near) + 0.13 * R * sin(beat - 1.2) + h.x * span;
    vec2 at = vec2(mod(0.618 * f + 0.33, 1.0) * 720.0 + 40.0 + 26.0 * sin(t * 0.09 + 5.0 * h.y), H + 1.3 * R - mod(rise, span));
    at += (0.1 + 0.55 * near) * g_pan;
    vec4 j = jelly(p, at, R, 0.24 * sin(t * 0.11 + 6.0 * h.x) + 0.1, beat, f, t);
    float light = (0.35 + 0.65 * near) * (1.0 + 0.5 * u_move.w);
    col += light * j.rgb;
    spark += light * u_c4 * 0.2 * j.w;
    col += light * u_c2 * 0.05 * exp(-distance(p, at) / (1.3 * R));
  }
  // Motes in the water, sinking.
  vec2 g = (p + vec2(8.0 * sin(t * 0.13), -4.0 * t) + 0.3 * g_pan) / 34.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell + 3.0);
  spark += u_c4 * 0.13 * step(0.6, h.x) * h.y * smoothstep(0.05, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 11.0)));
  return col;
}
` }
