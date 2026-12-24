const atmosphere = /* glsl */ `
uniform vec3 uEye;
uniform vec2 uSun;
uniform float uLevel;
uniform float uDusk;
uniform float uExposure;
uniform float uCool;
const vec3 NIGHT = vec3(7., 9., 13.) / 255.;
const vec3 COOL = vec3(.050, .076, .124);
const vec3 WARM = vec3(.300, .142, .074);
const vec3 ZENITH = vec3(.0036, .0060, .0120);

vec3 horizon(vec2 dir) {
  float toward = dot(dir, uSun);
  vec3 day = mix(COOL, WARM, .62 * exp(-pow((1. - toward) / .62, 1.4)));
  return mix(day, COOL * vec3(.30, .33, .42), uDusk);
}
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 present(vec3 color, vec2 frag) {
  vec3 c = pow(aces(color * uExposure), vec3(1. / 2.2));
  // On the map, the darkest ground matches the page around it.
  c = max(c, NIGHT * uCool);
  return c + (hash(frag) + hash(frag + 17.3) - 1.) / 255.;
}
`;

const shade = /* glsl */ `
uniform vec2 uSize;
uniform vec4 uShade;
uniform float uPaper;
const vec3 PAPER = vec3(.957, .957, .945);
float veil(vec2 frag) {
  float y = 1. - frag.y / uSize.y;
  float foot = smoothstep(uShade.z, uShade.w, y);
  float head = 1. - smoothstep(0., .2, y);
  return (1. - uShade.y * foot) * (1. - uShade.x * head * head);
}
`;

export const skyVertex = /* glsl */ `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.));
void main() { gl_Position = vec4(P[gl_VertexID], .99999, 1.); }
`;

export const skyFragment = /* glsl */ `#version 300 es
precision highp float;
${atmosphere}
${shade}
uniform vec3 uRight, uUp, uForward;
uniform vec3 uLens;
out vec4 color;
void main() {
  vec2 p = vec2(gl_FragCoord.x - uLens.x, gl_FragCoord.y - (uSize.y - uLens.y)) / uLens.z;
  vec3 ray = normalize(uForward + uRight * p.x + uUp * p.y);
  // Elevation above the visible horizon, which drops as the camera climbs.
  float dip = sqrt(max(uEye.z, 0.) * 2. / 7430.) * uLevel;
  float e = max(asin(clamp(ray.z, -1., 1.)) + dip, 0.);
  vec3 c = ZENITH * (1. - .55 * uDusk) + horizon(normalize(ray.xy + 1e-6)) * exp(-e * vec3(19., 16., 13.5));
  // Past the edge of the chart there is no sky to see, only dark. The rest goes as the camera climbs.
  c *= smoothstep(-.12, 0., ray.z + dip) * (1. - smoothstep(22., 80., uEye.z));
  color = vec4(mix(present(c * veil(gl_FragCoord.xy), gl_FragCoord.xy), PAPER, smoothstep(0., .6, uPaper)), 1.);
}
`;

export const landVertex = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
layout(location = 0) in vec3 aGrid;
uniform sampler2D uHeight;
uniform mat4 uMatrix;
uniform vec3 uEye;
uniform vec4 uPatch;
uniform vec4 uChunk;
uniform vec2 uStep;
uniform float uLevel;
uniform float uFlat;
out vec3 vWorld;
void main() {
  ivec2 size = textureSize(uHeight, 0);
  ivec2 cell = min(ivec2(uChunk.xy + aGrid.xy * uChunk.z), size - 1);
  vec2 raw = texelFetch(uHeight, cell, 0).rg;
  float high = floor(raw.r * 255. + .5), low = floor(raw.g * 255. + .5);
  // The low byte runs back down on odd steps so it compresses without jumps.
  float h = (high * 256. + (mod(high, 2.) > .5 ? 255. - low : low)) * uStep.y;
  vec2 xy = vec2(uPatch.x + (float(cell.x) + .5) * uStep.x, uPatch.y - (float(cell.y) + .5) * uStep.x);
  vec2 d = xy - uEye.xy;
  vWorld = vec3(xy, h);
  float z = mix(h, 1., uFlat) - aGrid.z * uChunk.w - uLevel * dot(d, d) / 14860.;
  gl_Position = uMatrix * vec4(xy, z, 1.);
}
`;

export const LAYERS = 6;

export const landFragment = /* glsl */ `#version 300 es
precision highp float;
${atmosphere}
${shade}
uniform sampler2D uMap0, uMap1, uMap2, uMap3, uMap4, uMap5, uNoise;
uniform vec4 uBox[${LAYERS}];
uniform vec2 uBlend[${LAYERS}];
uniform vec4 uHole;
uniform float uDetail;
in vec3 vWorld;
out vec4 color;

