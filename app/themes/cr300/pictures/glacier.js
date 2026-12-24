// Glacier: from the air, where it bends, and the ice opens up in long blue cracks.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 100.0;
  // It flows down and to the right; the cracks lie across the way it goes, and curve with it.
  float bend = 0.62 * sin(q.x * 0.62 + 0.5) + 0.36 * (fbm3(q * 0.5 + 3.0) - 0.5);
  float along = q.y * 0.86 + q.x * 0.5 + bend;
  float across = q.x * 0.86 - q.y * 0.5;
  float v = along * 5.6 + 0.9 * (noise(vec2(across * 1.4, along * 2.0)) - 0.5) + 0.3 * noise(vec2(across * 6.0, along * 5.0));
  float k = floor(v);
  float f = fract(v);
  float open_ = 0.05 + 0.44 * smoothstep(0.34, 0.72, noise(vec2(across * 0.75 + 7.0 * hash1(k), k * 0.6))) * (0.4 + 0.6 * smoothstep(0.3, 0.7, fbm3(q * 0.55 + 11.0)));
  float jag = 0.05 * (noise(vec2(across * 11.0, k)) - 0.5) + 0.03 * (noise(vec2(across * 31.0, k)) - 0.5);
  float lip = f + jag;
  float crack = smoothstep(open_, open_ - 0.03, lip);
  vec3 ice = mix(u_c0, u_c1, 0.2 + 0.6 * smoothstep(0.4, 0.75, fbm(q * 1.6 + 5.0)) + 0.24 * f);
  ice = mix(ice, u_c4, 0.3 * smoothstep(0.55, 0.8, fbm3(q * 0.9 + 21.0)));
  ice *= 0.985 + 0.03 * noise(p * vec2(0.3, 0.5));
  // Down in one the ice is blue, and the wall away from the sun is bluer.
  float down = clamp(lip / max(open_, 0.01), 0.0, 1.0);
  vec3 blue = mix(u_c3, u_c2, smoothstep(0.1, 0.9, down));
  blue = mix(blue, u_c4, 0.45 * smoothstep(0.72, 1.0, down));
  vec3 col = mix(ice, blue, crack);
  spark = -vec3(0.12, 0.05, 0.01) * crack * smoothstep(0.5, 0.05, down);
  col = mix(col, u_c5, 0.85 * smoothstep(0.05, 0.0, abs(lip - open_ - 0.012)));
  // Rock it has carried, in a dark line down the middle.
  float line = across - 1.1 - 0.4 * sin(along * 0.7);
  float dirt = exp(-pow(line / 0.1, 2.0)) * smoothstep(0.3, 0.7, noise(p * vec2(0.2, 0.2))) * (1.0 - crack);
  col = mix(col, vec3(0.62, 0.66, 0.7), 0.5 * dirt);
  return col;
}
` }
