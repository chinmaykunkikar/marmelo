#version 300 es
precision highp float;

const int CROWN_TERMS = 7;
const int MARCH_STEPS = 40;
const int WALL_BOUNCES = 3;
const float PI = 3.14159265;

const float REFRACTION = 1.42;
const float FACING_REFLECTANCE = .03;
const float TOUCHING = .0006;
const float NUDGE = .008;

const float CORNER = .2;
const float EDGE = .14;
const float LOWEST = .3;
const float HIGHEST = 2.;
const float TAPER = .07;
const float BELLY = .022;
const float SQUEEZE = .11;
const float CAMBER = .28;

const float HAZE_LEVEL = 5.;
const float HAZE_STEP = .08;
const float SHADOW_REACH = .36;

uniform sampler2D uInk;
uniform vec2 uCanvas;
uniform float uPixelRatio;
uniform float uScale;
uniform vec2 uOrigin;
uniform vec2 uHalf;
uniform float uHeight;
uniform vec2 uTilt;
uniform vec3 uPage;
uniform float uCrown[CROWN_TERMS];
uniform vec2 uShear;
uniform vec3 uPoke;
uniform vec3 uDish;
uniform float uPresence;
uniform vec2 uLamp;
uniform float uGlow;

out vec4 outColor;

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }

float roundedRect(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius;
}

float crown(float x) {
  float c = cos(PI * clamp(x / (2. * uHalf.x) + .5, 0., 1.));
  float height = uCrown[CROWN_TERMS - 1];
  for (int i = CROWN_TERMS - 2; i >= 0; i--) height = height * c + uCrown[i];
  float spare = min(height, HIGHEST) - LOWEST;
  float softened = LOWEST + .5 * (spare + sqrt(spare * spare + .02));
  return softened * max(uPresence, .1);
}

float bulgeAt(float rise) { return SQUEEZE * (inversesqrt(max(rise, .25)) - 1.); }

float jelly(vec3 p) {
  float rise = crown(p.x);
  float height = uHeight * rise;
  float t = clamp(p.y / height, 0., 1.);
  p.xz -= uShear * t * t;

  float spread = bulgeAt(rise) + BELLY * sin(PI * t) - TAPER * t * t;
  float side = roundedRect(p.xz, uHalf + spread, CORNER + max(spread, 0.));

  vec2 fromPoke = p.xz - uPoke.xy;
  vec2 fromDish = p.xz - uDish.xy;
  float hollows = uPoke.z * exp(-10. * dot(fromPoke, fromPoke)) + uDish.z * exp(-10. * dot(fromDish, fromDish));
  float sag = hollows + CAMBER * p.z * p.z;
  float middle = .5 * height;
  float lid = abs(p.y + sag * smoothstep(.2, 1., t) - middle) - middle;

  vec2 shell = vec2(side, lid) + EDGE;
  float steepness = 1. + 1.9 * sag / height;
  return (length(max(shell, 0.)) + min(max(shell.x, shell.y), 0.) - EDGE) / steepness;
}

vec3 normalAt(vec3 p) {
  const vec2 e = vec2(.0015, -.0015);
  return normalize(e.xyy * jelly(p + e.xyy) + e.yyx * jelly(p + e.yyx) + e.yxy * jelly(p + e.yxy) + e.xxx * jelly(p + e.xxx));
}

float march(vec3 from, vec3 dir, float side, float start, float limit) {
  float reach = start;
  for (int i = 0; i < MARCH_STEPS; i++) {
    float gap = side * jelly(from + dir * reach);
    if (gap < TOUCHING || reach > limit) break;
    reach += .9 * gap + .0004;
  }
  return reach;
}

float softbox(vec2 p, vec2 centre, vec2 halfSize, float feather) {
  return 1. - smoothstep(-feather, feather, roundedRect(p - centre, halfSize, .08));
}

float studioLights(vec3 dir) {
  if (dir.y < .02) return 0.;
  vec2 ceiling = dir.xz / dir.y;
  float window = 12. * softbox(ceiling, vec2(-1., -1.2), vec2(.56, .38), .09);
  float tube = 7. * softbox(ceiling, vec2(1.55, -.4), vec2(.14, 1.), .07);
  float backlight = 10. * softbox(ceiling, vec2(0., -2.35), vec2(1.6, .3), .18);
  float lamp = 10. * (1. - smoothstep(.18, .36, distance(ceiling, uLamp)));
  return window + tube + backlight + lamp;
}

vec3 studioWalls(vec3 dir) {
  return mix(toLinear(uPage) * .55 + .2, vec3(.97), smoothstep(-.25, .85, dir.y));
}

vec2 inkUv(vec2 at) { return clamp(at / uHalf * .5 + .5, .002, .998); }
vec3 inkAt(vec2 at) { return toLinear(textureLod(uInk, inkUv(at), 0.).rgb); }

