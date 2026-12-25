import { photo } from "@/content/photo";

const vector = (values: readonly number[]) => `vec${values.length}(${values.map((n) => n.toFixed(5)).join(", ")})`;

/** Light, in the values the photo itself has. Its lit and shaded snow set the scale. */
const light = /* glsl */ `
precision highp float;
// Low and almost straight ahead of them, further right than the real sun was. The nose, the rotor hub and the front
// edges catch the last of it, and the side we see stays dark.
const vec3 SUN = normalize(vec3(0.980, 0.24, 0.017));
const vec3 GLOW = vec3(4.20, 2.00, 1.04);
uniform float uSun;

vec3 sky(vec3 d) {
  vec3 c = mix(vec3(.50, .47, .56), vec3(.30, .36, .50), smoothstep(0., .5, d.y));
  float west = max(dot(normalize(d.xz + 1e-5), normalize(SUN.xz)), 0.);
  c += GLOW * .4 * uSun * west * west * west * exp(-abs(d.y) * 6.);
  return mix(vec3(.05, .065, .10), c, smoothstep(-.08, .06, d.y));
}
/** All the soft light that reaches a surface facing \`n\`. From below it's what the snow throws back. */
vec3 around(vec3 n) {
  float west = max(.35 + .65 * dot(n, SUN), 0.);
  return mix(vec3(.095, .12, .18), vec3(.36, .42, .56), smoothstep(-1., 1., n.y)) + GLOW * .035 * uSun * west * west;
}
/** The sun on a satin surface: a little everywhere it reaches, more where it glances off toward the camera. */
vec3 direct(vec3 own, vec3 n, vec3 view, float shine, float tight) {
  float facing = max(dot(n, SUN), 0.);
  vec3 h = normalize(view + SUN);
  float sheen = pow(max(dot(n, h), 0.), tight) * (.05 + .9 * pow(1. - max(dot(view, h), 0.), 5.)) * tight * .13;
  return GLOW * uSun * (own * facing + shine * sheen * sqrt(facing));
}
`;

export const bodyVertex = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aNormal;
layout(location = 2) in vec2 aLight;
layout(location = 3) in float aKind;
uniform vec3 uLow, uSize;
uniform mat4 uBody, uView;
uniform vec3 uNudge;
out vec3 vAt, vNormal, vModel;
out vec2 vLight;
out float vUp;
flat out float vKind;
void main() {
  vec2 o = aNormal * 2. - 1.;
  vec3 n = vec3(o, 1. - abs(o.x) - abs(o.y));
  float t = max(-n.z, 0.);
  n.xy += vec2(n.x < 0. ? t : -t, n.y < 0. ? t : -t);
  vModel = uLow + aAt * uSize;
  vec4 at = uBody * vec4(vModel, 1.);
  vAt = at.xyz;
  vUp = normalize(n).y;
  vNormal = mat3(uBody) * n;
  vLight = aLight;
  vKind = aKind;
  gl_Position = uView * at;
  if (abs(aKind - 5.) < .5) gl_Position.xyz += uNudge * gl_Position.w; // only the markings
}`;

export const bodyFragment = /* glsl */ `#version 300 es
${light}
// Half the length and width of the arms of the red cross. The whole marking is 1.
uniform vec2 uArms;
in vec3 vAt, vNormal, vModel;
in vec2 vLight;
in float vUp;
flat in float vKind;
out vec4 color;

