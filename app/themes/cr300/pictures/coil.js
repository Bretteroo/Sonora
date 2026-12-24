// Coil: a long spring, every color of the rainbow by turns, held in an arch, and pushed: where it is
// pushed its rings crowd up, and the crowding goes along it from end to end, which is all that
// sound is.
export default { fine: true, source: `
vec3 coilHue(float h) {
  vec3 c = clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
  c = c * c * (3.0 - 2.0 * c);
  return mix(vec3(0.5), c, 0.86);
}
// How far a ring that rests at s stands from there, for the pushes going by it.
float pushed(float s, float t) {
  return 25.0 * sin(s * 0.0145 - t * 1.5) + 12.0 * sin(s * 0.031 - t * 2.3 + 1.0);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.25 * g_pan;
  vec3 col = mix(u_c0, u_c1, 0.12 + 0.7 * smoothstep(0.0, 900.0, length(p - vec2(220.0, -40.0)))) * (0.99 + 0.02 * noise(p * 0.6));
  // The arch: its middle is below the screen; s goes along it, n out from its own middle line.
  vec2 hub = vec2(400.0, 566.0);
  const float R0 = 372.0;
  const float TUBE = 71.0;
  const float STEP = 11.5;
  // Its shadow on the wall behind, soft, and ribbed as it is.
  vec2 ds = q - hub - vec2(26.0, 34.0);
  float ns = length(ds) - R0;
  float ss = atan(ds.x, -ds.y) * R0;
  float ribs = 0.72 + 0.28 * sin((ss - pushed(ss, t)) / STEP * TAU);
  col *= 1.0 - 0.15 * smoothstep(TUBE + 14.0, TUBE - 26.0, abs(ns)) * ribs;
  vec2 d = q - hub;
  float n = length(d) - R0;
  float s = atan(d.x, -d.y) * R0;
  if (abs(n) < TUBE + 7.0) {
    // Which rings could be here: undo the push, then try those near. A ring is a hoop seen nearly
    // edge-on; the far half of every one goes behind the near half of all of them.
    float rest = s;
    rest = s - pushed(rest, t);
    rest = s - pushed(rest, t);
    float k0 = floor(rest / STEP + 0.5);
    const float LEAN = 27.0;
    for (int half_ = 0; half_ < 2; half_++) {
      float side = half_ == 0 ? -1.0 : 1.0;
      for (int i = -4; i <= 4; i++) {
        float k = k0 + float(i) * (half_ == 0 ? -1.0 : 1.0);
        float at = k * STEP;
        at += pushed(at, t);
        // The hoop's own curve at this height, on the half that is wanted.
        float y = n / TUBE;
        float z = sqrt(max(1.0 - y * y, 0.0));
        float x = at + side * LEAN * z;
        float steep = LEAN * y / (max(z, 0.06) * TUBE);
        float off = abs(s - x) / sqrt(1.0 + steep * steep);
        // Near its top and bottom it turns over, and is measured from its end.
        off = min(off, length(vec2(s - at, abs(n) - TUBE)));
        if (abs(y) > 1.0) off = length(vec2(max(abs(s - at) - 5.0, 0.0), abs(n) - TUBE));
        float wide = 3.7;
        float in_ = smoothstep(wide + 0.7, wide - 0.7, off);
        if (in_ <= 0.0) continue;
        vec3 hue = coilHue(k / 74.0 + 0.012 * t);
        float round_ = clamp((s - x) / wide, -1.0, 1.0);
        // Plastic: lit from the upper left, a hard shine along it, and the far side dimmer.
        vec3 look = hue * (half_ == 0 ? 0.7 : 0.94) * (0.95 - 0.16 * round_ + 0.1 * y);
        look = mix(look, vec3(1.0), (half_ == 0 ? 0.16 : 0.62) * exp(-pow((round_ + 0.3) / 0.28, 2.0)) * smoothstep(-0.95, 0.1, y) * (0.5 + 0.5 * z));
        look = mix(look, hue * 0.72, 0.5 * smoothstep(0.55, 1.0, abs(round_)));
        col = mix(col, look, in_);
      }
    }
  }
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