const mat2 TURN = mat2(.799, .602, -.602, .799);

float inside(vec4 box, float soft) {
  vec2 a = smoothstep(vec2(0.), vec2(soft), vWorld.xy - box.xy);
  vec2 b = smoothstep(vec2(0.), vec2(soft), box.zw - vWorld.xy);
  return a.x * a.y * b.x * b.y;
}
vec3 lit(sampler2D map, int i) {
  vec4 box = uBox[i];
  vec3 c = texture(map, vec2(vWorld.x - box.x, box.w - vWorld.y) / (box.zw - box.xy)).rgb;
  // Stored as a square root with stretched color, which hides compression in the shadows.
  c = mix(vec3(dot(c, vec3(.3, .5, .2))), c, 1. / 1.5);
  return c * c * 1.6;
}
// Average density of an exponential layer between the eye and the ground.
float layer(float depth) {
  float a = uEye.z / depth, b = vWorld.z / depth, d = a - b;
  return abs(d) < .001 ? exp(-a) : (exp(-b) - exp(-a)) / d;
}
void main() {
  if (all(greaterThan(vWorld.xy, uHole.xy)) && all(lessThan(vWorld.xy, uHole.zw))) discard;
  vec3 c = lit(uMap0, 0);
  if (uBlend[1].x > 0.) c = mix(c, lit(uMap1, 1), inside(uBox[1], uBlend[1].y) * uBlend[1].x);
  if (uBlend[2].x > 0.) c = mix(c, lit(uMap2, 2), inside(uBox[2], uBlend[2].y) * uBlend[2].x);
  if (uBlend[3].x > 0.) c = mix(c, lit(uMap3, 3), inside(uBox[3], uBlend[3].y) * uBlend[3].x);
  if (uBlend[4].x > 0.) c = mix(c, lit(uMap4, 4), inside(uBox[4], uBlend[4].y) * uBlend[4].x);
  if (uBlend[5].x > 0.) c = mix(c, lit(uMap5, 5), inside(uBox[5], uBlend[5].y) * uBlend[5].x);

  vec3 path = vWorld - uEye;
  float dist = length(path);
  float near = uDetail * (1. - smoothstep(10., 46., dist));
  // Rough up slopes more than flat ground, where stretched noise turns into streaks.
  vec3 face = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  near *= mix(.2, 1.3, smoothstep(.01, .16, 1. - abs(face.z)));
  if (near > 0.) {
    vec2 g = (texture(uNoise, TURN * vWorld.xy * 1.3).rg - .5) * .5
           + (texture(uNoise, vWorld.yx * TURN * 3.7).rg - .5) * .55
           + (texture(uNoise, TURN * TURN * vWorld.xy * 9.1).rg - .5) * .3;
    c *= max(.3, 1. + near * dot(g, vec2(-1.3, .7)));
  }

  // At dusk the valleys go blue and only the highest snow keeps some light.
  float lum = dot(c, vec3(.3, .5, .2));
  float summit = smoothstep(2.7, 5.0, vWorld.z);
  vec3 late = lum * vec3(.060, .092, .170) + c * vec3(.62, .30, .26) * summit * summit;
  c = mix(c, late, uDusk);
  // On the map, shadows turn blue and sunlit ground stays warm but muted, so an orange route still reads.
  float sun = smoothstep(.006, .042, lum);
  vec3 split = mix(lum * vec3(.42, .95, 1.75) + vec3(.0010, .0028, .0066), mix(c, lum * vec3(1.10, 1.0, .88), .4), sun);
  c = mix(c, split, uCool);

  // Thin air over distance, plus haze that settles in the valleys.
  vec3 air = exp(-dist * vec3(.0072, .0084, .0104) * layer(7.5));
  float haze = exp(-dist * .038 * layer(.74) * smoothstep(3.6, 1.0, vWorld.z));
  vec3 glow = horizon(normalize(path.xy + 1e-6));
  c = c * air * haze + glow * (1. - air * haze);
  // From high up, the chart fades into the dark before its data runs out.
  c *= mix(1., inside(uBox[0], 80.), smoothstep(16., 60., uEye.z));

  c *= veil(gl_FragCoord.xy);
  vec3 shown = present(c, gl_FragCoord.xy);
  if (uPaper > 0.) {
    float relief = dot(shown, vec3(.3, .5, .2));
    vec3 paper = PAPER * (1. - .34 * (1. - smoothstep(.02, .46, relief)) * (1. - uPaper));
    shown = mix(shown, paper, smoothstep(0., .6, uPaper));
  }
  color = vec4(shown, 1.);
}
`;
