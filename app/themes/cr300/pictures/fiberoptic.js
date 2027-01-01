// Fiber Optic: a lamp of glass threads set behind the cover of what plays: hundreds of them springing
// out of its foot and arching over by their own weight, dark along their length and bright at their
// very ends. The lamp turns slowly, and the color under them goes round. Now and then a thread is
// nudged, each at times of its own, and bobs until it has settled.
export default { fine: true, source: `
vec3 fiberHue(float h) {
  h = fract(h) * 4.0;
  return h < 1.0 ? mix(u_c1, u_c2, h) : h < 2.0 ? mix(u_c2, u_c3, h - 1.0) : h < 3.0 ? mix(u_c3, u_c4, h - 2.0) : mix(u_c4, u_c1, h - 3.0);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 mid = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  vec2 foot = mid + vec2(0.0, 0.72 * body);
  vec3 col = u_c0 + u_c5 * 0.5 * exp(-distance(p, foot) / 330.0);
  // The threads stand in twelve fans about one upright axis, and the lamp turns.
  const float FANS = 12.0;
  for (int i = 0; i < 12; i++) {
    float f = float(i);
    float turned = 3.14159265 * (f + 0.35 * hash1(f + 2.0)) / FANS + 0.104 * t;
    float flat_ = cos(turned);
    // Seen edge on, all of a fan's threads would be one line. It is gone by then.
    float shown = smoothstep(0.03, 0.34, abs(flat_));
    if (shown <= 0.0) continue;
    float rank = mod(f * 5.0, FANS) / FANS;
    float size = body * (4.6 + 4.2 * rank);
    // The breath of the room bends a fan to the side by the square of how far out a place is, and
    // has it spread now more above and now more below. This takes that back.
    vec2 q = (p - foot) / size;
    float bend = 0.045 * sin(t * 0.4 + 1.7 * f);
    float stood = 1.0 - 0.07 * sin(t * 0.64 + 5.0 * f) * q.y;
    float over = q.x + bend * q.y * q.y;
    q.x = 2.0 * over / (stood + sqrt(max(stood * stood - 4.0 * bend * over, 0.0)));
    vec2 o = vec2(q.x / flat_, q.y);
    // A thread let go at an angle falls away from its line by the square of its length. Worked
    // back from the point: which thread would come through here (its angle), and how far along it.
    float sag = 0.42 + 0.25 * rank;
    float b = 2.0 * o.y * sag + 1.0;
    float e = b * b - 4.0 * sag * sag * dot(o, o);
    // (A little past the farthest any thread comes, there is still the light of their ends.)
    if (e < -0.2 || b < 0.0) continue;
    float s2 = (b - sqrt(max(e, 0.0))) / (2.0 * sag * sag);
    float s = sqrt(max(s2, 0.00001));
    float a = atan(-(o.y - sag * s2), o.x);
    // (Counted on past straight left, to the ones that are let go down to that side.)
    if (a < -1.6) a += 6.28318531;
    if (a < -0.96 || a > 4.1) continue;
    float many = 30.0 + 22.0 * rank;
    float first = floor(a / 3.14159265 * many) - 1.0;
    for (int j = 0; j < 4; j++) {
      float k = first + float(j);
      vec2 h = hash22(vec2(k, 3.0 + 11.0 * f + floor(u_seed)));
      float at = (k + 0.7 * (h.x - 0.5)) / many * 3.14159265;
      if (at < -0.9 || at > 4.04) continue;
      // A nudge swings a thread to either side, the more the farther along it, and a long one bobs
      // slower than a short one. Most nudges are light.
      float wait = 3.0 + 3.6 * h.x;
      float count = t / wait + 7.0 * h.y;
      float since = fract(count) * wait;
      float hard = 2.0 * hash2(vec2(floor(count), k + 13.0 * f)) - 1.0;
      float swing = 0.034 * hard * abs(hard) * exp(-1.3 * since) * sin(since * (7.6 - 3.4 * h.y));
      vec2 way = vec2(cos(at + swing), sin(at + swing));
      // (None goes on past the top of its fan, where it would come down again behind the others.)
      float long_ = min(0.3 + 0.62 * h.y, 0.49 / (sag * max(way.y, 0.3)));
      // How far the point is from its end, and how far beside it, as the turned fan shows them.
      vec2 end_ = size * (q - vec2(way.x * flat_ * long_, (sag * long_ - way.y) * long_));
      float d2 = dot(end_, end_);
      float off = (a - at - swing * s / long_) * s * size * flat_ * (1.0 - 2.0 * sag * s * way.y) / max(length(vec2(way.x * flat_, way.y - 2.0 * sag * s)), 0.01);
      if (d2 > 100.0 && abs(off) > 3.0) continue;
      float left = (long_ - s) * size;
      // The threads on the far side are dimmer than the near ones.
      float near = shown * (0.72 + 0.28 * clamp(way.x * sin(turned) * s * 1.6, -1.0, 1.0));
      vec3 hue = fiberHue(at * 0.21 + 0.035 * f + 0.044 * t + 0.1 * h.x);
      // The thread: a little light leaks out of it all the way, from where it comes out of its socket.
      float body_ = step(0.0, e) * exp(-off * off / 0.5) * smoothstep(-0.5, 0.5, left) * smoothstep(4.0, 6.0, s * size);
      col += hue * near * 0.055 * body_ * (0.35 + 0.65 * s / long_);
      // And most of it at its end.
      float twinkle = near * (0.62 + 0.38 * sin(t * (0.64 + 1.36 * h.y) + 40.0 * h.x)) * (1.0 + 0.6 * u_move.w);
      col += hue * twinkle * 0.12 * max(exp(-sqrt(d2) / 4.0) - 0.082, 0.0);
      spark += (0.34 * hue + 0.55 * mix(hue, vec3(1.0), 0.45)) * twinkle * exp(-d2 / 2.1);
    }
  }
  return col;
}
` }
