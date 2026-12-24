// Earthrise: the moon, close, its middle at the controller's wheel: its real craters and seas, as they have been
// measured from orbit (by NASA's Lunar Reconnaissance Orbiter), in a low sun; and from behind the side of it,
// every minute or so, home comes up, and after a while goes down again.
export default { fine: true, source: `
// The earth's own map is kept as its red, its green, and its blue, side by side under the moon's, each a turn
// and a half long.
float ofEarth(float k, vec2 at) { return texture2D(u_photo, vec2((k + at.x / 1.5) * 0.1875, 0.75 + 0.25 * clamp(at.y, 0.012, 0.988))).r; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float R = ARC + 72.0;
  vec2 from = p - vec2(WX, WY);
  vec2 d = from / R;
  float r = length(d);
  float a = atan(d.y, -d.x);
  vec3 col = u_c0;
  for (int i = 0; i < 2; i++) {
    float size = 24.0 + 26.0 * float(i);
    vec2 g = (p + (0.06 + 0.1 * float(i)) * g_pan) / size + 30.0 * float(i);
    vec2 h = hash22(floor(g) + floor(u_seed));
    float e = distance(fract(g), 0.2 + 0.6 * hash22(floor(g) + 17.0)) * size;
    spark += vec3(0.8, 0.88, 1.0) * step(0.8, h.x) * 0.45 * smoothstep(1.1, 0.3, e) * (0.2 + 0.8 * h.y * h.y);
  }
  // Home. It comes up over the edge, straight out from it, stands awhile, and goes back the same way.
  float s = fract((t + 45.0) / 92.0);
  float up = smoothstep(0.03, 0.44, s) * (1.0 - smoothstep(0.64, 0.98, s));
  const float ER = 45.0;
  const float AT = -0.236;
  vec2 m = vec2(WX, WY) + (R + mix(-ER - 9.0, ER + 27.0, up)) * vec2(-cos(AT), sin(AT)) - 0.08 * g_pan;
  vec2 e = (p - m) / ER;
  float el = length(e);
  if (el < 1.7) {
    vec3 sun = normalize(vec3(-0.78, -0.36, 0.42));
    float z = sqrt(max(1.0 - el * el, 0.0));
    // Set aslant, as it is, and turning.
    vec2 w = turn(vec2(e.x, -e.y), 0.41);
    const float TILT = 0.3;
    vec3 v = vec3(w.x, w.y * cos(TILT) + z * sin(TILT), z * cos(TILT) - w.y * sin(TILT));
    vec2 at = vec2(0.25 + fract(0.36 + 0.0032 * t) + atan(v.x, max(v.z, 0.0001)) / TAU, 0.5 - asin(clamp(v.y, -1.0, 1.0)) / 3.14159265);
    vec3 look = vec3(0.1, 0.25, 0.5);
    if (u_photoOn > 0.5) look = pow(vec3(ofEarth(0.0, at), ofEarth(1.0, at), ofEarth(2.0, at)), vec3(2.2));
    // Its seas shine where the sun strikes them; its air is blue, and there is more of it to see through at the edge.
    float sea = smoothstep(0.02, 0.12, look.b - look.r);
    vec3 n = vec3(e, z);
    float lit = smoothstep(-0.1, 0.62, dot(n, sun));
    float shine = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), n), sun), 0.0), 26.0) * sea;
    float air = pow(1.0 - z, 2.6);
    look = mix(look * vec3(1.0, 1.02, 1.08), vec3(0.24, 0.5, 1.0), 0.62 * air) + vec3(1.0, 0.92, 0.75) * 0.5 * shine;
    float in_ = smoothstep(1.0 + 0.8 / ER, 1.0 - 0.8 / ER, el);
    col = mix(col, look * lit * 0.1, in_);
    spark = mix(spark, look * lit * 0.92, in_);
    float round_ = smoothstep(-0.55, 0.75, dot(e / max(el, 0.01), normalize(sun.xy)));
    spark += u_c3 * round_ * (0.5 * exp(-abs(el - 1.0) * ER / 1.5) + (1.0 - in_) * 0.12 * exp(-(el - 1.0) * ER / 7.0));
  }
  // The moon. Its edge is not quite even: there are mountains on it.
  float edge = 1.0 + (3.4 * (noise(vec2(a * 62.0 + 0.9 * 0.0085 * t * 62.0, 3.0)) - 0.5) + 1.6 * (noise(vec2(a * 190.0, 7.0)) - 0.5)) / R;
  float disk = smoothstep(edge + 0.7 / R, edge - 0.7 / R, r);
  if (disk > 0.0) {
    float z = sqrt(max(1.0 - r * r, 0.0));
    vec3 n = vec3(d, z);
    float lon = atan(d.x, max(z, 0.002));
    float lat = degrees(asin(clamp(-d.y, -1.0, 1.0)));
    float u = (lon + 0.0085 * t + 0.022 * u_move.y) / TAU + 0.36;
    float rock = 0.4;
    if (u_photoOn > 0.5) rock = texture2D(u_photo, vec2(u, 0.75 * clamp((33.75 - lat) / 67.5, 0.002, 0.985)), -0.6).r;
    // Finer than the map goes, the ground is still rough.
    vec2 q = vec2(u * 2400.0, lat * 6.6);
    float grit = (noise(q) - 0.5) * 0.6 + (noise(q * 2.3 + 5.0) - 0.5) * 0.4;
    float light = pow(clamp(rock * (1.0 + 0.16 * grit), 0.0, 1.0), 2.2) * 2.4;
    // The sun is low, off to the left, and a little up; the light goes as the ground turns away from it.
    float day = max(dot(n, normalize(vec3(-0.9, -0.3, 0.2))), 0.0);
    light *= smoothstep(0.0, 0.85, day) * (0.55 + 0.6 * day) * smoothstep(-0.02, 0.16, z + 0.03);
    vec3 dust = mix(u_c2, u_c1, smoothstep(0.1, 0.6, light));
    vec3 look = dust * light;
    col = mix(col, look * 0.16, disk);
    spark = mix(spark, look * 0.21 * smoothstep(0.12, 0.7, light), disk);
  }
  float hush = 1.0 - 0.6 * smoothstep(330.0, 460.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush * (1.0 + 0.2 * u_move.w);
}
` }
