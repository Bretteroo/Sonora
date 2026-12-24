// Golden Section: cut a square from this rectangle and the piece left over is the same rectangle again, on
// its side: so cut a square from that.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float G = 1.6180340;
  vec3 col = u_c0;
  // From the right: the first square is behind the list, and the rest wind in toward the left.
  vec2 a = vec2(-3.0, -23.0);
  vec2 b = vec2(806.0, 477.0);
  float way = 0.0;
  for (int i = 0; i < 11; i++) {
    vec2 s = b - a;
    vec2 lo = a;
    vec2 hi = b;
    vec2 c;                   // the corner its quarter circle turns about
    if (way < 0.5) { lo.x = b.x - s.y; c = vec2(lo.x, hi.y); b.x = lo.x; }
    else if (way < 1.5) { hi.y = a.y + s.x; c = vec2(hi.x, hi.y); a.y = hi.y; }
    else if (way < 2.5) { hi.x = a.x + s.y; c = vec2(hi.x, lo.y); a.x = hi.x; }
    else { lo.y = b.y - s.x; c = vec2(lo.x, lo.y); b.y = lo.y; }
    if (p.x >= lo.x && p.x < hi.x && p.y >= lo.y && p.y < hi.y) {
      float side = hi.x - lo.x;
      float r = distance(p, c);
      float k = float(i);
      float m = mod(k, 5.0);
      vec3 disk = m < 0.5 ? u_c5 : m < 1.5 ? u_c3 : m < 2.5 ? u_c2 : m < 3.5 ? u_c4 : u_c1;
      vec3 back = m < 0.5 ? mix(u_c4, u_c0, 0.45) : m < 1.5 ? mix(u_c1, u_c0, 0.35) : m < 2.5 ? mix(u_c5, u_c0, 0.35) : m < 3.5 ? mix(u_c2, u_c0, 0.55) : mix(u_c3, u_c0, 0.55);
      float strong = i == 0 ? 0.55 : 0.92;
      col = mix(u_c0, mix(back, disk, smoothstep(0.5, -0.5, r - side)), strong);
      // Within it, the same quarter again, each smaller by the same share.
      vec3 other = m < 0.5 ? u_c1 : m < 1.5 ? u_c4 : m < 2.5 ? u_c5 : m < 3.5 ? u_c3 : u_c2;
      for (int j = 1; j < 6; j++) { float in_ = smoothstep(0.5, -0.5, r - side * pow(1.0 / G, float(j))); col = mix(col, mix(u_c0, mod(float(j), 2.0) > 0.5 ? other : disk, strong), in_); col = mix(col, u_c0, hair(r - side * pow(1.0 / G, float(j)), 0.5)); }
      vec2 e = min(p - lo, hi - p);
      col = mix(u_c0, col, smoothstep(0.7, 1.5, min(e.x, e.y)));
    }
    way = mod(way + 1.0, 4.0);
  }
  return col;
}
` }
