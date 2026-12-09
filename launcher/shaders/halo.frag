#include <flutter/runtime_effect.glsl>

uniform vec2 size;
uniform vec2 center;
uniform vec3 tint;
out vec4 fragColor;

void main() {
  vec2 position = FlutterFragCoord().xy / size;
  vec2 delta = (position - center) * vec2(size.x / size.y, 1.0);
  float radius = length(delta);
  float halo = exp(-radius * radius * 9.0) * 0.14;
  float rim = exp(-pow(abs(radius - 0.43) * 22.0, 2.0)) * 0.032;
  float alpha = halo + rim;
  fragColor = vec4(tint * alpha, alpha);
}