float gatheredLight(vec2 at, float wall) {
  float bulge = crown(at.x) - .5 * (crown(at.x - .09) + crown(at.x + .09));
  float focus = clamp(11. * bulge, -.3, .65);
  float glowBand = .42 * smoothstep(.01, .09, wall) * (1. - smoothstep(.09, .19, wall));
  float darkFoot = .4 * (1. - smoothstep(-.02, .08, wall));
  return 1.02 + focus + glowBand - darkFoot;
}

vec3 throughTheJelly(vec3 p, vec3 dir) {
  float carried = 1.;
  float travelled = 0.;
  bool landed = false;

  for (int bounce = 0; bounce <= WALL_BOUNCES; bounce++) {
    float reach = march(p, dir, -1., NUDGE, 4.);
    p += dir * reach;
    travelled += reach;
    landed = p.y < .04;
    if (landed || bounce == WALL_BOUNCES) break;
    vec3 inward = -normalAt(p);
    dir = reflect(dir, inward);
    p += inward * NUDGE;
    carried *= .91;
  }

  float bulge = bulgeAt(crown(p.x));
  vec2 at = vec2(p.x, p.z * uHalf.y / (uHalf.y + bulge));
  vec2 dispersion = dir.xz * .006;
  vec3 ink = vec3(inkAt(at + dispersion).r, inkAt(at).g, inkAt(at - dispersion).b);
  float wall = landed ? -roundedRect(p.xz, uHalf + bulge, CORNER + max(bulge, 0.)) : .25;
  return ink * gatheredLight(p.xz, wall) * (1. + .2 * uGlow) * carried * exp(-.15 * min(travelled, 1.2));
}

vec3 rollOff(vec3 c) {
  const float knee = .82;
  vec3 over = max(c - knee, 0.);
  return min(c, knee) + (1. - knee) * (1. - exp(-over * 2.6));
}

vec4 lookAt(vec2 at) {
  vec3 dir = vec3(0., -uTilt);
  vec3 from = vec3(at.x, -at.y * uTilt.y, at.y * uTilt.x) - dir * 1.3;
  float reach = march(from, dir, 1., .3, 2.2);
  vec3 p = from + dir * reach;
  if (reach > 2.2 || p.y < -.01) return vec4(0.);

  vec3 normal = normalAt(p);
  float away = clamp(1. + dot(dir, normal), 0., 1.);
  float away2 = away * away;
  float mirror = FACING_REFLECTANCE + (1. - FACING_REFLECTANCE) * away2 * away2 * away;
  vec3 mirrored = reflect(dir, normal);

  vec3 inside = throughTheJelly(p - normal * NUDGE, refract(dir, normal, 1. / REFRACTION));
  vec3 color = mix(inside, studioWalls(mirrored), mirror) + studioLights(mirrored) * mirror;
  return vec4(toDisplay(rollOff(color)), 1.);
}

vec3 inkHaze(vec2 at) {
  vec4 sum = vec4(0.);
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 offset = vec2(i, j);
      float weight = exp(-.35 * dot(offset, offset));
      sum += weight * vec4(toLinear(textureLod(uInk, inkUv(at + offset * HAZE_STEP), HAZE_LEVEL).rgb), 1.);
    }
  }
  return sum.rgb / sum.a;
}

vec3 tabletop(vec2 at) {
  vec2 table = vec2(at.x, at.y / uTilt.x);
  vec2 lightDrift = vec2(.1, .16);
  float contact = roundedRect(table - .15 * lightDrift, uHalf, CORNER);
  float thrown = roundedRect(table - lightDrift * uPresence - uShear * .4, uHalf - .04, CORNER);
  if (min(contact, thrown) > SHADOW_REACH) return uPage;

  vec3 stain = inkHaze(table - lightDrift);
  float pool = uPresence * (.66 + .2 * uGlow) * (1. - smoothstep(-.12, SHADOW_REACH, thrown));
  float crease = .5 * uPresence * exp(-24. * max(contact, 0.));
  vec3 ground = toLinear(uPage) * (mix(vec3(1.), stain * .55 + .16, pool) + stain * .34 * pool);
  return toDisplay(ground * (1. - crease * (1. - .45 * stain)));
}

float grain(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(.06711056, .00583715)))) - .5;
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uCanvas.y * uPixelRatio - gl_FragCoord.y) / uPixelRatio;
  vec2 at = (pixel - uOrigin) / uScale;
  vec3 color = tabletop(at);

  vec2 silhouette = uHalf * vec2(1., uTilt.x) + vec2(.2, .34);
  if (roundedRect(at + vec2(0., .5 * uHeight * uTilt.y), silhouette, .1) < 0.) {
    vec2 quarterPixel = vec2(.27, .23) / (uScale * uPixelRatio);
    vec4 seen = .5 * (lookAt(at + quarterPixel) + lookAt(at - quarterPixel));
    color = color * (1. - seen.a) + seen.rgb;
  }

  float shaded = smoothstep(0., .004, distance(color, uPage));
  outColor = vec4(color + grain(gl_FragCoord.xy) / 255. * shaded, 1.);
}
