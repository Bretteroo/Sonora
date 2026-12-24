// Mainframe: the cover of what plays sent to a terminal that can only type: each spot of it the
// character that is as dark or as light, in the color it has there, and the line being sent again
// and again down the screen.
export default { fine: true, source: `
// Ten characters, from the emptiest to the fullest, each four dots by five: its rows are the digits,
// base sixteen, of one number.
float glyphOf(float k) {
  return k < 0.5 ? 0.0 : k < 1.5 ? 4.0 : k < 2.5 ? 16448.0 : k < 3.5 ? 3584.0 : k < 4.5 ? 20032.0 : k < 5.5 ? 57568.0 : k < 6.5 ? 675402.0 : k < 7.5 ? 700074.0 : k < 8.5 ? 962222.0 : 1031583.0;
}
float glyphDot(float n, vec2 c) {
  if (c.x < 0.0 || c.x > 3.0 || c.y < 0.0 || c.y > 4.0) return 0.0;
  float bit = (4.0 - c.y) * 4.0 + 3.0 - c.x;
  return mod(floor(n / exp2(bit) + 0.001), 2.0);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const vec2 CELL = vec2(10.0, 13.0);
  vec2 q = (p + 0.3 * g_pan) / CELL;
  vec2 g = floor(q);
  vec2 f = fract(q);
  vec2 at = (g + 0.5) * CELL - 0.3 * g_pan;
  // The line being sent goes down the screen, and what it has just written is brightest.
  float rows = H / CELL.y;
  float now_ = t * 8.5;
  float line = mod(now_, rows + 9.0);
  float col0 = fract(now_) * (W / CELL.x + 8.0);
  float mine = at.y / CELL.y;
  float since = line - mine;
  if (since < -0.5) since += rows + 9.0;
  float fresh = exp(-since / 3.2);
  vec2 uv = (at - vec2(400.0, 225.0)) / 800.0 + 0.5;
  vec3 c = sleeveInk(uv);
  float l = pow(clamp(luma(c), 0.0, 1.0), 0.42);
  // Now and then a character is mistaken for its neighbor, and put right the next time round.
  float slip = hash2(g + 0.71 * mod(floor(now_ / (rows + 9.0)) + floor(t * 1.5 + 9.0 * hash2(g)), 53.0));
  float k = clamp(floor(l * 9.6 + 1.6 * (slip - 0.5)), 0.0, 9.0);
  float n = glyphOf(k);
  vec2 dotAt = f * vec2(5.0, 6.0) - vec2(0.5, 0.5);
  vec2 cell = floor(dotAt);
  float on = glyphDot(n, cell);
  vec2 e = fract(dotAt) - 0.5;
  float lit = on * smoothstep(0.62, 0.3, length(e * vec2(0.86, 0.9)));
  // The glass blooms a little about whatever is lit.
  float bloom = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
    bloom += glyphDot(n, cell + o) * smoothstep(1.25, 0.35, length(e - o));
  }
  float top = max(max(c.r, c.g), c.b);
  vec3 hue = mix(u_c1, c / max(top, 0.03), smoothstep(0.04, 0.2, top));
  float power = (0.4 + 0.75 * l) * (0.62 + 0.75 * fresh) * (1.0 + 0.5 * u_move.w);
  vec3 col = u_c0 + hue * u_look.x * power * (1.5 * lit + 0.3 * bloom);
  spark = mix(hue, vec3(1.0), 0.25) * lit * (0.05 * l + 0.3 * fresh * fresh);
  // The head of the line, and the fine dark lines of the tube.
  float head = step(abs(mine - floor(line) - 0.5), 0.5) * step(at.x / CELL.x, col0) * smoothstep(9.0, 0.0, col0 - at.x / CELL.x);
  col += u_c1 * 0.07 * head;
  spark += u_c1 * 0.22 * head * step(col0 - at.x / CELL.x, 1.1);
  col *= 0.9 + 0.1 * sin(p.y * 2.1);
  return col;
}
` }
