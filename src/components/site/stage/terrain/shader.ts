export const LAYERS = 4;

export const vertex = /* glsl */ `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.));
void main() { gl_Position = vec4(P[gl_VertexID], 0., 1.); }
`;

export const fragment = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uMap0, uMap1, uMap2, uMap3;
uniform vec4 uBox[${LAYERS}];
uniform vec2 uBlend[${LAYERS}];
uniform vec2 uSize;
uniform vec4 uView;   // the point looked down on, in km, then where it sits on screen, in pixels
uniform vec4 uCamera; // sine and cosine of the heading, km per pixel, height in km
uniform vec3 uAir;
uniform vec4 uShade;
uniform float uExposure, uNight, uCool, uPaper, uClear;
uniform vec2 uWindow; // top and bottom, 0 to 1 down the screen
out vec4 color;

const vec3 NIGHT = vec3(7., 9., 13.) / 255.;
const vec3 PAPER = vec3(.957, .957, .945);
const vec3 LUM = vec3(.3, .5, .2);
const vec2 SUN = vec2(-.985, .174);

vec2 at;

float inside(vec4 box, float soft) {
  vec2 a = smoothstep(vec2(0.), vec2(soft), at - box.xy);
  vec2 b = smoothstep(vec2(0.), vec2(soft), box.zw - at);
  return a.x * a.y * b.x * b.y;
}
vec3 lit(sampler2D map, int i) {
  vec4 box = uBox[i];
  vec3 c = texture(map, vec2(at.x - box.x, box.w - at.y) / (box.zw - box.xy)).rgb;
  // Stored as a square root with stretched color, which hides compression in the shadows.
  c = mix(vec3(dot(c, LUM)), c, 1. / 1.5);
  return c * c * 1.6;
}
// Haze is cool, and warmer toward the sun while it is up.
vec3 haze(vec2 dir) {
  float away = max(0., 1. - dot(dir, SUN));
  return mix(vec3(.050, .076, .124), vec3(.300, .142, .074), .62 * exp(-pow(away / .62, 1.4)) * (1. - uNight));
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 p = (frag - uView.zw) * uCamera.z;
  vec2 off = vec2(p.x * uCamera.y + p.y * uCamera.x, p.y * uCamera.y - p.x * uCamera.x);
  at = uView.xy + off;

  vec3 c = lit(uMap0, 0);
  if (uBlend[1].x > 0.) c = mix(c, lit(uMap1, 1), inside(uBox[1], uBlend[1].y) * uBlend[1].x);
  if (uBlend[2].x > 0.) c = mix(c, lit(uMap2, 2), inside(uBox[2], uBlend[2].y) * uBlend[2].x);
  if (uBlend[3].x > 0.) c = mix(c, lit(uMap3, 3), inside(uBox[3], uBlend[3].y) * uBlend[3].x);

  // Shadows turn blue and sunlit ground stays warm but muted, so an orange route still reads.
  float lum = dot(c, LUM);
  float sun = smoothstep(.006, .042, lum);
  vec3 split = mix(lum * vec3(.42, .95, 1.75) + vec3(.0010, .0028, .0066), mix(c, lum * vec3(1.10, 1.0, .88), .4), sun);
  c = mix(c, split, uCool);
  // Before daylight the ground is only blue.
  c = mix(c, lum * vec3(.060, .092, .170), uNight);

  c = mix(haze(normalize(off + 1e-6)), c, exp(-length(vec3(off, uCamera.w)) * uAir));
  // The ground fades out before its data does, and before its window ends.
  float y = 1. - frag.y / uSize.y;
  vec2 window = smoothstep(0., .07, vec2(y - uWindow.x, uWindow.y - y));
  float ground = inside(uBox[0], 80.) * window.x * window.y;
  c *= ground;

  float head = 1. - smoothstep(0., .2, y);
  c *= (1. - uShade.y * smoothstep(uShade.z, uShade.w, y)) * (1. - uShade.x * head * head);

  c *= uExposure;
  vec3 shown = pow(clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2));
  // The darkest ground matches the page around it.
  shown = max(shown, NIGHT * uCool) + (hash(frag) + hash(frag + 17.3) - 1.) / 255.;
  if (uPaper > 0.) {
    vec3 paper = PAPER * (1. - .34 * (1. - smoothstep(.02, .46, dot(shown, LUM))) * (1. - uPaper));
    shown = mix(shown, paper, smoothstep(0., .6, uPaper));
  }
  float solid = mix(1., ground, uClear);
  color = vec4(shown * solid, solid);
}
`;
