// Late Show: the cover of what plays on an old television in a dark room: lines and stripes of
// phosphor under curved glass, the color not quite in register, a bar rolling up it, and snow when
// the channel is changed.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The glass bulges: what is on it is drawn in toward the corners.
  vec2 c = (p - vec2(400.0, 225.0)) / vec2(400.0, 225.0);
  c *= 1.0 + 0.045 * dot(c.yx, c.yx);
  vec2 q = c * vec2(400.0, 225.0) + vec2(400.0, 225.0);
  // The set is a poor one: its lines wander, and every so often it loses its hold for a moment.
  float line = floor(q.y / 3.0);
  float slip = smoothstep(0.72, 0.8, noise(vec2(t * 0.31, 4.0)));
  float tear = smoothstep(0.0, 26.0, 40.0 - abs(q.y - mod(t * 71.0, 900.0) + 200.0));
  float jog = 1.3 * (noise(vec2(line * 0.31, t * 9.0)) - 0.5) + slip * tear * 34.0 * (noise(vec2(line * 0.17, floor(t * 15.0))) - 0.35);
  float change = u_move.w * u_move.w;
  jog += change * 60.0 * (noise(vec2(line * 0.05, floor(t * 24.0))) - 0.5);
  float roll = change * 70.0 * sin(t * 9.0);
  vec2 at = q + vec2(jog, roll) + 0.25 * g_pan;
  vec2 uv = (at - vec2(400.0, 225.0)) / 800.0 + 0.5 + 0.012 * vec2(sin(t * 0.09), cos(t * 0.07));
  // Color comes in late and smeared; the light of the picture is on time.
  vec3 sharp = sleeveAt(uv);
  vec3 smear = 0.4 * sleeveAt(uv - vec2(0.006, 0.0)) + 0.35 * sleeveAt(uv - vec2(0.014, 0.0)) + 0.25 * sleeveAt(uv - vec2(0.024, 0.001));
  vec3 c0 = smear * (luma(sharp) + 0.002) / (luma(smear) + 0.002);
  // And a ghost, off to the right of everything.
  c0 += 0.13 * sleeveAt(uv - vec2(0.045, 0.0));
  // Phosphor: three stripes to a point, and between one line and the next the dark.
  float stripe = mod(floor(q.x), 3.0);
  vec3 mask = stripe < 0.5 ? vec3(1.9, 0.42, 0.42) : stripe < 1.5 ? vec3(0.42, 1.9, 0.42) : vec3(0.42, 0.42, 1.9);
  float beam = 0.55 + 0.75 * pow(0.5 + 0.5 * cos(TAU * (q.y / 3.0)), 1.5);
  vec3 col = c0 * mix(vec3(1.0), mask, 0.62) * beam;
  // The bar that rolls up it, where the camera and the set do not agree.
  float bar = fract(q.y / 620.0 + t * 0.055);
  col *= 0.82 + 0.4 * smoothstep(0.0, 0.3, bar) * smoothstep(0.62, 0.3, bar);
  // Snow: a little always, a good deal when it slips, and nothing but when the song changes.
  float snow = hash2(floor(vec2(q.x / 2.0, q.y / 3.0)) + floor(t * 24.0) * vec2(0.37, 0.73));
  float much = 0.045 + 0.35 * slip * tear + 0.9 * change;
  col = mix(col, vec3(u_look.x * 1.6 * snow * snow) * mix(vec3(1.0), mask, 0.4), clamp(much, 0.0, 0.92));
  spark += u_c1 * 0.24 * step(0.985 - 0.05 * change, snow) * clamp(much * 1.6, 0.0, 1.0);
  col += u_c0;
  spark += 0.3 * max(c0 - 0.65 * u_look.x, 0.0) * beam;
  // The room in the glass: a lamp somewhere behind us; and the tube goes dark at its corners.
  vec2 l = (p - vec2(640.0, 78.0)) / vec2(120.0, 60.0);
  col += u_c1 * 0.012 * exp(-dot(l, l));
  float edge = smoothstep(1.02, 0.8, max(abs(c.x), abs(c.y)));
  col *= (0.35 + 0.65 * edge) * (1.0 - 0.16 * dot(c, c));
  spark *= edge;
  return col;
}
` }
