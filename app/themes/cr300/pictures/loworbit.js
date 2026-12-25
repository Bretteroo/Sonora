// Low Orbit: the earth going by beneath, lit as it is at this moment. Where it is day, its own woods, sands, snows,
// and seas (from NASA's Blue Marble), under real cloud; where it is night, its own cities, strung along its own
// coasts (from Black Marble), with storm light in the cloud; and in between, a red sun and long shadows. Round the
// edge, which is the edge of the lists, the thin blue air, with the sun going down behind it once each time round.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float over = r - ARC;
  vec3 col = u_c0;
  // The globe is tipped toward us and set aslant, as it is under a ship that goes up one side of it and down the
  // other. Where the ship is goes by the sun, as an orbit does, and the earth turns under it: so it always sets out
  // over the edge of the day, with evening coming on, wherever that is by now, and meets it again with morning. It
  // is under five minutes going round.
  const float TILT = 0.62;
  const float LEAN = 0.3;
  float round_ = atan(u_sun.x, u_sun.z) + 0.022 * t + 0.02 * u_move.y + 0.63;
  // Which way the sun is, from the ground as far as that has gone round by now, and from here (across, up, and
  // toward us).
  vec3 sun = vec3(turn(u_sun.xz, round_), u_sun.y).xzy;
  vec3 from = vec3(turn(vec2(sun.x, sun.y * cos(TILT) - sun.z * sin(TILT)), LEAN), sun.y * sin(TILT) + sun.z * cos(TILT));
  // How high it stands at each place along the edge; so how far the air there is lit, and how near the sun is to
  // going down behind it.
  float side = dot(vec2(d.x, -d.y) / r, from.xy);
  float wide = smoothstep(-0.16, 0.24, side);
  float low = (side - 0.02) / 0.13;
  float near = exp(-low * low) * smoothstep(0.5, -0.4, from.z);
  if (over < 1.5) {
    vec2 q = d / ARC;
    float z = sqrt(max(1.0 - dot(q, q), 0.0));
    vec2 w = turn(vec2(q.x, -q.y), -LEAN);
    vec3 v = vec3(w.x, w.y * cos(TILT) + z * sin(TILT), z * cos(TILT) - w.y * sin(TILT));
    // The map goes once round the world, from 64 degrees north to 4 south, three times over: the lights, the
    // ground, and the cloud.
    float u = (atan(v.x, v.z) + round_) / TAU + 0.5;
    float down = clamp((64.0 - degrees(asin(clamp(v.y, -1.0, 1.0)))) / 68.0, 0.01, 0.99);
    // How high the sun stands over this place, and by that, the daylight there and how many of its lamps are lit.
    float high = dot(v, sun);
    float day = smoothstep(-0.05, 0.17, high) * (0.66 + 0.34 * high);
    float dark = smoothstep(0.03, -0.12, high);
    vec3 earth = u_c1 * 0.4 + vec3(0.008, 0.05, 0.13) * day;
    float cloud = 0.0;
    if (u_photoOn > 0.5) {
      // (The least of the lights is only what is left of the map's having been packed small.)
      float lights = max(texture2D(u_photo, vec2(u, 0.375 * down)).r - 0.03, 0.0) * 1.03;
      float glow = max(texture2D(u_photo, vec2(u, 0.375 * down), 2.6).r - 0.012, 0.0);
      float ground = texture2D(u_photo, vec2(u, 0.375 + 0.375 * down)).r;
      // (The cloud goes over the ground a little as it goes by.)
      vec2 sky = vec2(u - 0.00035 * t, 0.75 + 0.25 * down);
      float thick = texture2D(u_photo, sky).r;
      cloud = smoothstep(0.04, 0.6, thick);
      // The ground is told by one number: water up to 0.2, land from there to 0.7, paler as that grows, and then snow.
      float land = smoothstep(0.18, 0.25, ground);
      float pale = clamp((ground - 0.22) / 0.56, 0.0, 0.8);
      float snow = smoothstep(0.69, 0.78, ground);
      // By night: ground and cloud by moonlight, the moon in the sea, a long way off, and the lamps.
      earth = mix(u_c1 * 0.16, u_c1 * 0.26 + vec3(0.012, 0.015, 0.022) * (0.1 + 0.6 * pale + 0.3 * snow), land);
      float moon = length(q - vec2(-0.6, 0.12)) / 0.24;
      earth += (1.0 - land) * vec3(0.005, 0.0075, 0.013) * exp(-moon * moon);
      earth += u_c2 * 0.5 * glow * (1.0 - 0.45 * cloud) * dark;
      earth = mix(earth, vec3(0.0075, 0.01, 0.0155) + u_c2 * 0.16 * glow * dark, 0.8 * cloud);
      earth *= 1.0 - smoothstep(-0.03, 0.2, high);
      vec3 lamp = mix(u_c2, u_c5, 0.75 * lights * lights);
      spark += lamp * (1.25 * lights + 0.18 * glow) * (1.0 - 0.8 * cloud) * smoothstep(0.02, 0.3, z) * dark;
      // By day, as a photograph of it would have it: woods, sand, snow, and sea, and the cloud over them, which is
      // light on the side the sun is and throws its shadow the other way. It is a great deal lighter than the
      // bound, as it has to be to look like sunlight, so it goes past it (spark), and the type has a shade to stand
      // in (halo, in styles.js).
      vec3 soil = pow(max(vec3(1.16, 1.0, 0.72) * pale + vec3(-0.01, 0.03, -0.01), 0.0), vec3(1.9)) * 0.62 + vec3(0.012, 0.022, 0.008);
      soil = mix(soil, vec3(dot(soil, vec3(0.3, 0.6, 0.1))) * vec3(1.05, 1.0, 0.94), smoothstep(0.32, 0.24, down) * smoothstep(0.35, 0.5, pale));
      soil = mix(soil, vec3(0.62, 0.66, 0.72) * clamp((ground - 0.55) / 0.4, 0.0, 1.0), snow);
      vec3 sea = mix(vec3(0.006, 0.05, 0.15), vec3(0.02, 0.13, 0.23), clamp(ground / 0.17, 0.0, 1.0));
      float level = max(1.0 - v.y * v.y, 0.01);
      vec2 toward = vec2((sun.x * v.z - sun.z * v.x) / (TAU * level), 0.25 / radians(68.0) * (high * v.y - sun.y) / sqrt(level));
      float before = texture2D(u_photo, sky + 0.009 * toward).r;
      vec3 lit = mix(sea, soil, land) * (1.0 - 0.6 * smoothstep(0.04, 0.6, before));
      lit = mix(lit, vec3(0.8, 0.82, 0.85) * clamp(0.3 + 1.3 * thick - 0.8 * before, 0.14, 1.0), cloud);
      vec3 beam = mix(vec3(1.0, 0.38, 0.12), vec3(1.0, 0.97, 0.93), smoothstep(-0.02, 0.2, high));
      float dusk = (high + 0.02) / 0.09;
      earth += vec3(0.0035, 0.004, 0.009) * exp(-dusk * dusk);
      // The sun in the sea, where it is thrown back this way.
      float shine = max(dot(vec3(q.x, -q.y, z), normalize(from + vec3(0.0, 0.0, 1.0))), 0.0);
      lit += vec3(1.0, 0.96, 0.88) * (0.7 * pow(shine, 260.0) + 0.16 * pow(shine, 30.0)) * (1.0 - land) * (1.0 - cloud);
      // Its air, which is blue, and more of it the nearer the edge.
      lit = mix(lit, vec3(0.13, 0.3, 0.62), 0.05 + 0.5 * pow(1.0 - z, 2.4));
      spark += lit * beam * day;
    }
    // Lightning in the thickest of it, by night.
    vec2 m = vec2(u * 34.0, down * 6.8);
    vec2 sc = floor(m);
    float when = fract(t * (0.11 + 0.1 * hash2(sc)) + hash2(sc + 5.0));
    float bolt = smoothstep(0.0, 0.004, when) * exp(-when * 26.0) + 0.7 * smoothstep(0.05, 0.054, when) * exp(-max(when - 0.054, 0.0) * 34.0);
    earth += vec3(0.62, 0.72, 1.0) * 0.6 * bolt * cloud * cloud * step(0.72, hash2(sc + 9.0)) * exp(-dot(fract(m) - 0.5, fract(m) - 0.5) * 14.0) * dark;
    // Air over it: more of it the nearer the edge.
    float air = pow(1.0 - z, 3.0);
    earth += u_c3 * (0.09 * air * (0.35 + 1.4 * wide) + 0.3 * wide * exp(over / 7.0));
    earth += mix(u_c2, u_c5, 0.4) * 0.14 * near * exp(over / 26.0);
    float in_ = smoothstep(0.8, -0.8, over);
    col = mix(col, earth, in_);
    spark *= in_;
  }
  if (over > -2.0) {
    // Out past the edge: blue, and the last of the sun where it is going down; where it is night, the green thread
    // of the airglow; then stars.
    float o = max(over, 0.0);
    col += u_c3 * (0.2 * exp(-o / 3.6) + 0.075 * exp(-o / 14.0)) * (0.3 + 1.7 * wide);
    col += mix(u_c2, u_c5, 0.45) * 0.42 * near * exp(-o / 6.0) + u_c2 * 0.05 * near * exp(-o / 40.0);
    spark += u_c5 * 0.55 * near * near * exp(-o / 2.6);
    float night = smoothstep(-0.03, -0.24, side);
    float thread = (o - 15.0 - 1.5 * noise(vec2(a * 40.0, t * 0.1))) / 1.7;
    col += u_c4 * 0.075 * exp(-thread * thread) * (0.6 + 0.4 * noise(vec2(a * 26.0 + 0.05 * t, 3.0))) * night;
    // An aurora over one end of it.
    float veil = smoothstep(0.1, 0.32, -a) * noise(vec2(a * 70.0 + 0.1 * t, t * 0.16)) * smoothstep(8.0, 14.0, o) * exp(-max(o - 14.0, 0.0) / 17.0);
    col += u_c4 * 0.2 * veil * (0.5 + 0.5 * noise(vec2(a * 9.0 - 0.05 * t, 5.0))) * night;
    // (Beside so much daylight the stars are fainter.)
    float faint = 1.0 - 0.55 * smoothstep(-0.3, 0.6, dot(vec3(-0.7, 0.05, 0.71), from));
    float turned = 0.0085 * t + 0.02 * u_move.y;
    vec2 s = turn(d, turned);
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      vec2 g = s / (8.0 + 13.0 * f);
      vec2 cell = floor(g);
      vec2 h = hash22(cell + 7.0 * f);
      spark += u_c5 * step(0.9, h.x) * h.y * (0.35 + 0.45 * f) * smoothstep(0.13, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * smoothstep(16.0, 60.0, o) * (1.0 - 0.6 * wide * exp(-o / 90.0)) * faint;
    }
    float way = (s.x * 0.5 + s.y * 0.86 + 390.0) / 85.0;
    col += vec3(0.7, 0.75, 0.95) * 0.02 * exp(-way * way) * smoothstep(0.35, 0.7, fbm3(s * 0.017)) * smoothstep(20.0, 80.0, o) * faint;
  }
  return col * (1.0 + 0.2 * u_move.w);
}
` }
