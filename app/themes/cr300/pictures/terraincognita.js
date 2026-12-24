// Terra Incognita: a globe from a sea captain's study, its axis at the controller's wheel, turning, and tipping as
// it goes to look at another part of itself: the world as it is (from Natural Earth), drawn and lettered as it was
// three hundred years ago, with something in the seas, and a brass ring round it to read it off by.
export default { fine: true, source: `
float teSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a; vec2 d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
// The map is four strips, one under another, each once round the world, from 64 north to 36 south: the names on
// it, how far inside the coast a place is or outside it, hills and sands, rivers and woods.
float teMap(vec2 strip, vec2 m) { return texture2D(u_photo, vec2(m.x / TAU + 0.5, (strip.x + clamp((64.0 - degrees(m.y)) / 100.0 * strip.y, 1.0, strip.y - 1.0)) / 2048.0)).r; }
const vec2 NAMES = vec2(0.0, 704.0);
const vec2 COAST = vec2(704.0, 704.0);
const vec2 HILLS = vec2(1408.0, 192.0);
const vec2 WOODS = vec2(1600.0, 448.0);
// Each part of the world is washed in its own color. e: degrees east, n: degrees north, somewhere on land.
vec3 teWash(float e, float n) {
  if (e < -30.0) return n < 7.6 || (n < 12.7 && e > -77.4) ? vec3(0.95, 0.74, 0.5) : vec3(0.93, 0.68, 0.62);
  bool africa = e > -20.0 && e < 52.0 && n < 37.5 && (n > 12.6 ? e < 32.5 + 0.615 * max(30.0 - n, 0.0) : true) && (n < 35.7 || (e > 0.4 && e < 11.4)) && !(n > 33.4 && e > 11.5);
  if (africa) return vec3(0.77, 0.84, 0.57);
  if (n > 34.6 && (n < 41.2 ? e < 26.4 : n < 43.2 ? e < 29.0 : n < 47.0 ? e < 48.0 : e < 60.0)) return vec3(0.9, 0.66, 0.66);
  if (n < 0.0 && e > 130.0 || n < -10.5) return vec3(0.84, 0.72, 0.8);
  return vec3(0.97, 0.85, 0.5);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float R = ARC + 74.0;
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  vec3 col;
  if (r > R) {
    // The study: a chart on the desk behind it, much folded, with lines of bearing all over.
    float o = r - R;
    vec2 q = p + 0.15 * g_pan;
    col = mix(u_c0, u_c1, 0.16 + 0.6 * fbm(q * 0.0066 + 3.0)) * (0.98 + 0.03 * noise(q * 0.8));
    float fold = min(abs(fract(q.x / 131.0) - 0.5) * 131.0, abs(fract(q.y / 149.0 + 0.3) - 0.5) * 149.0);
    col *= 1.0 - 0.07 * exp(-fold / 3.0);
    vec2 e = q - vec2(96.0, 356.0);
    float an = atan(e.y, e.x);
    float el = length(e);
    float ray = abs(fract(an / TAU * 32.0 + 0.5) - 0.5) / 32.0 * TAU * el;
    col = mix(col, u_c4, 0.2 * smoothstep(0.9, 0.2, ray) * step(54.0, el));
    // A rose of the winds.
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      float s = an / TAU * 8.0 + 0.5 * (1.0 - f);
      float c = (fract(s) - 0.5) / 8.0 * TAU;
      float R2 = i == 0 ? 33.0 : 52.0;
      if (i == 1) { s = an / TAU * 4.0 + 0.5; c = (fract(s) - 0.5) / 4.0 * TAU; }
      float along = el * cos(c);
      float across = el * sin(c);
      float w = 0.17 * R2 * (1.0 - along / R2);
      float pt = max(abs(across) - w, along - R2);
      col = mix(col, across > 0.0 ? u_c4 : mix(u_c3, u_c0, 0.4), 0.85 * smoothstep(0.7, -0.7, pt) * step(0.0, along));
    }
    col = mix(col, u_c4, 0.7 * smoothstep(1.0, 0.3, min(abs(el - 41.0), abs(el - 45.0))) * step(5.0, el));
    col *= 1.0 - 0.26 * exp(-max(o - 30.0, 0.0) / 20.0) * step(30.0, o);
    // The ring of brass, marked off in degrees.
    float in_ = smoothstep(30.8, 29.2, o) * smoothstep(3.2, 4.8, o);
    float lamp = pow(abs(cos(a * 2.4 - 0.5)), 10.0) + 0.6 * pow(abs(cos(a * 2.4 + 0.8)), 26.0);
    vec3 brass = mix(u_c5, vec3(1.0, 0.96, 0.82), 0.25 + 0.7 * lamp) * (0.95 + 0.07 * sin((o - 4.0) * 0.12));
    float g = a / TAU * 720.0;
    float n = floor(g + 0.5);
    float x = abs(g - n) / 720.0 * TAU * r;
    float long_ = mod(n, 20.0) < 0.5 ? 14.0 : mod(n, 10.0) < 0.5 ? 10.0 : 6.0;
    brass = mix(brass, u_c4, 0.85 * smoothstep(1.1, 0.4, x) * step(o, 6.0 + long_) * step(6.0, o));
    brass = mix(brass, u_c4, 0.7 * smoothstep(1.1, 0.4, abs(o - 6.0)));
    brass *= 1.0 - 0.22 * smoothstep(3.0, 0.0, min(o - 4.0, 30.0 - o));
    col = mix(col, vec3(0.42, 0.32, 0.22), smoothstep(4.8, 3.4, o));
    col = mix(col, brass, in_);
  } else {
    // It stands aslant, and turns; and three times in a round it tips toward us and back, so that the Mediterranean,
    // Japan, and Mexico go by the middle of it, and between them Brazil and the Indies. Every other round it looks
    // farther south. It is quicker about it where there is nothing but sea.
    vec2 u = d / R;
    float z = sqrt(max(1.0 - dot(u, u), 0.0));
    float go = 0.0105 * t + 0.034 * u_move.y + 0.12;
    go += 0.4 * sin(go - 4.1);
    float tip = radians(9.0 + 19.0 * cos(3.0 * (go - 0.94)) + 11.0 * cos(0.5 * go));
    vec2 w = vec2(u.x * 0.98 - u.y * 0.199, -u.x * 0.199 - u.y * 0.98);
    vec3 v = vec3(w.x, w.y * cos(tip) + z * sin(tip), z * cos(tip) - w.y * sin(tip));
    float lat = asin(clamp(v.y, -1.0, 1.0));
    float lon = mod(atan(v.x, v.z) + go + TAU * 0.5, TAU) - TAU * 0.5;
    float turned = atan(v.x, v.z) + go;
    vec2 m = vec2(turned, lat);
    float east = degrees(lon);
    float north = degrees(lat);
    // How far out from the coast it is, in points of the screen as they are at the middle of the globe.
    float off = (0.5 - teMap(COAST, m)) * 60.8;
    float name = teMap(NAMES, m);
    float keep = 1.0 - 0.94 * smoothstep(0.02, 0.24, name);
    // The sea: thin blue on old paper, ruled with short waves, shaded in lines along the coasts.
    vec3 sea = mix(u_c2, u_c0, 0.34 + 0.34 * fbm3(vec2(lon, lat) * 7.0));
    sea = mix(sea, u_c2 * 0.9, 0.42 * exp(-max(off, 0.0) / 9.0));
    float ripple = sin(lat * 520.0 + 3.0 * sin(lon * 60.0));
    sea = mix(sea, u_c4, 0.1 * smoothstep(0.86, 1.0, ripple) * step(0.5, noise(vec2(lon, lat) * vec2(38.0, 90.0))) * keep);
    float shore = min(min(abs(off - 3.6), abs(off - 7.4)), abs(off - 11.6));
    sea = mix(sea, u_c4, 0.4 * smoothstep(0.85, 0.25, shore) * keep);
    // The land, washed in more strongly along its edges.
    vec3 wash = teWash(east, north);
    vec3 earth = mix(u_c0, wash, (0.4 + 0.46 * exp(min(off, 0.0) / 8.0)) * (0.82 + 0.34 * fbm3(vec2(lon, lat) * 11.0 + 4.0)));
    // Hills and woods, drawn small, one by one, where there are hills and woods; and the sands, in dots.
    float row = floor(lat * 60.0);
    float k = 46.0 * max(cos((row + 0.5) / 60.0), 0.3);
    vec2 hg = vec2(lon * k + 0.5 * mod(row, 2.0), lat * 60.0);
    vec2 hc = floor(hg);
    vec2 he = vec2(fract(hg.x) - 0.5, 0.42 - fract(hg.y));
    vec2 there = vec2((hc.x + 0.5 - 0.5 * mod(row, 2.0)) / k, (row + 0.5) / 60.0);
    float high = teMap(HILLS, there);
    float wood = teMap(WOODS, there);
    float dry = teMap(COAST, there);
    if (dry > 0.56) {
      if (high > 0.72) {
        float s = 0.74 + 0.4 * hash2(hc + 3.0);
        vec2 q = he / s;
        float peak = min(teSeg(q, vec2(-0.4, 0.3), vec2(-0.03, -0.36)), teSeg(q, vec2(-0.03, -0.36), vec2(0.37, 0.3)));
        earth = mix(earth, u_c0, 0.5 * keep * step(abs(q.x + 0.02) * 1.72 - 0.36, q.y) * step(q.y, 0.3) * step(q.x, 0.0));
        earth = mix(earth, u_c4, 0.5 * keep * step(0.0, q.x + 0.1 * q.y) * step(abs(q.x) * 1.72 - 0.36, q.y) * step(q.y, 0.28) * step(0.45, fract((q.x * 1.6 + q.y) * 4.4)));
        earth = mix(earth, u_c4, 0.86 * keep * smoothstep(0.09, 0.03, peak));
      } else if (wood < 0.24 && hash2(hc + 9.0) > 0.22) {
        vec2 q = he - 0.16 * (hash22(hc + 5.0) - 0.5);
        float tree = length(q * vec2(1.0, 0.9) - vec2(0.0, -0.08)) - 0.2;
        earth = mix(earth, vec3(0.5, 0.62, 0.38), 0.75 * keep * smoothstep(0.05, -0.05, tree));
        earth = mix(earth, u_c4, 0.72 * keep * max(smoothstep(0.05, 0.015, abs(tree)), smoothstep(0.045, 0.015, abs(q.x)) * step(0.1, q.y) * step(q.y, 0.32)));
      }
    }
    if (teMap(HILLS, m) < 0.26) {
      vec2 sg = vec2(lon * k * 3.4, lat * 176.0);
      vec2 sc = floor(sg);
      earth = mix(earth, u_c4, 0.55 * keep * step(0.45, hash2(sc)) * smoothstep(0.17, 0.08, distance(fract(sg), 0.3 + 0.4 * hash22(sc + 7.0))));
    }
    float river = (1.0 - teMap(WOODS, m)) * 2.0 * 11.4;
    earth = mix(earth, mix(u_c2, u_c4, 0.46), 0.9 * smoothstep(2.3, 1.3, river) * keep);
    vec3 look = mix(sea, earth, smoothstep(0.5, -0.5, off));
    look = mix(look, u_c4, 0.9 * smoothstep(1.15, 0.5, abs(off)));
    // What lives out there: a ship here, and there a serpent, in three hoops.
    vec2 sg = vec2(lon, lat) * 4.6 + 0.5;
    vec2 sc = floor(sg);
    vec2 sh = hash22(sc + 23.0);
    vec2 mid = (sc + 0.3 + 0.4 * sh - 0.5) / 4.6;
    if (sh.x > 0.2 && abs(lat) < 0.95 && teMap(COAST, mid) < 0.03 && teMap(NAMES, mid) + teMap(NAMES, mid + vec2(0.036, 0.018)) + teMap(NAMES, mid + vec2(-0.036, 0.018)) < 0.03) {
      vec2 e = (vec2(lon, lat) - mid) * vec2(62.0 * cos(mid.y), -62.0);
      e.y += 0.12 * sin(t * 1.3 + 9.0 * sh.y);
      if (sh.y > 0.42) {
        e = turn(e, 0.05 * sin(t * 1.1 + 5.0 * sh.x));
        float hull = max(max(-e.y, e.y - 0.62), abs(e.x + 0.06 * e.y) - 1.5 + 0.75 * e.y);
        float mast = min(max(abs(e.x + 0.55) - 0.05, abs(e.y + 1.05) - 1.1), max(abs(e.x - 0.5) - 0.05, abs(e.y + 1.2) - 1.25));
        float sail = min(max(abs(e.x + 0.45 - 0.16 * cos(e.y * 1.6 + 1.5)) - 0.46, abs(e.y + 1.15) - 0.62), max(abs(e.x - 0.62 - 0.18 * cos(e.y * 1.4 + 1.8)) - 0.52, abs(e.y + 1.35) - 0.78));
        look = mix(look, u_c4, smoothstep(0.05, -0.05, min(hull, mast)));
        look = mix(look, u_c0, smoothstep(0.05, -0.05, sail));
        look = mix(look, u_c4, smoothstep(0.1, 0.02, abs(sail)));
        look = mix(look, vec3(0.8, 0.25, 0.15), smoothstep(0.05, -0.05, max(abs(e.y + 2.32 - 0.1 * sin(e.x * 5.0 - 4.0 * t)) - 0.16, abs(e.x - 0.95) - 0.42)));
      } else {
        float back = 99.0;
        for (int i = 0; i < 3; i++) back = min(back, max(abs(length(e - vec2(-1.5 + 1.25 * float(i), 0.1 * sin(t * 1.5 + float(i)))) - (0.62 - 0.1 * float(i))) - 0.19 + 0.03 * float(i), e.y));
        float neck = min(teSeg(e, vec2(-2.4, 0.1), vec2(-2.75, -1.2)) - 0.2, teSeg(e, vec2(-2.75, -1.2), vec2(-3.4, -1.05)) - 0.17);
        back = min(back, max(neck, e.y));
        look = mix(look, vec3(0.55, 0.66, 0.42), smoothstep(0.05, -0.05, back));
        look = mix(look, u_c4, smoothstep(0.1, 0.02, abs(back)));
        look = mix(look, u_c4, smoothstep(0.08, 0.02, length(e - vec2(-2.95, -1.22))));
        look = mix(look, u_c4, 0.6 * smoothstep(0.08, 0.02, abs(e.y - 0.12 - 0.06 * sin(e.x * 6.0))) * step(abs(e.x + 0.9), 2.4));
      }
    }
    // Lines of latitude and longitude; the line itself, ruled off in light and dark; the tropics, in red.
    float mer = abs(fract(lon * 24.0 / TAU + 0.5) - 0.5) / 24.0 * TAU * R * cos(lat) * max(z, 0.15);
    float par = abs(fract(lat * 24.0 / TAU + 0.5) - 0.5) / 24.0 * TAU * R;
    look = mix(look, u_c4, 0.28 * smoothstep(1.0, 0.3, min(mer, par)) * keep);
    float tropic = abs(abs(lat) - 0.409) * R;
    look = mix(look, vec3(0.7, 0.28, 0.16), 0.55 * smoothstep(1.0, 0.4, tropic) * step(0.36, fract(lon * 90.0 / TAU)) * keep);
    float band = abs(lat) * R - 2.6;
    look = mix(look, mod(floor(lon * 144.0 / TAU), 2.0) < 0.5 ? u_c4 : u_c0, 0.8 * smoothstep(0.7, -0.7, band) * keep);
    // Its names, engraved.
    look = mix(look, u_c4 * 0.72, 0.94 * smoothstep(0.445, 0.515, name) * smoothstep(0.12, 0.34, z));
    // Varnish, gone the color of tea, cracked; light from the left, and the ball rounding away.
    look *= mix(vec3(1.0), vec3(0.97, 0.9, 0.74), 0.3 + 0.46 * fbm3(vec2(lon, lat) * 4.0 + 9.0));
    float craze = abs(noise(vec2(lon, lat) * 55.0) - noise(vec2(lon, lat) * 71.0 + 3.0));
    look *= 1.0 - 0.06 * smoothstep(0.03, 0.0, craze);
    vec3 n = vec3(d / R, z);
    float light = dot(n, normalize(vec3(-0.45, -0.55, 0.7)));
    look *= 0.8 + 0.26 * smoothstep(-0.1, 0.9, light);
    look = mix(look, vec3(1.0), 0.42 * pow(max(light, 0.0), 26.0));
    look *= 1.0 - 0.32 * smoothstep(0.24, 0.0, z);
    col = look;
  }
  return mix(col, u_c0, 0.46 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