/** Panels that don't quite match, a few of the seams between them, soot behind the exhaust and dirt underneath. */
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
float wear(vec3 p) {
  vec2 grid = vec2(p.z * .92 + .42 * sin(p.z * 1.7) + .2 * sin(p.z * 4.1), p.y * 1.7 + .3 * sin(floor(p.z * .92) * 2.3));
  vec2 cell = floor(grid), seam = .5 - abs(fract(grid) - .5);
  float line = (1. - smoothstep(0., .03, seam.x)) * hash(floor(grid.xx + .5)) + (1. - smoothstep(0., .05, seam.y)) * step(.55, hash(cell + 7.)) * .6;
  float soot = smoothstep(.7, -.5, p.z) * smoothstep(-6., -1.2, p.z) * smoothstep(1.7, 2.35, p.y);
  return (1. + .22 * (hash(cell) - .5) - .3 * min(line, 1.)) * (1. - .5 * soot) * mix(1., .62, smoothstep(.1, -.7, vUp));
}
void main() {
  vec3 view = normalize(-vAt), n = normalize(vNormal);
  n = normalize(n - view * min(dot(n, view), 0.));
  int kind = int(vKind + .5);
  // Paint, glass, tires and frames, dark metal, bright metal, the marking, the exhaust outlets, the camera ball.
  vec3 own = vec3[8](vec3(.047, .049, .047), vec3(.008), vec3(.012), vec3(.036), vec3(.38, .37, .35), vec3(.62), vec3(.013), vec3(.012))[kind];
  bool glass = kind == 1 || kind == 7;
  float open = vLight.x, sun = vLight.y, shine = glass ? .35 : kind == 4 ? .7 : kind == 2 ? .3 : .75;
  if (kind == 0) own *= wear(vModel);
  if (kind == 5) {
    // The marking on both cabin doors and the nose: a white square with a red cross.
    vec2 p = abs(vLight - .5);
    bool red = max(p.x, p.y) < uArms.x && min(p.x, p.y) < uArms.y;
    // Brighter than the shade around it, or the cross couldn't be made out from here. The nose faces the sky and needs less.
    float lift = mix(2.4, 1.4, smoothstep(0., .6, vUp));
    own = (red ? vec3(.40, .020, .026) * 1.67 : vec3(.60)) * lift;
    open = 1.;
    sun = .08;
    shine = .2;
  }
  float edge = pow(1. - max(dot(n, view), 0.), 5.);
  vec3 c = own * around(n) * open + direct(own, n, view, shine, glass ? 700. : 26.) * sun;
  c += sky(reflect(-view, n)) * (glass ? .11 + .5 * edge : (.018 + .16 * edge) * min(shine, 1.)) * open;
  color = vec4(c, 1.);
}`;

/** Every blade is drawn once per step of the exposure, so it blurs along the way it travels. */
export const bladeVertex = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aNormal;
uniform mat4 uHub, uView;
// Where the first blade is, how far it turns during the exposure, and how many steps that is.
uniform vec3 uSpin;
out vec3 vAt, vNormal;
void main() {
  int blade = gl_InstanceID & 3;
  float a = uSpin.x + float(blade) * 1.5707963 + uSpin.y * ((float(gl_InstanceID >> 2) + .5) / uSpin.z - .5);
  vec2 out_ = vec2(sin(a), cos(a)), lead = vec2(cos(a), -sin(a));
  vec2 p = out_ * aAt.x + lead * aAt.z, n = lead * aNormal.z;
  vec4 at = uHub * vec4(p.x, aAt.y, p.y, 1.);
  vAt = at.xyz;
  vNormal = mat3(uHub) * vec3(n.x, aNormal.y, n.y);
  gl_Position = uView * at;
}`;

export const bladeFragment = /* glsl */ `#version 300 es
${light}
uniform vec3 uSpin;
uniform vec3 uOwn;
in vec3 vAt, vNormal;
out vec4 color;
void main() {
  vec3 view = normalize(-vAt), n = normalize(vNormal);
  if (dot(n, view) < 0.) n = -n;
  // Matte and nearly black, so the sun only catches their front edges.
  vec3 c = uOwn * around(n) + direct(uOwn, n, view, .2, 26.) * .16 + sky(reflect(-view, n)) * .02;
  color = vec4(c, 1.) / uSpin.z;
}`;

export const cover = /* glsl */ `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.));
void main() { gl_Position = vec4(P[gl_VertexID], 0., 1.); }`;

/** Shrinks the picture, adds the haze between here and there, and grades it exactly like the mountain. */
export const finish = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uBodies, uRotors;
uniform float uHour, uSoft;
out vec4 color;

vec3 graded(vec3 light, vec3 tone, float gray) {
  vec3 g = light * tone;
  g = mix(g, dot(light, vec3(.2126, .7152, .0722)) * tone, gray);
  g /= 1. + .12 * g;
  vec3 x = pow(clamp(g, 0., 1.), vec3(1. / 2.2));
  return x + .085 * sin((x - .42) * 3.2987) * x * (1. - x) * 2.6;
}
vec3 graded(vec3 light) {
  vec3 dusk = graded(light, ${vector(photo.grade.dusk)}, 0.);
  if (uHour <= 1.) return mix(graded(light, ${vector(photo.grade.opening)}, 0.), dusk, uHour);
  return mix(dusk, graded(light, ${vector(photo.grade.night)}, .65), min(uHour - 1., 1.));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2;
  vec4 body = vec4(0.), rotor = vec4(0.);
  float all = 0.;
  for (int y = -2; y < 4; y++) for (int x = -2; x < 4; x++) {
    vec2 d = vec2(x, y) - .5;
    float w = exp(-dot(d, d) * uSoft);
    body += w * texelFetch(uBodies, p + ivec2(x, y), 0);
    rotor += w * texelFetch(uRotors, p + ivec2(x, y), 0);
    all += w;
  }
  vec4 c = (rotor + body * (1. - min(rotor.a / all, 1.))) / all;
  float solid = min(c.a, 1.);
  if (solid < .004) { color = vec4(0.); return; }
  vec3 front = graded(c.rgb / solid + vec3(.0015, .0035, .0065));
  // Pages blend in screen values, but edges and blur blend as light. This makes up the difference for a typical background.
  vec3 behind = graded(vec3(.23, .22, .27));
  vec3 both = pow(mix(pow(behind, vec3(2.2)), pow(front, vec3(2.2)), solid), vec3(1. / 2.2));
  float cover = clamp(1. - (1. - solid) * pow(behind.g / both.g, 1.2), 0., 1.);
  color = vec4(clamp(both - (1. - cover) * behind, 0., cover), cover);
}`;
