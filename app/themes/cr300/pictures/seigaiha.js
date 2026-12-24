// Seigaiha: the old pattern of the blue sea, wave upon overlapping wave, each of them rings within
// rings: here the rings go out from every one, the rows rise and fall as a swell goes under them,
// and gold comes and goes over the whole like sun on water.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float R = 62.0;
  vec2 q = p + 0.45 * g_pan + vec2(0.0, 20.0);
  vec3 col = u_c0;
  // The lower a row, the nearer it is: the first wave found from the front that is over this point.
  float from = floor((q.y + R + 12.0) / (0.5 * R));
  for (int i = 0; i < 6; i++) {
    float j = from - float(i);
    float off = mod(j, 2.0) * R;
    float n = floor((q.x - off) / (2.0 * R) + 0.5);
    vec2 at = vec2(n * 2.0 * R + off, j * 0.5 * R);
    // The swell going under them.
    float swell = sin(at.x * 0.0085 + at.y * 0.006 - t * 0.7) + 0.6 * sin(at.x * 0.0047 - at.y * 0.011 + t * 0.43);
    at.y -= 7.5 * swell;
    vec2 d = q - at;
    float r = length(d) / R;
    if (r > 1.0) continue;
    vec2 id = vec2(n * 2.0 + mod(j, 2.0), j);
    vec2 h = hash22(id + 3.0);
    float px = 1.0 / R;
    // Its rings: five bands of ink with the paper between, going out slowly.
    float s = r * 5.0 - 0.16 * t - 0.35 * swell;
    float k = floor(s);
    float f = fract(s);
    float band = smoothstep(0.0, 5.0 * px, f - 0.2) * smoothstep(0.0, 5.0 * px, 0.86 - f);
    // Deeper toward its own middle, and the blue going over to green across the sheet and back.
    float sea = 0.5 + 0.5 * sin(at.x * 0.0052 - at.y * 0.0075 + 0.11 * t);
    vec3 ink = mix(u_c1, u_c2, 0.75 * sea);
    ink = mix(ink, u_c5, 0.5 * r * r);
    // The sun on it: a slant of gold that crosses the sheet, taking a wave here and there.
    float sun = fract((at.x * 0.8 + at.y * 0.6) / 1300.0 - 0.045 * t);
    float gold = smoothstep(0.0, 0.1, sun) * smoothstep(0.3, 0.14, sun) * step(0.42, h.x);
    ink = mix(ink, h.y < 0.72 ? u_c3 : u_c4, 0.94 * gold);
    vec3 look = mix(u_c0, ink, band * (0.94 - 0.1 * h.y));
    // Each lies over the row behind, and shades it; and its crest catches the light.
    look *= 1.0 - 0.15 * smoothstep(0.35, 0.0, r) ;
    float rim = smoothstep(1.0 - 1.5 * px, 1.0 - 4.5 * px, r);
    look = mix(u_c0, look, rim);
    look *= 0.97 + 0.05 * swell * 0.5;
    col = look;
    // The shade of the one in front, along its edge.
    float jj = j + 1.0;
    float shade = 1.0;
    for (int m = 0; m < 2; m++) {
      float off2 = mod(jj, 2.0) * R;
      float n2 = floor((q.x - off2) / (2.0 * R) + 0.5);
      vec2 at2 = vec2(n2 * 2.0 * R + off2, jj * 0.5 * R);
      at2.y -= 7.5 * (sin(at2.x * 0.0085 + at2.y * 0.006 - t * 0.7) + 0.6 * sin(at2.x * 0.0047 - at2.y * 0.011 + t * 0.43));
      shade = min(shade, smoothstep(0.98, 1.2, length(q - at2) / R));
      jj += 1.0;
    }
    col *= 0.84 + 0.16 * shade;
    break;
  }
  col *= 0.985 + 0.03 * noise(p * 0.8);
  return mix(col, u_c0, 0.55 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
