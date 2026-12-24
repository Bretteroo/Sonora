// De Stijl: verticals, horizontals, and three colors, and a great deal of white left over.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Fields first: the color is kept out at the edges, where it can be strong.
  vec3 col = u_c0;
  float tone = 0.0;
  if (p.x < 30.0 && p.y > 131.0 && p.y < 327.0) col = u_c3;
  if (p.x < 114.0 && p.y > 391.0) col = u_c4;
  if (p.x > 206.0 && p.x < 304.0 && p.y < 47.0) col = u_c2;
  if (p.x > 762.0 && p.y > 327.0) col = u_c2;
  if (p.x > 640.0 && p.y < 19.0) col = u_c4;
  if (p.x > 304.0 && p.x < 640.0 && p.y > 431.0) col = u_c3;
  if (p.x > 304.0 && p.y > 47.0 && p.y < 215.0) tone = 0.5;
  if (p.x > 30.0 && p.x < 114.0 && p.y < 131.0) tone = 0.8;
  col = mix(col, u_c1, tone);
  // Then the lines, none of them as thick as any other, some stopping just short.
  float line = 0.0;
  line = max(line, step(abs(p.x - 304.0), 4.6));
  line = max(line, step(abs(p.x - 30.0), 3.2));
  line = max(line, step(abs(p.x - 114.0), 2.6) * max(step(p.y, 131.0), step(391.0, p.y)));
  line = max(line, step(abs(p.x - 206.0), 3.4) * step(p.y, 47.0));
  line = max(line, step(abs(p.x - 640.0), 2.4) * max(step(p.y, 47.0), step(431.0, p.y)));
  line = max(line, step(abs(p.x - 762.0), 3.4) * step(215.0, p.y));
  line = max(line, step(abs(p.y - 47.0), 3.4) * step(114.0, p.x));
  line = max(line, step(abs(p.y - 131.0), 2.8) * step(p.x, 304.0));
  line = max(line, step(abs(p.y - 327.0), 2.6) * max(step(p.x, 30.0), step(762.0, p.x)));
  line = max(line, step(abs(p.y - 391.0), 4.2) * step(p.x, 304.0));
  line = max(line, step(abs(p.y - 431.0), 2.4) * step(304.0, p.x) * step(p.x, 762.0));
  line = max(line, step(abs(p.y - 19.0), 2.0) * step(640.0, p.x));
  // Brushed on, in oil: every plane has a direction to it, and has crazed a little.
  float brush = noise(vec2(p.x * 0.9, p.y * 0.05)) * 0.5 + noise(vec2(p.x * 0.05, p.y * 0.9)) * 0.5;
  col *= 0.97 + 0.05 * brush;
  col = mix(col, u_c1 * 0.95, 0.16 * smoothstep(0.985, 0.999, vein(p * 0.045 + 3.0)));
  col = mix(col, u_c5, line);
  spark = -vec3(0.3) * line * (0.86 + 0.2 * brush) * (1.0 - 0.45 * smoothstep(330.0, 420.0, p.x));
  return col;
}
` }
