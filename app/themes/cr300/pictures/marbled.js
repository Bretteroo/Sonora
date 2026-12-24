// Marbled Paper: the endpapers of an old book, still wet: bands of color floated on a bath and
// drawn through with a rake one way, a comb the other, and last a pair of combs in a wave, all of
// it still moving.
export default { fine: true, source: `
// Undoes one pull of a rake whose teeth stand gap apart, each second one going the other way when
// both is 1: how far the color at x was carried. The paint near a tooth goes with it, and less and
// less the farther off it is, which is what draws the bands out to points.
float pulled(float x, float gap, float far, float both) {
  float g = x / gap + 0.5;
  float k = floor(g);
  float d = abs(fract(g) - 0.5) * gap;
  float s = both > 0.5 ? 1.0 - 2.0 * mod(k, 2.0) : 1.0;
  float near = exp(-d / far);
  float next = exp(-(gap - d) / far);
  return both > 0.5 ? s * (near - next) : near + next;
}
vec3 marble(vec2 q, float t) {
  // Last the pair of combs, drawn across in a wave.
  float sway = 24.0 * sin(q.y * 0.021 + t * 0.045);
  q.x -= sway;
  q.y -= 17.0 * sin(t * 0.03) * pulled(q.x + 11.0 * sin(q.y * 0.03 - t * 0.04), 62.0, 13.0, 1.0);
  // Before it the fine comb, along.
  q.x += (46.0 + 14.0 * sin(t * 0.037)) * pulled(q.y, 19.0, 5.2, 0.0);
  // And first the rake, up and down.
  q.y += (92.0 + 26.0 * sin(t * 0.029 + 1.0)) * pulled(q.x + 0.35 * t, 128.0, 42.0, 1.0);
  // The bands as they were first laid, no two as wide.
  float y = q.y + 7.0 * sin(q.x * 0.02 + 2.0) + 5.0 * noise(q * 0.03);
  float b = y / 21.0 + 0.4 * sin(y * 0.043 + own(1.0).x);
  float k = floor(b);
  float f = fract(b);
  float pick = mod(k, 6.0);
  vec3 c = pick < 0.5 ? u_c0 : pick < 1.5 ? u_c1 : pick < 2.5 ? u_c0 : pick < 3.5 ? u_c2 : pick < 4.5 ? u_c3 : u_c4;
  // A thread of dark where two of them meet.
  float line = 0.055 + 0.05 * hash1(k + 4.0);
  return mix(c, u_c5, 0.85 * smoothstep(line, line * 0.3, min(f, 1.0 - f)) * step(0.35, hash1(k * 1.9 + 7.0)));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = (p + 0.4 * g_pan) * 0.62 + 36.0 * (vec2(noise(p * 0.005 + t * 0.02), noise(p * 0.005 + 5.0 - t * 0.017)) - 0.5);
  // Some of the bands are drawn finer than the screen's own points: four looks at each.
  vec3 col = marble(q + vec2(0.08, 0.24), t) + marble(q + vec2(-0.24, 0.08), t) + marble(q + vec2(0.24, -0.08), t) + marble(q + vec2(-0.08, -0.24), t);
  col *= 0.25;
  float tooth = noise(p * 0.9) - 0.5;
  // The paper took less color toward its fore edge, where the words are when there is no list.
  float pale = 0.12 + 0.5 * smoothstep(300.0, 470.0, p.x) * (1.0 - u_page.x) + 0.3 * smoothstep(62.0, 24.0, p.y);
  return mix(col, u_c0, pale) * (1.0 + 0.045 * tooth);
}
` }
