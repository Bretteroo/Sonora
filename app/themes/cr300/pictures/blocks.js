// Block Party: a floor of white blocks going up and down in long slow waves, seen from above one
// corner, the tall ones taking on the colors of what plays.
export default { fine: true, source: `
const float BL_A = 26.0;   // half a block's width on the screen
const float BL_B = 13.0;   // half its depth
float blockHigh(vec2 c, float t) {
  float w = sin(0.29 * c.x + t * 0.55 + 1.4 * sin(0.13 * c.y - t * 0.11)) + sin(0.23 * c.y - t * 0.43 + 0.17 * c.x);
  w += 0.9 * sin(0.47 * length(c - vec2(3.0, 9.0)) - t * 0.8);
  return 40.0 * (0.5 + 0.5 * sin(1.2 * w / (1.0 + 0.36 * abs(w)))) + 15.0 * hash2(c);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan;
  float across = q.x / BL_A;
  vec3 col = u_c1;
  // From the front row back: the first block whose top or side is at this point is the one seen.
  float from = floor((q.y + 56.0) / BL_B) + 1.0;
  for (int n = 0; n < 11; n++) {
    float s = from - float(n);
    // Of the blocks in this row, the one over this point.
    float d = floor((across + mod(s, 2.0)) * 0.5 + 0.5) * 2.0 - mod(s, 2.0);
    vec2 c = vec2(0.5 * (s + d), 0.5 * (s - d));
    float h = blockHigh(c, t);
    vec2 o = vec2(q.x - d * BL_A, q.y - (s * BL_B - h));
    float edge = abs(o.x) / BL_A;
    float top = edge + abs(o.y) / BL_B;
    float tall = h / 55.0;
    vec3 paint = mix(u_c0, mix(u_c2, u_c3, hash2(c + 7.0)), 0.9 * smoothstep(0.45, 0.95, tall) * step(0.45, hash2(c + 3.0)));
    if (top < 1.0) {
      col = paint * (0.93 + 0.07 * tall);
      // A bevel that catches the light on the two far sides.
      float bevel = smoothstep(0.9, 0.97, top);
      col = mix(col, o.y < 0.0 ? vec3(1.0) : paint * 0.9, 0.55 * bevel);
      // The shade of taller neighbors toward the light, at the left.
      float over = max(blockHigh(c - vec2(1.0, 0.0), t) - h, 0.0);
      col *= 1.0 - 0.32 * clamp(over / 16.0, 0.0, 1.0) * smoothstep(1.2, -0.4, (o.x / BL_A + 1.0) * 0.5 + (o.y / BL_B + 1.0) * 0.5);
      break;
    }
    if (o.y > 0.0 && edge < 1.0) {
      float down = o.y - BL_B * (1.0 - edge);
      vec3 side = o.x < 0.0 ? paint * u_c1 * 0.92 : paint * u_c4 * 1.05;
      // Darker toward its foot, where less light comes down between the blocks.
      col = side * (1.0 - 0.42 * clamp(down / 40.0, 0.0, 1.0));
      col = mix(col, vec3(1.0), 0.28 * smoothstep(1.5, 0.0, down));
      break;
    }
  }
  return col;
}
` }
