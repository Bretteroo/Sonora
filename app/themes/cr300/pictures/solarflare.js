// Solar Flare: the edge of the sun, standing where the lists do, boiling; and off it great eruptions of molten
// fire, that burst out, climb, lean over, and fall back in burning rain.
export default { fine: true, source: `
// What fire this hot looks like: from a deep red, through orange, to nearly white.
vec3 fire(float h) {
  h = max(h, 0.0);
  vec3 c = u_c1 * smoothstep(0.0, 0.3, h) * 0.8;
  c = mix(c, u_c2, smoothstep(0.18, 0.55, h));
  c = mix(c, u_c3, smoothstep(0.5, 0.85, h));
  return mix(c, u_c4, smoothstep(0.85, 1.25, h));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float turn_ = 0.0045 * t + 0.02 * u_move.y;
  float a0 = atan(d.y, -d.x);
  float a = a0 + turn_;
  float over = r - ARC;
  vec3 col = u_c0;
  vec3 hot = vec3(0.0);
  float flare = 1.0 + 0.9 * u_move.w;
  // The face of it: fibers of fire combed this way and that, boiling, brighter where the field is strong.
  if (over < 4.0) {
    vec2 q = vec2(a * ARC, r) / 58.0;
    vec2 w = vec2(fbm3(q * 0.7 + vec2(0.0, t * 0.1)), fbm3(q * 0.7 + vec2(5.0, -t * 0.085)));
    float plume = fbm3(q * 0.6 + 1.9 * w + t * 0.03);
    float one = 1.0 - abs(2.0 * noise(q * 2.2 + 2.6 * w + vec2(t * 0.13, -t * 0.09)) - 1.0);
    float two = 1.0 - abs(2.0 * noise(q * 5.1 + 3.4 * w - vec2(t * 0.17, t * 0.11)) - 1.0);
    float three = 1.0 - abs(2.0 * noise(q * 11.0 + 5.0 * w + t * 0.24) - 1.0);
    float strong = smoothstep(0.5, 0.72, plume);
    float shade = smoothstep(0.42, 0.29, plume);
    float web = one * one * (0.45 + 0.55 * two) + 0.35 * two * two * three;
    float h = 0.27 + 0.36 * web + 0.44 * strong * (0.35 + 0.65 * two) - 0.13 * shade;
    // Seen along its edge there is more of it to look through.
    float rim_ = min(over, 0.0);
    h += 0.3 * exp(rim_ / 9.0) + 0.12 * exp(rim_ / 55.0);
    float in_ = smoothstep(1.2, -1.2, over - 3.4 * (noise(vec2(a * 230.0, t * 1.1)) - 0.5));
    // (Held to red and orange as far as the bound lets it go; the yellow in it goes over that, for held down
    // yellow turns to olive.)
    col = mix(col, fire(min(h, 0.46)) * (0.2 + 0.32 * h), in_);
    hot += in_ * fire(min(h, 0.92)) * (0.07 + 0.42 * smoothstep(0.3, 0.95, h)) * flare;
  }
  if (over > -14.0) {
    // The corona: streamers standing out from it, and a haze.
    float ray = noise(vec2(a * 21.0, 3.0 + t * 0.03)) * 0.6 + 0.4 * noise(vec2(a * 63.0, 8.0 - t * 0.05));
    col += u_c2 * exp(-max(over, 0.0) / 40.0) * (0.07 + 0.13 * ray * ray);
    col += u_c1 * 0.3 * exp(-max(over, 0.0) / (90.0 + 190.0 * ray * ray));
    // The grass of small jets all along the edge.
    float jet = 6.0 + 17.0 * noise(vec2(a * 170.0, t * 0.9));
    hot += fire(0.62) * 0.36 * smoothstep(jet, jet * 0.2, over) * step(-1.0, over);
    // The eruptions, four at a time, each in its own hour.
    for (int i = 0; i < 4; i++) {
      float f = float(i);
      float life = t / (13.0 + 2.6 * f) + 0.31 * f;
      float n = floor(life);
      float s = fract(life);
      vec2 h = hash22(vec2(f + 1.0, n + 3.0));
      vec2 m = hash22(vec2(n + 9.0, f + 40.0));
      // Where it stands along the part of the edge that is in sight, and which way it falls.
      float at = -0.29 + 0.185 * f + 0.1 * (h.x - 0.5);
      float way = m.x < 0.5 ? -1.0 : 1.0;
      float tall = 90.0 + 130.0 * h.y;
      float up = 1.0 - pow(1.0 - min(s / 0.42, 1.0), 2.4);
      float top = tall * up;
      float force = smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.46, 0.92, s));
      vec2 q = vec2((mod(a0 - at + 3.14159265, TAU) - 3.14159265) * r, over);
      if (abs(q.x) > 210.0 || q.y > tall * 1.35 + 30.0) continue;
      // The column: it climbs, spreading and leaning over, torn by its own boiling.
      float y = max(q.y, 0.0);
      float k = y / tall;
      float mid = way * tall * (0.16 * k + 0.62 * k * k);
      float wide = (13.0 + 9.0 * m.y) * (0.75 + 1.5 * k) * (0.6 + 0.6 * up);
      vec2 z = vec2(q.x - mid, y);
      vec2 flow = vec2(z.x / 30.0 + 3.0 * f, z.y / 44.0 - t * 1.25);
      vec2 curl = vec2(noise(flow * 1.3 + 5.0), noise(flow * 1.3 + 31.0)) - 0.5;
      float boil = fbm(flow * vec2(1.6, 1.1) + 1.9 * curl + 7.0 * n);
      float tear = 1.0 - abs(2.0 * noise(vec2(z.x / 9.0, z.y / 34.0 - t * 1.7) + 2.6 * curl + 3.0 * n) - 1.0);
      float body = 1.0 - abs(z.x + 26.0 * curl.x * (0.4 + k)) / wide;
      float cap = smoothstep(top, top - 34.0 - 30.0 * k, y + 46.0 * (boil - 0.5));
      float dens = smoothstep(0.0, 0.9, body + 1.5 * (boil - 0.52)) * cap;
      float heat = dens * (0.4 + 0.75 * boil + 0.5 * tear * tear) * (1.16 - 0.62 * k) * force;
      heat += 1.1 * exp(-length(q / vec2(24.0 + 9.0 * m.y, 15.0))) * smoothstep(0.0, 0.03, s) * smoothstep(0.7, 0.1, s);
      heat *= smoothstep(-14.0, 0.0, over);
      if (heat > 0.004) {
        col += fire(min(heat, 0.5)) * 0.5 * smoothstep(0.0, 0.35, heat);
        hot += fire(heat * 1.12) * 0.62 * smoothstep(0.08, 0.7, heat) * flare;
      }
      float haze = max(1.0 - length(vec2(q.x - 0.4 * way * tall * k, (y - 0.4 * top) * 0.9)) / min(1.05 * tall, 190.0), 0.0);
      col += u_c2 * 0.1 * force * haze * haze;
      // What it throws: gobs that go up and over and come down, long with their own speed.
      for (int j = 0; j < 9; j++) {
        float g = float(j);
        vec2 b = hash22(vec2(g + 11.0 * f, n + 17.0));
        float age = (s - 0.05 - 0.3 * b.x) / 0.56;
        if (age < 0.0 || age > 1.0) continue;
        float far = way * tall * (0.25 + 0.95 * b.y) * (g > 6.5 ? -0.5 : 1.0);
        float peak_ = tall * (0.55 + 0.75 * hash1(g * 3.0 + n + f));
        vec2 e = q - vec2(far * age, 4.0 * peak_ * age * (1.0 - age));
        vec2 v = vec2(far, 4.0 * peak_ * (1.0 - 2.0 * age));
        float len = length(v);
        v /= len;
        vec2 u = vec2(dot(e, v), dot(e, vec2(-v.y, v.x)));
        float R = 1.5 + 2.6 * b.x;
        float gob = length(vec2(u.x > 0.0 ? u.x : u.x * 9.0 / (9.0 + 0.055 * len), u.y)) - R * (1.0 + 0.25 * sin(t * 6.0 + g));
        float glow = (1.0 - 0.55 * age) * smoothstep(0.0, 0.06, age);
        hot += fire(0.95 - 0.5 * age) * 0.6 * smoothstep(1.2, -1.2, gob) * glow;
        col += u_c2 * 0.13 * exp(-max(gob, 0.0) / 4.5) * glow;
      }
    }
  }
  vec2 g = p / 11.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell);
  spark = vec3(0.9, 0.85, 0.8) * 0.3 * step(0.93, h.x) * h.y * smoothstep(0.1, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * smoothstep(120.0, 300.0, over);
  // Where the song's words lie on it with no glass between, it burns lower.
  float hush = 1.0 - 0.8 * smoothstep(330.0, 440.0, p.x) * (1.0 - u_page.x);
  spark += hot * hush;
  return col * (0.55 + 0.45 * hush);
}
` }
