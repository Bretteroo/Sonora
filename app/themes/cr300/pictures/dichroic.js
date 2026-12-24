// Dichroic: discs of colored glass, leaned one on another, each a different color where it is seen through
// the next.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c1, u_c0, smoothstep(0.0, 700.0, length(p - vec2(200.0, 120.0))));
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f * 3.0 + 2.0, 5.0));
    vec2 c = vec2(-20.0 + 138.0 * f + 40.0 * (h.x - 0.5), 225.0 + 260.0 * (h.y - 0.5));
    float R = 96.0 + 78.0 * hash1(f + 8.0);
    vec2 e = p - c;
    float l = length(e);
    float d = l - R;
    vec3 hue = mod(f, 4.0) < 0.5 ? u_c2 : mod(f, 4.0) < 1.5 ? u_c3 : mod(f, 4.0) < 2.5 ? u_c4 : u_c5;
    vec3 other = mod(f, 4.0) < 0.5 ? u_c3 : mod(f, 4.0) < 1.5 ? u_c5 : mod(f, 4.0) < 2.5 ? u_c2 : u_c4;
    float a = atan(e.y, e.x);
    // Which color it is depends on how it leans.
    vec3 film = mix(hue, other, smoothstep(-0.7, 0.8, dot(e / R, vec2(cos(2.4 * f), sin(2.4 * f)))));
    float in_ = smoothstep(0.7, -0.7, d);
    col += film * in_ * (0.042 + 0.03 * smoothstep(0.55, 1.0, l / R));
    col *= 1.0 - 0.2 * in_;
    float catch_ = 0.25 + 0.75 * pow(0.5 + 0.5 * cos(a + 2.3), 3.0);
    spark += mix(film, vec3(1.0), 0.35) * smoothstep(1.3, 0.3, abs(d + 0.8)) * 0.4 * catch_;
    // The light it throws beyond itself.
    col += film * 0.05 * exp(-max(d, 0.0) / 26.0) * step(0.0, d) * pow(0.5 + 0.5 * cos(a - 0.9), 4.0);
  }
  return col;
}
` }
