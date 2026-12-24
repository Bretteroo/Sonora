// Cyanotype: ferns and grasses laid on treated paper and left in the sun, and the paper washed blue.
export default { kit: true, source: `
float cyFrond(vec2 p, vec2 a, float dir, float len_, float bend, float wide) {
  // A stem that curves, with leaflets both sides, shorter toward the tip.
  vec2 q = turn(p - a, dir);
  q.x -= bend * q.y * q.y / len_;
  float v = q.y / len_;
  if (v < -0.02 || v > 1.05) return 9.0;
  float d = abs(q.x) - 0.9 * (1.1 - v);
  float gap = 6.6;
  float s = sign(q.x);
  float x = abs(q.x);
  float y = q.y - x * 0.52 + (s > 0.0 ? 0.0 : 0.5 * gap);
  float k = floor(y / gap);
  float at = k * gap / len_;
  float reach = wide * sin(3.1416 * clamp(0.1 + 0.9 * at, 0.0, 1.0)) * (1.0 - 0.35 * at);
  float u = x / max(reach, 0.01);
  float half_ = gap * 0.42 * sqrt(max(1.0 - u * u, 0.0)) * (0.82 + 0.18 * cos(x * 2.1));
  if (at > 0.03 && u < 1.0) d = min(d, abs(y - (k + 0.5) * gap) - half_);
  return d;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  // Brushed on, so its edges are ragged, and thin in streaks.
  float brush = noise(vec2(p.x * 0.012, p.y * 0.4)) * 0.5 + noise(vec2(p.x * 0.03, p.y * 1.1)) * 0.5;
  float paper = noise(p * 0.7) * 0.5 + noise(p * 1.6) * 0.5;
  vec3 col = mix(u_c1, u_c2, 0.3 + 0.5 * fbm3(p * 0.005 + 2.0) + 0.24 * (brush - 0.5));
  col = mix(col, u_c0, 0.4 * smoothstep(200.0, 760.0, length(p - vec2(170.0, 140.0))));
  float white = 0.0;
  float ghost = 0.0;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    vec2 a = i == 0 ? vec2(30.0, 470.0) : i == 1 ? vec2(262.0, 480.0) : i == 2 ? vec2(330.0, -20.0) : i == 3 ? vec2(560.0, 480.0) : i == 4 ? vec2(820.0, 300.0) : vec2(700.0, -30.0);
    float dir = i == 0 ? 2.86 : i == 1 ? 3.5 : i == 2 ? 0.62 : i == 3 ? 2.72 : i == 4 ? 1.95 : -0.5;
    float len_ = i == 0 ? 420.0 : i == 1 ? 330.0 : i == 2 ? 300.0 : i == 3 ? 380.0 : i == 4 ? 330.0 : 260.0;
    float d = cyFrond(p, a, dir, len_, i == 1 || i == 3 ? -0.2 : 0.16, 44.0 - 3.0 * f);
    float in_ = smoothstep(0.5, -0.5, d);
    white = max(white, in_ * (0.62 + 0.38 * hash1(f + 2.0)));
    // It lay a little off the paper in places, and the light got under.
    ghost = max(ghost, smoothstep(5.0, -2.0, d));
  }
  col = mix(col, u_c4 * 0.36, 0.42 * ghost);
  float held = smoothstep(620.0, 40.0, length(p - vec2(170.0, 180.0)));
  spark = u_c3 * white * (0.08 + 0.24 * held) * (0.78 + 0.3 * paper);
  col = mix(col, u_c4 * 0.4, 0.8 * white);
  col *= 0.9 + 0.2 * paper;
  return col;
}
` }
