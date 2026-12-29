#version 300 es
precision highp float;

const int MAX_DROPS = 8;
const float DROP_EDGE = .004;
const float STROKE_WIDTH = .106;

uniform sampler2D uSource;
uniform vec2 uHalf;
uniform int uDropCount;
uniform vec3 uDrops[MAX_DROPS];
uniform vec3 uDyes[MAX_DROPS];
uniform vec4 uStroke;

out vec4 outColor;

vec4 weigh(vec2 uv, float weight) {
  return vec4(textureLod(uSource, uv, 0.).rgb, 1.) * weight;
}

vec3 catmullRom(vec2 uv) {
  vec2 size = vec2(textureSize(uSource, 0));
  vec2 texel = uv * size;
  vec2 centre = floor(texel - .5) + .5;
  vec2 f = texel - centre;
  vec2 f2 = f * f, f3 = f2 * f;

  vec2 before = f2 - .5 * (f3 + f);
  vec2 after = .5 * (f3 - f2);
  vec2 inner = 1. - before - after;
  vec2 innerShift = (2. * f2 - 1.5 * f3 + .5 * f) / inner;

  vec2 low = (centre - 1.) / size;
  vec2 mid = (centre + innerShift) / size;
  vec2 high = (centre + 2.) / size;

  vec4 sum = weigh(mid, inner.x * inner.y);
  sum += weigh(vec2(low.x, mid.y), before.x * inner.y);
  sum += weigh(vec2(high.x, mid.y), after.x * inner.y);
  sum += weigh(vec2(mid.x, low.y), inner.x * before.y);
  sum += weigh(vec2(mid.x, high.y), inner.x * after.y);
  return sum.rgb / sum.a;
}

void main() {
  vec2 p = (gl_FragCoord.xy / vec2(textureSize(uSource, 0)) * 2. - 1.) * uHalf;
  vec3 color = vec3(0.);
  float uncovered = 1.;

  for (int i = uDropCount - 1; i >= 0; i--) {
    float radius = uDrops[i].z;
    if (radius <= 0.) continue;
    vec2 offset = p - uDrops[i].xy;
    float reach = length(offset);
    float cover = 1. - smoothstep(radius - DROP_EDGE, radius + DROP_EDGE, reach);
    color += uncovered * cover * uDyes[i];
    uncovered *= 1. - cover;
    float beforeDrop = sqrt(max(reach * reach - radius * radius, 0.));
    p = uDrops[i].xy + offset * (beforeDrop / max(reach, 1e-4));
  }

  vec2 fromTip = (p - uStroke.xy) / STROKE_WIDTH;
  p -= uStroke.zw * exp(-.5 * dot(fromTip, fromTip));

  vec2 uv = clamp(p / uHalf * .5 + .5, 0., 1.);
  outColor = vec4(color + uncovered * catmullRom(uv), 1.);
}
