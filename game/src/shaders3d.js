// GLSL for the tilted view. SOLID lights vertex-coloured meshes by the sun and fades them into
// haze with distance. WATER is a sheet at the tide level over the terrain grid: its depth is worked
// out per pixel from each vertex's ground height, so bars emerge and drown as the level moves, the
// shore gets a swash line and a drowned bar breaks white. POINTS draws particles as soft discs.

export const SOLID_VS = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec4 aCol;
uniform mat4 uVP; uniform mat4 uModel;
varying vec3 vN; varying vec4 vC; varying vec3 vW;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz; vN = (uModel * vec4(aNrm, 0.0)).xyz; vC = aCol;
  gl_Position = uVP * w;
}`;

export const SOLID_FS = `
precision mediump float;
uniform vec3 uLight; uniform vec3 uSun; uniform vec3 uEye; uniform vec3 uHaze; uniform float uLit; uniform vec4 uTint; uniform float uAlpha;
varying vec3 vN; varying vec4 vC; varying vec3 vW;
void main() {
  vec3 n = normalize(vN);
  float d = max(dot(n, uLight), 0.0);
  vec3 c = mix(vC.rgb, uTint.rgb, uTint.a);
  c *= mix(vec3(1.0), vec3(0.5) + uSun * 0.66 * d, uLit);
  float f = smoothstep(1300.0, 3400.0, length(vW - uEye));
  gl_FragColor = vec4(mix(c, uHaze, f * 0.7), vC.a * uAlpha);
}`;

export const WATER_VS = `
attribute vec2 aXZ; attribute float aGround; attribute float aBar;
uniform mat4 uVP; uniform float uLevel; uniform float uScale; uniform float uTime; uniform vec3 uDrowned;
varying float vDepth; varying float vRaw; varying float vBar; varying vec3 vW;
void main() {
  vRaw = uLevel - aGround;
  float drowned = aBar < 0.5 ? 0.0 : aBar < 1.5 ? uDrowned.x : aBar < 2.5 ? uDrowned.y : uDrowned.z;
  vBar = step(0.5, aBar) * drowned;
  vDepth = vRaw + 0.2 * vBar;
  float swell = sin(aXZ.x * 0.02 + uTime * 1.4) * sin(aXZ.y * 0.017 - uTime * 1.1) * 1.4;
  vW = vec3(aXZ.x, uLevel * uScale + swell * clamp(vRaw * 6.0, 0.0, 1.0) + 0.3, aXZ.y);
  gl_Position = uVP * vec4(vW, 1.0);
}`;

export const WATER_FS = `
precision highp float;
uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uEye; uniform vec3 uHaze; uniform float uTime;
varying float vDepth; varying float vRaw; varying float vBar; varying vec3 vW;
void main() {
  if (vRaw < -0.002) discard;
  float t = clamp(vDepth / 0.34, 0.0, 1.0);
  float e = t * (2.0 - t);
  vec3 c = mix(uShallow, uDeep, e);
  float ripple = sin(vW.x * 0.045 + uTime * 1.3 + sin(vW.z * 0.03) * 2.0) * sin(vW.z * 0.05 - uTime * 0.9);
  c += vec3(0.07) * ripple * (1.0 - e * 0.5);
  float swash = 0.026 + 0.012 * sin(uTime * 1.6 + vW.x * 0.012 + vW.z * 0.008);
  float foam = smoothstep(swash, swash - 0.018, vRaw);
  float breakers = vBar * smoothstep(0.24, 0.06, vRaw) * smoothstep(0.35, 0.9, sin(vW.x * 0.07 + vW.z * 0.03 - uTime * 3.2) * 0.5 + 0.5 + ripple * 0.3);
  foam = max(foam, breakers);
  c = mix(c, vec3(0.97, 1.0, 0.99), foam * 0.9);
  float a = max(mix(0.45, 0.94, min(1.0, e * 1.4)), foam * 0.95);
  float f = smoothstep(1300.0, 3400.0, length(vW - uEye));
  gl_FragColor = vec4(mix(c, uHaze, f * 0.7), a);
}`;

export const POINTS_VS = `
attribute vec3 aPos; attribute vec4 aCol; attribute float aSize;
uniform mat4 uVP; uniform float uScale;
varying vec4 vC;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
  gl_PointSize = aSize * uScale / gl_Position.w;
  vC = aCol;
}`;

export const POINTS_FS = `
precision mediump float;
varying vec4 vC;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.25, r));
}`;
