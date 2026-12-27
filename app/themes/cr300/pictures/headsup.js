// Heads-Up: the glass of some ship that has not been built yet: rings within rings, turning one
// against another about the controller's wheel, columns of figures running down, and a sight that
// has found the cover of what plays, and holds it.
export default { fine: true, source: `
float huBox(vec2 p, vec2 h) { vec2 d = abs(p) - h; return max(d.x, d.y); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.2 * g_pan;
  // Space, or the dark of the glass, with a fine grid of six-sided cells coming and going in it.
  vec3 col = u_c0 + u_c1 * 0.05 * smoothstep(700.0, 100.0, length(p - vec2(420.0, 225.0)));
  vec2 g = q / vec2(26.0, 45.0333);
  vec2 ha = fract(g) - 0.5;
  vec2 hb = fract(g + 0.5) - 0.5;
  vec2 h0 = dot(ha * vec2(26.0, 45.0333), ha * vec2(26.0, 45.0333)) < dot(hb * vec2(26.0, 45.0333), hb * vec2(26.0, 45.0333)) ? ha : hb;
  vec2 id = floor((g - h0) * 2.0 + 0.5);
  vec2 e = abs(h0 * vec2(26.0, 45.0333));
  float hex = 13.0 - max(e.x, dot(e, vec2(0.5, 0.8660254)));
  float wake = smoothstep(0.62, 0.95, noise(id * 0.13 + vec2(0.09 * t, -0.05 * t)));
  col += u_c2 * (0.012 + 0.03 * wake) * smoothstep(1.2, 0.3, hex) + u_c2 * 0.012 * wake;
  vec3 lit = vec3(0.0);
  // The rings.
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float turned = 0.05 * u_move.y;
  for (int i = 0; i < 13; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k + 3.0, 8.0));
    float R = i < 6 ? ARC + 134.0 - 23.0 * k - 7.0 * h.x : ARC - 8.0 - 52.0 * (k - 6.0) - 18.0 * h.x;
    float w = r - R;
    if (abs(w) > 16.0) continue;
    float way = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
    float b = a + way * ((0.012 + 0.03 * h.y) * t + turned * (0.6 + 0.8 * h.x));
    float kind = mod(k * 3.0 + 1.0, 7.0);
    vec3 hue = kind > 5.5 || abs(k - 3.0) < 0.5 ? u_c3 : u_c2;
    float on = 0.0;
    if (kind < 0.5) {
      // Fine marks all round, every tenth a long one.
      float s = b / TAU * 360.0;
      float n = floor(s + 0.5);
      float x = abs(s - n) / 360.0 * TAU * r;
      float long_ = mod(n, 10.0) < 0.5 ? 11.0 : mod(n, 5.0) < 0.5 ? 7.0 : 4.0;
      on = smoothstep(1.1, 0.4, x) * step(0.0, w) * step(w, long_);
      on = max(on, smoothstep(1.0, 0.3, abs(w)));
    } else if (kind < 1.5) {
      // Heavy arcs, broken here and there.
      float s = b / TAU * 9.0;
      float cut_ = step(fract(s), 0.35 + 0.5 * hash1(floor(s) + 5.0 * k));
      on = 0.62 * smoothstep(5.0, 4.0, abs(w)) * cut_;
      on = max(on, smoothstep(1.0, 0.3, abs(abs(w) - 8.0)) * 0.6);
    } else if (kind < 2.5) {
      float s = b / TAU * 150.0;
      on = smoothstep(2.6, 1.6, abs(w)) * step(0.36, fract(s));
    } else if (kind < 3.5) {
      // Words, as they look from too far off to read.
      float s = b * r / 4.3;
      float n = floor(s);
      float gap = step(0.2, hash1(n + 31.0 * k)) * step(0.25, noise(vec2(n * 0.09, k)));
      vec2 u = vec2(fract(s), (w + 5.0) / 10.0);
      vec2 c = floor(u * vec2(3.0, 5.0));
      on = gap * step(0.46, hash2(c + n * 3.7 + k)) * step(0.0, u.y) * step(u.y, 1.0) * step(u.x, 0.8);
    } else if (kind < 4.5) {
      on = smoothstep(1.2, 0.4, abs(w));
      // A bright bead or two running round it.
      float s = fract(b / TAU * 3.0);
      on += 1.4 * smoothstep(4.4, 3.2, length(vec2((s - 0.5) / 3.0 * TAU * r, w)));
      on = max(on, 0.7 * smoothstep(1.0, 0.3, abs(w - 7.0)) * step(0.5, fract(b / TAU * 9.0)));
    } else if (kind < 5.5) {
      // Bars, each as long as something is loud.
      float s = b / TAU * 220.0;
      float n = floor(s);
      float level = 0.2 + 0.8 * noise(vec2(n * 0.37, t * 2.6)) * (0.35 + 0.65 * u_page.z);
      on = step(0.3, fract(s)) * step(abs(w), 11.0 * level);
    } else {
      float s = b / TAU * 60.0;
      float x = (fract(s) - 0.5) / 60.0 * TAU * r;
      on = smoothstep(0.8, -0.4, abs(x) * 0.8 + abs(w) - 5.0) * step(0.4, hash1(floor(s) + k));
      on = max(on, smoothstep(1.0, 0.3, abs(w + 9.0)));
    }
    float pulse = 0.72 + 0.28 * sin(t * (0.5 + h.x) + 5.0 * h.y);
    lit += hue * on * pulse * (0.17 + 0.2 * step(abs(k - 3.0), 0.5));
  }
  // A sweep goes round, and leaves a glow behind it.
  float sw = fract(a / TAU + 0.5 - 0.055 * t);
  lit += u_c2 * 0.05 * smoothstep(0.86, 1.0, sw) * step(200.0, r) * step(r, ARC + 6.0);
  // The sight about the cover: four corners, a broken ring, and what it has to say about it.
  vec2 m = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  float lock_ = smoothstep(0.0, 1.0, 1.0 - u_move.w);
  float big = body * (1.2 + 0.9 * (1.0 - lock_) * (1.0 - lock_)) + 1.2 * sin(t * 2.0);
  vec2 c = p - m;
  float turn_ = 1.6 * (1.0 - lock_) * (1.0 - lock_);
  vec2 cc = turn(c, turn_);
  vec2 ac = abs(cc);
  float corner = min(max(abs(ac.x - big) - 1.3, max(ac.y - big - 1.3, big - 17.0 - ac.y)), max(abs(ac.y - big) - 1.3, max(ac.x - big - 1.3, big - 17.0 - ac.x)));
  lit += u_c3 * 0.62 * smoothstep(0.8, -0.8, corner);
  float cr = length(c);
  float ca = atan(c.y, c.x);
  float halo = smoothstep(1.3, 0.5, abs(cr - 1.62 * body)) * step(0.3, fract(ca / TAU * 4.0 + 0.03 * t));
  halo = max(halo, 0.7 * smoothstep(1.1, 0.4, abs(fract(ca / TAU * 72.0 - 0.04 * t) - 0.5) / 72.0 * TAU * cr) * step(abs(cr - 1.7 * body), 3.6));
  lit += u_c2 * 0.3 * halo;
  float cross_ = max(smoothstep(1.0, 0.3, abs(c.x)) * step(1.8 * body, abs(c.y)), smoothstep(1.0, 0.3, abs(c.y)) * step(1.8 * body, abs(c.x)));
  lit += u_c2 * 0.1 * cross_ * step(p.x, 420.0);
  // At the foot: a trace of the sound, and a column of figures that never stops.
  vec2 f = q - vec2(40.0, 404.0);
  if (f.x > 0.0 && f.x < 250.0 && abs(f.y) < 26.0) {
    float s = f.x * 0.07 - 3.0 * t;
    float env = sin(3.14159 * f.x / 250.0) * (0.25 + 0.75 * u_page.z);
    float y = env * (13.0 * sin(s) * noise(vec2(f.x * 0.02 - t, 3.0)) + 9.0 * (noise(vec2(f.x * 0.2 - 9.0 * t, 5.0)) - 0.5));
    lit += u_c2 * 0.4 * smoothstep(1.7, 0.4, abs(f.y - y)) + u_c2 * 0.07 * step(f.y * sign(y), abs(y)) * step(0.0, f.y * sign(y));
    lit += u_c2 * 0.13 * smoothstep(0.9, 0.2, abs(f.y)) * step(0.5, fract(f.x / 8.0));
  }
  vec2 v = q - vec2(14.0, 60.0);
  if (v.x > 0.0 && v.x < 15.0 && v.y > 0.0 && v.y < 310.0) {
    float row = floor(v.y / 8.0 + floor(t * 3.0));
    vec2 u = vec2(fract(v.x / 5.0), fract(v.y / 8.0));
    vec2 k = floor(u * vec2(3.0, 5.0));
    lit += u_c2 * 0.24 * step(0.5, hash2(k + vec2(row * 3.1, floor(v.x / 5.0) * 7.0))) * step(u.y, 0.72) * step(u.x, 0.8);
  }
  // An alarm, low down, for no very good reason.
  float al = huBox(q - vec2(303.0, 36.0), vec2(26.0, 7.0));
  lit += u_c4 * (0.42 * smoothstep(0.8, -0.8, abs(al) - 0.8) + 0.3 * smoothstep(0.8, -0.8, al + 3.0) * step(0.5, fract(t * 0.45)));
  // The lines of the glass, and the least waver in it.
  float line = 0.9 + 0.1 * sin(p.y * TAU / 3.0);
  col += lit * 0.1;
  spark = lit * 0.95 * line * (1.0 + 0.5 * u_move.w);
  float hush = 1.0 - 0.52 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush;
}
` }
