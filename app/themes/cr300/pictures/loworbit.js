// Low Orbit: the night side of the earth going by beneath, as it is: its own cities, strung along its own coasts
// (from NASA's Black Marble), under real cloud, with storm light in it; and round the edge, which is the edge of
// the lists, the thin blue air with the sun about to come up behind.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float over = r - ARC;
  vec3 col = u_c0;
  // Where along the edge the sun is coming: it goes slowly up it and down again.
  float dawn = 0.27 * sin(t * 0.021 + 1.0);
  float near = exp(-pow((a - dawn) / 0.12, 2.0));
  float wide = exp(-pow((a - dawn) / 0.3, 2.0));
  if (over < 1.5) {
    // The globe, tipped toward us and set aslant, as it is under a ship that goes up one side of it and down the
    // other. It goes by quicker where there is only sea.
    vec2 q = d / ARC;
    float z = sqrt(max(1.0 - dot(q, q), 0.0));
    float go = 0.0125 * t + 0.02 * u_move.y + 0.12;
    float round_ = go + 0.52 * sin(go - 0.9);
    vec2 w = turn(vec2(q.x, -q.y), -0.3);
    const float TILT = 0.62;
    vec3 v = vec3(w.x, w.y * cos(TILT) + z * sin(TILT), z * cos(TILT) - w.y * sin(TILT));
    float u = (atan(v.x, v.z) + round_) / TAU + 0.5;
    float down = clamp((68.0 - degrees(asin(clamp(v.y, -1.0, 1.0)))) / 90.0, 0.004, 0.996);
    vec3 earth = u_c1 * 0.4;
    float cloud = 0.0;
    if (u_photoOn > 0.5) {
      float lights = texture2D(u_photo, vec2(u, 0.5 * down)).r;
      float glow = texture2D(u_photo, vec2(u, 0.5 * down), 2.6).r;
      float land = texture2D(u_photo, vec2(u, 0.5 + 0.25 * clamp(down, 0.012, 0.988))).r;
      // (The cloud goes over the ground a little as it goes by.)
      cloud = texture2D(u_photo, vec2(u - 0.00035 * t, 0.75 + 0.25 * clamp(down, 0.012, 0.988))).r;
      cloud = smoothstep(0.1, 0.85, cloud);
      earth = mix(u_c1 * 0.34, u_c1 * 0.7 + vec3(0.02, 0.026, 0.04) * land + u_c4 * 0.004, smoothstep(0.02, 0.3, land));
      // The moon in the sea, a long way off.
      earth += (1.0 - smoothstep(0.02, 0.25, land)) * vec3(0.01, 0.015, 0.026) * exp(-pow(length(q - vec2(-0.6, 0.12)) / 0.24, 2.0));
      vec3 lamp = mix(u_c2, u_c5, 0.75 * lights * lights);
      earth += u_c2 * 0.5 * glow * (1.0 - 0.45 * cloud);
      earth = mix(earth, vec3(0.022, 0.029, 0.044) + u_c2 * 0.16 * glow, 0.8 * cloud);
      spark += lamp * (1.25 * lights + 0.18 * glow) * (1.0 - 0.8 * cloud) * smoothstep(0.02, 0.3, z);
    }
    // Lightning in the thickest of it.
    vec2 m = vec2(u * 34.0, down * 9.0);
    vec2 sc = floor(m);
    float when = fract(t * (0.11 + 0.1 * hash2(sc)) + hash2(sc + 5.0));
    float bolt = smoothstep(0.0, 0.004, when) * exp(-when * 26.0) + 0.7 * smoothstep(0.05, 0.054, when) * exp(-max(when - 0.054, 0.0) * 34.0);
    earth += vec3(0.62, 0.72, 1.0) * 0.6 * bolt * cloud * cloud * step(0.72, hash2(sc + 9.0)) * exp(-dot(fract(m) - 0.5, fract(m) - 0.5) * 14.0);
    // Air over it: more of it the nearer the edge.
    float air = pow(1.0 - z, 3.0);
    earth += u_c3 * 0.09 * air * (0.35 + 1.4 * wide);
    earth += mix(u_c2, u_c5, 0.4) * 0.1 * near * exp(over / 26.0);
    float in_ = smoothstep(0.8, -0.8, over);
    col = mix(col, earth, in_);
    spark *= in_;
  }
  if (over > -2.0) {
    // Out past the edge: blue, then the green thread of the airglow, then stars.
    float o = max(over, 0.0);
    col += u_c3 * (0.2 * exp(-o / 3.6) + 0.075 * exp(-o / 14.0)) * (0.3 + 1.7 * wide);
    col += mix(u_c2, u_c5, 0.55) * 0.42 * near * exp(-o / 6.0) + u_c2 * 0.05 * wide * exp(-o / 40.0);
    spark += u_c5 * 0.55 * near * near * exp(-o / 2.6);
    float glow = exp(-pow((o - 15.0 - 1.5 * noise(vec2(a * 40.0, t * 0.1))) / 1.7, 2.0));
    col += u_c4 * 0.075 * glow * (0.6 + 0.4 * noise(vec2(a * 26.0 + 0.05 * t, 3.0)));
    // An aurora over one end of it.
    float veil = smoothstep(0.1, 0.32, -a) * noise(vec2(a * 70.0 + 0.1 * t, t * 0.16)) * smoothstep(8.0, 14.0, o) * exp(-max(o - 14.0, 0.0) / 17.0);
    col += u_c4 * 0.2 * veil * (0.5 + 0.5 * noise(vec2(a * 9.0 - 0.05 * t, 5.0)));
    float turned = 0.0085 * t + 0.02 * u_move.y;
    vec2 s = turn(d, turned);
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      vec2 g = s / (8.0 + 13.0 * f);
      vec2 cell = floor(g);
      vec2 h = hash22(cell + 7.0 * f);
      spark += u_c5 * step(0.9, h.x) * h.y * (0.35 + 0.45 * f) * smoothstep(0.13, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * smoothstep(16.0, 60.0, o) * (1.0 - 0.6 * wide * exp(-o / 90.0));
    }
    float way = (s.x * 0.5 + s.y * 0.86 + 390.0) / 85.0;
    col += vec3(0.7, 0.75, 0.95) * 0.02 * exp(-way * way) * smoothstep(0.35, 0.7, fbm3(s * 0.017)) * smoothstep(20.0, 80.0, o);
  }
  return col * (1.0 + 0.2 * u_move.w);
}
` }
