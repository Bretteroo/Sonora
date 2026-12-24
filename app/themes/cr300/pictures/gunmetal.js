// Gunmetal: steel turned on a lathe about the wheel, blued, with the light standing in it as it does in
// the face of a watch.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  // The tool's marks go round, and each is a very little out from the next.
  float cut = 0.5 * noise(vec2(r * 1.9, a * 3.0)) + 0.32 * noise(vec2(r * 0.52, a * 5.0 + 4.0)) + 0.18 * noise(vec2(r * 4.2, a * 9.0));
  float off = 0.05 * (noise(vec2(r * 0.8, 1.0)) - 0.5);
  float beam = exp(-pow((a + 0.05 + off) / 0.085, 2.0)) + 0.55 * exp(-pow((a - 0.27 + off) / 0.06, 2.0)) + 0.4 * exp(-pow((a + 0.33 + off) / 0.05, 2.0));
  vec3 col = mix(u_c0, u_c1, 0.45 + 0.75 * cut);
  col += u_c2 * beam * (0.45 + 0.8 * cut);
  col += u_c3 * 0.3 * beam * beam * cut;
  col += u_c4 * 0.24 * smoothstep(0.2, 0.55, abs(a)) * cut;
  // Two grooves turned deeper, with a bright edge.
  for (int i = 0; i < 2; i++) {
    float o = r - ARC - (i == 0 ? 20.0 : 286.0);
    col *= 1.0 - 0.85 * smoothstep(2.4, 1.2, abs(o));
    spark += u_c5 * (0.06 + 0.42 * beam) * smoothstep(1.1, 0.3, abs(o - 2.6));
  }
  return col;
}
` }
