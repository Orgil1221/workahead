// Daylight hero renderer: a dark wall with the headline cut out of it, sunlight through the
// letters, volumetric shafts, a polished floor and glass panels that refract the light.
// Raw WebGL 1, three passes:
//   1. occlusion (1/3 size): light that gets through the letters and louvers
//   2. shafts    (1/2 size): 90-step march from every pixel toward the sun through pass 1
//   3. picture   (full):     wall, floor, reflections, dust, glass refraction, tone mapping
// The shaft pass runs at half resolution (shafts are smooth, so this is invisible) to keep
// the heavy loop at a quarter of the cost.

// wander: on touch screens, where there is no pointer to steer the sun, it slowly circles this
// area on its own: the left corner in the morning, high in the middle at noon, the right corner
// in the evening. [centre x, centre y, reach x, reach y] in the same units as sun.
export const MOODS = {
  morning: { sun: [0.27, 0.6], light: [1, 0.74, 0.52], air: [0.5, 0.58, 0.95], wander: [0.2, 0.7, 0.13, 0.09] },
  noon: { sun: [0.44, 0.9], light: [1, 0.96, 0.88], air: [0.7, 0.82, 1], wander: [0.5, 0.86, 0.16, 0.05] },
  evening: { sun: [0.7, 0.52], light: [1, 0.5, 0.24], air: [0.62, 0.4, 0.72], wander: [0.8, 0.64, 0.13, 0.09] },
};

// Time of day in Ulaanbaatar decides the light a visitor first sees.
export function moodNow() {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ulaanbaatar', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return hour < 11 ? 'morning' : hour < 16 ? 'noon' : 'evening';
}

const VERT = `attribute vec2 aPos; varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMMON = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uText;
uniform vec2 uSun;
uniform float uAspect;
uniform float uOpen;
uniform float uSlatCount;
uniform float uFloor;
uniform float uBright;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float glyph(vec2 p) {
  if (p.y < uFloor || p.x < 0.0 || p.x > 1.0 || p.y > 1.0) return 0.0;
  return TEX(uText, vec2(p.x, 1.0 - p.y)).r;
}
float slat(vec2 p) {
  float T = 0.5 * (1.0 - uOpen * 0.92);
  return mix(0.14 * uOpen, 1.0, smoothstep(T - 0.09, T + 0.09, abs(fract(p.y * uSlatCount) - 0.5)));
}
float sky(vec2 p) {
  vec2 q = (p - uSun) * vec2(uAspect, 1.0);
  float r = sqrt(dot(q, q) + 1e-8);
  return smoothstep(0.06, 0.048, r) * 2.6 + exp(-6.0 * r) * 0.9 + exp(-1.8 * r) * 0.34 + 0.2;
}`;

const OCCLUSION = `${COMMON}
void main() {
  float v = clamp(sky(vUv) * glyph(vUv) * slat(vUv) * uBright * 0.25, 0.0, 1.0);
  gl_FragColor = vec4(v, v, v, 1.0);
}`;

const SHAFTS = `${COMMON}
uniform sampler2D uOcc;
void main() {
  vec2 d = (uSun - vUv) / 90.0;
  vec2 p = vUv + d * hash(gl_FragCoord.xy);
  float w = 1.0;
  float s = 0.0;
  for (int i = 0; i < 90; i++) { s += TEX(uOcc, p).r * w; w *= 0.978; p += d; }
  gl_FragColor = vec4(vec3(clamp(s / 40.0, 0.0, 2.0)), 1.0);
}`;

const PICTURE = `${COMMON}
uniform sampler2D uShaft;
uniform vec3 uSunCol;
uniform vec3 uAir;
uniform float uTime;
uniform vec2 uRes;
uniform vec4 uGlass0;
uniform vec4 uGlass1;
uniform vec4 uGlass2;
uniform vec3 uGlassR;
uniform vec3 uGlassMix;

vec3 wall(vec2 p, vec2 fc) {
  float g = glyph(p);
  vec3 shade = uAir * (0.016 + hash(floor(fc * 0.5)) * 0.01);
  vec3 lit = (uSunCol * sky(p) + uAir * 0.2) * slat(p) * uBright;
  return mix(shade, lit, g);
}
// Louvers seen from far away: once a stripe is thinner than a pixel, use its average.
float slatAA(vec2 p, float footprint) {
  float mean = mix(0.14 * uOpen, 1.0, 0.92 * uOpen);
  return mix(slat(p), mean, smoothstep(0.25, 0.8, footprint * uSlatCount));
}
// Sunlight thrown onto the polished floor through the letters. The floor squeezes the wall
// a lot, so average the light over this pixel's footprint and add a little penumbra.
vec3 floorLight(vec2 p, out float t) {
  t = (uFloor - p.y) / uFloor;
  float k = 1.0 - 0.55 * t;
  float Z = t / k * 0.6;
  vec2 w = vec2(0.5 + (p.x - 0.5) * (1.0 - 0.28 * t) + (uSun.x - 0.5) * Z * 1.1, uFloor + (uSun.y - 0.1) * Z * 2.7);
  float fy = (uSun.y - 0.1) * 2.7 * 0.6 / (k * k) / uFloor / uRes.y + t * 0.004;
  float g = (glyph(w) * 2.0 + glyph(w + vec2(0.0, fy)) + glyph(w - vec2(0.0, fy)) + glyph(w + vec2(fy * 0.6, fy * 0.5)) + glyph(w - vec2(fy * 0.6, fy * 0.5))) / 6.0;
  return uSunCol * (0.85 - 0.35 * t) * g * slatAA(w, fy * 2.0) * uBright * 0.85;
}
vec3 base(vec2 p, vec2 fc) {
  if (p.y >= uFloor) return wall(p, fc);
  float t;
  vec3 c = uAir * 0.012 + floorLight(p, t);
  c += wall(vec2(p.x, 2.0 * uFloor - p.y), fc) * 0.11 * (1.0 - t);
  // The beams in the air, mirrored in the polish.
  c += uSunCol * clamp(TEX(uShaft, vec2(p.x, 2.0 * uFloor - p.y)).r, 0.0, 2.0) * 40.0 * 0.03 * (1.0 - t) * (1.0 - t);
  return c;
}
float shaftAt(vec2 p) { return clamp(TEX(uShaft, p).r, 0.0, 2.0) * 40.0; }
float dustLayer(vec2 px, float cell, vec2 drift, float seed) {
  vec2 q = px / cell + drift * uTime;
  vec2 id = floor(q);
  float h = hash(id + seed);
  if (h < 0.5) return 0.0;
  vec2 pos = vec2(hash(id + seed + 1.7), hash(id + seed + 3.1)) * 0.8 + 0.1;
  float r = length((fract(q) - pos) * cell);
  float twinkle = 0.5 + 0.5 * sin(uTime * (0.8 + h * 2.2) + h * 40.0);
  return smoothstep(1.7, 0.0, r) * twinkle;
}
vec3 scene(vec2 p, vec2 fc) {
  vec2 px = p * uRes;
  float dust = dustLayer(px, 46.0, vec2(0.09, -0.05), 0.0) + 0.8 * dustLayer(px, 83.0, vec2(-0.05, -0.03), 7.0);
  return base(p, fc) + uSunCol * shaftAt(p) * 0.12 * (1.0 + 3.0 * min(dust, 1.0));
}
// What a frosted slab sees: the room behind it, softened over a few pixels.
vec3 frosted(vec2 p, vec2 fc) {
  vec2 o = vec2(5.0) / uRes;
  vec3 c = base(p + o, fc) + base(p - o, fc) + base(p + vec2(o.x, -o.y), fc) + base(p + vec2(-o.x, o.y), fc);
  return c * 0.25 + uSunCol * shaftAt(p) * 0.12;
}
float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float panelDistance(vec2 fc, vec4 g, float r) { return g.z > 0.0 ? sdRoundRect(fc - g.xy, g.zw, r) : 1e5; }
// A glass slab: near its rim the room behind is pulled in from outside (thickness), split
// slightly per channel (dispersion); the rim facing the sun catches the beams and the light
// that crosses the slab gathers on the far inner edge.
vec3 glass(vec3 under, vec2 fc, vec4 g, float r, float amount) {
  if (amount <= 0.0 || g.z <= 0.0) return under;
  vec2 q = fc - g.xy;
  float d = sdRoundRect(q, g.zw, r);
  if (d > 0.5) return under;
  vec2 e = vec2(1.0, 0.0);
  vec2 n = normalize(vec2(sdRoundRect(q + e.xy, g.zw, r) - sdRoundRect(q - e.xy, g.zw, r), sdRoundRect(q + e.yx, g.zw, r) - sdRoundRect(q - e.yx, g.zw, r)) + 1e-5);
  float depth = min(g.z, g.w);
  float rim = clamp(1.0 + d / (depth * 0.9), 0.0, 1.0);
  vec2 offset = n * rim * rim * rim * min(depth, 42.0) * 0.9 / uRes;
  vec2 p = fc / uRes;
  vec3 bent = vec3(frosted(p + offset, fc).r, frosted(p + offset * 1.08, fc).g, frosted(p + offset * 1.16, fc).b);
  bent = bent * 0.92 + uAir * 0.03;
  float shaft = shaftAt(p);
  vec2 toSun = normalize((uSun - p) * uRes + 1e-4);
  float facing = dot(n, toSun);
  float edge = smoothstep(-2.4, -0.3, d) * smoothstep(0.6, -0.3, d);
  bent += uSunCol * edge * (0.25 + 0.75 * max(facing, 0.0)) * (0.06 + shaft * 0.06);
  bent += uSunCol * pow(rim, 4.0) * max(-facing, 0.0) * (0.03 + shaft * 0.07);
  bent += uSunCol * (fc.y - g.y + g.w) / (2.0 * g.w) * 0.02;
  return mix(under, bent, smoothstep(0.5, -0.5, d) * amount);
}
void main() {
  vec2 fc = gl_FragCoord.xy;
  vec3 c = scene(vUv, fc);
  // Only the nearest panel can cover this pixel; shade just that one.
  vec4 g = uGlass0; float r = uGlassR.x; float m = uGlassMix.x;
  float best = panelDistance(fc, uGlass0, uGlassR.x);
  float d1 = panelDistance(fc, uGlass1, uGlassR.y);
  if (d1 < best) { g = uGlass1; r = uGlassR.y; m = uGlassMix.y; best = d1; }
  float d2 = panelDistance(fc, uGlass2, uGlassR.z);
  if (d2 < best) { g = uGlass2; r = uGlassR.z; m = uGlassMix.z; best = d2; }
  if (best < 0.5) c = glass(c, fc, g, r, m);
  vec2 v = vUv - 0.5;
  c *= 1.0 - dot(v, v) * 0.9;
  c = 1.0 - exp(-1.6 * c);
  c += (hash(fc + fract(uTime * 3.7) * 311.0) - 0.5) * 0.028;
  gl_FragColor = vec4(c, 1.0);
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const easeOut = (t) => 1 - (1 - t) ** 3;
const approach = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.warn('[daylight]', gl.getShaderInfoLog(shader)); return null; }
  return shader;
}
// Sampling with an explicit level keeps ANGLE/D3D from flattening the glass branches
// (which would run the glass code on every pixel); plain texture2D when unsupported.
function program(gl, fragment, lod) {
  const header = lod ? '#extension GL_EXT_shader_texture_lod : enable\n#define TEX(s, uv) texture2DLodEXT(s, uv, 0.0)\n' : '#define TEX(s, uv) texture2D(s, uv)\n';
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, header + fragment);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, 'aPos');
  gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[daylight]', gl.getProgramInfoLog(prog)); return null; }
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) { const info = gl.getActiveUniform(prog, i); uniforms[info.name] = gl.getUniformLocation(prog, info.name); }
  return { prog, uniforms };
}

export function createDaylight({ canvas, section, title, glass = [], readout, reducedMotion = false, mood = 'morning', open = 0.8, onLost }) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const lod = Boolean(gl.getExtension('EXT_shader_texture_lod'));
  const passes = { occ: program(gl, OCCLUSION, lod), shaft: program(gl, SHAFTS, lod), picture: program(gl, PICTURE, lod) };
  if (!passes.occ || !passes.shaft || !passes.picture) return null;

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const makeTexture = () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  };
  // Half-float shafts avoid 8-bit banding when the sum is scaled back up; fall back to bytes.
  const halfFloat = gl.getExtension('OES_texture_half_float');
  const halfLinear = gl.getExtension('OES_texture_half_float_linear');
  gl.getExtension('EXT_color_buffer_half_float');
  const makeTarget = (preferFloat) => {
    const target = { texture: makeTexture(), fb: gl.createFramebuffer(), w: 0, h: 0, type: gl.UNSIGNED_BYTE };
    if (preferFloat && halfFloat && halfLinear) target.type = halfFloat.HALF_FLOAT_OES;
    return target;
  };
  const sizeTarget = (target, w, h) => {
    target.w = w; target.h = h;
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, target.type, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
    if (target.type !== gl.UNSIGNED_BYTE && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      target.type = gl.UNSIGNED_BYTE;
      sizeTarget(target, w, h);
    }
  };
  const occ = makeTarget(false);
  const shaft = makeTarget(true);
  const textTexture = makeTexture();
  const textCanvas = document.createElement('canvas');

  const home = MOODS[mood] || MOODS.morning;
  const state = {
    sun: [home.sun[0], home.sun[1] - 0.2], light: [...home.light], air: [...home.air], target: home,
    open: reducedMotion ? open : 0, openTarget: open, bright: reducedMotion ? 1 : 0,
    floor: 0.24, slatCount: 60, scale: 1, glass: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], glassMix: [0, 0, 0], glassShown: [false, false, false],
  };
  if (reducedMotion) state.sun = [...home.sun];
  let frame = 0, start = 0, last = 0, slowFrames = 0, pointer = null, pointerAt = -Infinity, degrees = null;
  let onScreen = true, destroyed = false;
  const wander = !reducedMotion && Boolean(window.matchMedia?.('(hover: none)').matches);

  const buildText = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    textCanvas.width = Math.max(1, Math.round(box.width * ratio));
    textCanvas.height = Math.max(1, Math.round(box.height * ratio));
    const ctx = textCanvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, textCanvas.width, textCanvas.height);
    const style = getComputedStyle(title);
    const size = parseFloat(style.fontSize);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${size * ratio}px ${style.fontFamily}`;
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    // Ask the browser where each glyph landed, then redraw it in exactly that spot.
    const range = document.createRange();
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.data;
      for (let index = 0; index < text.length; index++) {
        const char = text[index];
        if (/\s/.test(char)) continue;
        range.setStart(node, index); range.setEnd(node, index + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.width) continue;
        const metrics = ctx.measureText(char);
        const ascent = metrics.fontBoundingBoxAscent ?? size * ratio * 0.92;
        const descent = metrics.fontBoundingBoxDescent ?? size * ratio * 0.24;
        const top = (rect.top - box.top) * ratio;
        const baseline = top + (rect.height * ratio - (ascent + descent)) / 2 + ascent;
        ctx.fillText(char, (rect.left - box.left) * ratio, baseline);
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, textTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, textCanvas);
    // About nine louvers to the height of a letter.
    state.slatCount = 9 * box.height / (size * 0.7);
  };

  const measureGlass = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const sx = canvas.width / box.width, sy = canvas.height / box.height;
    state.glass = [0, 1, 2].map((index) => {
      const element = glass[index];
      if (!element?.isConnected) return [0, 0, 0, 0, 0];
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return [0, 0, 0, 0, 0];
      const radius = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2);
      return [(rect.left - box.left + rect.width / 2) * sx, (box.bottom - rect.top - rect.height / 2) * sy, rect.width / 2 * sx, rect.height / 2 * sy, radius * sx];
    });
  };

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * state.scale;
    canvas.width = Math.max(2, Math.round(box.width * ratio));
    canvas.height = Math.max(2, Math.round(box.height * ratio));
    sizeTarget(occ, Math.max(1, Math.round(canvas.width / 3)), Math.max(1, Math.round(canvas.height / 3)));
    sizeTarget(shaft, Math.max(1, Math.round(canvas.width / 2)), Math.max(1, Math.round(canvas.height / 2)));
    state.floor = box.width < 600 ? 0.2 : 0.24;
    measureGlass();
  };

  const common = (pass) => {
    const u = pass.uniforms;
    gl.useProgram(pass.prog);
    gl.uniform1i(u.uText, 0);
    gl.uniform2f(u.uSun, state.sun[0], state.sun[1]);
    gl.uniform1f(u.uAspect, canvas.width / canvas.height);
    gl.uniform1f(u.uOpen, state.open);
    gl.uniform1f(u.uSlatCount, state.slatCount);
    gl.uniform1f(u.uFloor, state.floor);
    gl.uniform1f(u.uBright, state.bright);
    return u;
  };
  const render = (time) => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textTexture);

    gl.bindFramebuffer(gl.FRAMEBUFFER, occ.fb);
    gl.viewport(0, 0, occ.w, occ.h);
    common(passes.occ);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shaft.fb);
    gl.viewport(0, 0, shaft.w, shaft.h);
    let u = common(passes.shaft);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, occ.texture);
    gl.uniform1i(u.uOcc, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    u = common(passes.picture);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, shaft.texture);
    gl.uniform1i(u.uShaft, 2);
    gl.uniform3fv(u.uSunCol, state.light);
    gl.uniform3fv(u.uAir, state.air);
    gl.uniform1f(u.uTime, time);
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    state.glass.forEach((g, index) => gl.uniform4f(u[`uGlass${index}`], g[0], g[1], g[2], g[3]));
    gl.uniform3f(u.uGlassR, state.glass[0][4], state.glass[1][4], state.glass[2][4]);
    gl.uniform3fv(u.uGlassMix, state.glassMix);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (readout) {
      const next = Math.round(clamp((state.sun[1] - state.floor) / (1 - state.floor), 0, 1) * 72);
      if (next !== degrees) { degrees = next; readout.textContent = String(next); }
    }
  };

  const step = (now) => {
    frame = 0;
    if (destroyed) return;
    if (!start) { start = now; last = now; }
    const dt = clamp((now - last) / 1000, 0, 0.05);
    // Adaptive quality: 24 slow frames in a row drop the canvas scale by an eighth, down to half.
    if (now - last > 26) slowFrames++; else slowFrames = 0;
    last = now;
    if (slowFrames >= 24 && state.scale > 0.5) { state.scale = Math.max(0.5, state.scale - 0.125); slowFrames = 0; resize(); }
    const t = (now - start) / 1000;
    const intro = easeOut(clamp(t / 2.2, 0, 1));

    for (let i = 0; i < 3; i++) {
      state.light[i] = approach(state.light[i], state.target.light[i], 7, dt);
      state.air[i] = approach(state.air[i], state.target.air[i], 7, dt);
      state.glassMix[i] = approach(state.glassMix[i], state.glassShown[i] ? 1 : 0, 5, dt);
    }
    state.bright = intro;
    state.open = t < 2.2 ? state.openTarget * intro : approach(state.open, state.openTarget, 10, dt);
    // Touch screens: a slow loop (about 26s across, 19s up and down) around the mood's corner.
    const [wx, wy, rx, ry] = state.target.wander;
    const homeX = wander ? wx + Math.sin(t * 0.24) * rx : state.target.sun[0] + Math.sin(t * 0.21) * 0.025;
    const homeY = (wander ? wy + Math.sin(t * 0.33 + 1.1) * ry : state.target.sun[1] + Math.sin(t * 0.17 + 1.3) * 0.018) - 0.2 * (1 - intro);
    if (pointer && now - pointerAt < 2600) {
      state.sun[0] = approach(state.sun[0], pointer[0], 6, dt);
      state.sun[1] = approach(state.sun[1], pointer[1], 6, dt);
    } else if (t < 2.2 && !pointer) {
      state.sun[0] = homeX; state.sun[1] = homeY;
    } else {
      state.sun[0] = approach(state.sun[0], homeX, 1.4, dt);
      state.sun[1] = approach(state.sun[1], homeY, 1.4, dt);
    }
    render(t);
    schedule();
  };
  const schedule = () => {
    if (!frame && !destroyed && !reducedMotion && onScreen && !document.hidden) frame = requestAnimationFrame(step);
  };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  // A still frame for reduced motion: fully lit, no drift, redrawn only on change.
  const still = () => {
    if (destroyed) return;
    state.light = [...state.target.light]; state.air = [...state.target.air]; state.sun = [...state.target.sun];
    state.open = state.openTarget; state.bright = 1;
    state.glassMix = state.glassShown.map((shown) => (shown ? 1 : 0));
    render(0);
  };
  const redraw = () => { if (reducedMotion) still(); else schedule(); };

  const onPointer = (event) => {
    if (event.pointerType === 'touch' || reducedMotion) return;
    const box = canvas.getBoundingClientRect();
    pointer = [clamp((event.clientX - box.left) / box.width, -0.05, 1.05), clamp(1 - (event.clientY - box.top) / box.height, state.floor + 0.12, 1.05)];
    pointerAt = performance.now();
  };
  const onVisibility = () => { if (document.hidden) stop(); else { last = performance.now(); schedule(); } };
  const onLostContext = (event) => { event.preventDefault(); destroyed = true; stop(); onLost?.(); };
  const resizeObserver = new ResizeObserver(() => { resize(); buildText(); redraw(); });
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) { last = performance.now(); schedule(); } else stop();
  });
  const onFonts = () => { buildText(); redraw(); };

  resize();
  buildText();
  resizeObserver.observe(section);
  visibility.observe(section);
  section.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  document.fonts?.addEventListener?.('loadingdone', onFonts);
  canvas.addEventListener('webglcontextlost', onLostContext);
  if (reducedMotion) still(); else schedule();

  return {
    setMood(key) { state.target = MOODS[key] || MOODS.morning; redraw(); },
    setOpen(value) { state.openTarget = clamp(value, 0.08, 1); redraw(); },
    showGlass(index) { if (index == null) state.glassShown = [true, true, true]; else state.glassShown[index] = true; measureGlass(); redraw(); },
    measure() { measureGlass(); redraw(); },
    destroy() {
      destroyed = true; stop();
      resizeObserver.disconnect(); visibility.disconnect();
      section.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      document.fonts?.removeEventListener?.('loadingdone', onFonts);
      canvas.removeEventListener('webglcontextlost', onLostContext);
      // Free what this engine made but keep the context: the same canvas can be mounted again
      // (React StrictMode does exactly that), and a lost context cannot compile shaders.
      if (!gl.isContextLost()) {
        Object.values(passes).forEach((pass) => gl.deleteProgram(pass.prog));
        [occ, shaft].forEach((target) => { gl.deleteFramebuffer(target.fb); gl.deleteTexture(target.texture); });
        gl.deleteTexture(textTexture);
        gl.deleteBuffer(quad);
      }
    },
  };
}

// Side light for the rest of the page: louvered windows in the left and right walls, attached
// to the sections, with the sun outside each wall. A beam is exact and needs no marching: follow
// the ray from a pixel toward the sun to the wall and ask whether it went through a window.
const SKY = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uScale;
uniform float uTime;
uniform vec3 uSunCol;
uniform vec3 uAir;
uniform float uOpen;
uniform vec2 uSunL;
uniform vec2 uSunR;
uniform float uShift;
uniform vec4 uWin[6];
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Blinds 22px apart; blur them as the beam spreads away from the window.
float louver(float y, float soft) {
  float T = 0.5 * (1.0 - uOpen * 0.92);
  float s = 0.04 + soft;
  return mix(0.1 * uOpen, 1.0, smoothstep(T - s, T + s, abs(fract(y / 22.0) - 0.5)));
}
float dustLayer(vec2 px, float cell, vec2 drift, float seed) {
  vec2 q = px / cell + drift * uTime;
  vec2 id = floor(q);
  float h = hash(id + seed);
  if (h < 0.5) return 0.0;
  vec2 pos = vec2(hash(id + seed + 1.7), hash(id + seed + 3.1)) * 0.8 + 0.1;
  float r = length((fract(q) - pos) * cell);
  float twinkle = 0.5 + 0.5 * sin(uTime * (0.8 + h * 2.2) + h * 40.0);
  return smoothstep(1.7, 0.0, r) * twinkle;
}
void main() {
  vec2 V = uRes / uScale;
  vec2 P = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  float beam = 0.0;
  float opening = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 w = uWin[i];
    if (w.x != 0.0) {
      float wall = w.x > 0.0 ? V.x : 0.0;
      vec2 toSun = (w.x > 0.0 ? uSunR : uSunL) - P;
      float k = (wall - P.x) / toSun.x;
      float y = P.y + toSun.y * k;
      float dist = k * length(toSun);
      float soft = 1.5 + dist * 0.032;
      float through = smoothstep(w.y - soft, w.y + soft, y) * (1.0 - smoothstep(w.z - soft, w.z + soft, y));
      beam += through * louver(y - w.y, soft / 30.0) * exp(-dist / (max(V.x, 760.0) * 0.5)) * w.w;
      float here = smoothstep(w.y, w.y + 6.0, P.y) * (1.0 - smoothstep(w.z - 6.0, w.z, P.y));
      float gap = abs(wall - P.x);
      opening += here * (louver(P.y - w.y, 0.02) * exp(-gap / 7.0) + exp(-gap / 70.0) * 0.12) * w.w;
    }
  }
  vec2 drifted = P + vec2(0.0, uShift);
  float air = noise(drifted / 190.0 + vec2(uTime * 0.03, 0.0)) * 0.6 + noise(drifted / 70.0 - vec2(0.0, uTime * 0.02)) * 0.4;
  float dust = dustLayer(drifted, 46.0, vec2(0.09, -0.05), 0.0) + 0.8 * dustLayer(drifted * 0.92, 83.0, vec2(-0.05, -0.03), 7.0);
  vec3 c = uAir * (0.016 + hash(floor(gl_FragCoord.xy * 0.5)) * 0.01);
  c += uSunCol * (beam * 0.17 * (0.5 + 0.7 * air) * (1.0 + 3.5 * min(dust, 1.0)) + opening * 0.8);
  vec2 v = P / V - 0.5;
  c *= 1.0 - dot(v, v) * 0.6;
  c = 1.0 - exp(-1.6 * c);
  c += (hash(gl_FragCoord.xy + fract(uTime * 3.7) * 311.0) - 0.5) * 0.028;
  gl_FragColor = vec4(c, 1.0);
}`;

// layout() returns { heroBottom, end, windows: [[side, top, bottom, strength], ...] } in page px.
// fps caps how often the light is redrawn: anything layered over it with backdrop-filter is
// recomputed on every redraw, and the dust drifts slowly enough for 30fps to look the same.
export function createSkyLight({ canvas, layout, watch, reducedMotion = false, mood = 'morning', open = 0.8, fps = 0 }) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const pass = program(gl, SKY, false);
  if (!pass) return null;
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(pass.prog);
  const u = pass.uniforms;

  const start = MOODS[mood] || MOODS.morning;
  const state = { target: start, light: [...start.light], air: [...start.air], open, openTarget: open, scale: 1, layout: { heroBottom: 0, end: 1, windows: [] } };
  const windows = new Float32Array(24);
  let frame = 0, began = 0, last = 0, slowFrames = 0, destroyed = false, width = 1, height = 1;
  const interval = fps > 0 ? 1000 / fps : 0;
  const slowAfter = Math.max(26, interval + 10);

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    width = box.width; height = box.height;
    // Soft light: two thirds of the CSS resolution is plenty.
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * 0.66 * state.scale;
    canvas.width = Math.max(2, Math.round(width * ratio));
    canvas.height = Math.max(2, Math.round(height * ratio));
  };
  const measure = () => { state.layout = layout(); };
  // Covered by the hero (which paints its own room) until the hero's bottom edge comes up.
  const visible = () => !document.hidden && window.scrollY + window.innerHeight > state.layout.heroBottom + 1;

  const render = (time) => {
    const scroll = window.scrollY;
    const { heroBottom, end } = state.layout;
    // The sun sinks a little as you read down the page, so the beams slowly change angle.
    const progress = clamp((scroll + height - heroBottom) / Math.max(1, end - heroBottom), 0, 1);
    const sway = Math.sin(time * 0.2) * 0.025;
    windows.fill(0);
    state.layout.windows.slice(0, 6).forEach((w, index) => windows.set([w[0], w[1] - scroll, w[2] - scroll, w[3]], index * 4));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uScale, canvas.width / width);
    gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uSunCol, state.light);
    gl.uniform3fv(u.uAir, state.air);
    gl.uniform1f(u.uOpen, state.open);
    // On a narrow phone the sun sits relatively further out, so beams still cross the screen.
    const reach = Math.max(width, height * 0.9);
    gl.uniform2f(u.uSunR, width + reach * (0.45 + sway), -height * (0.62 - 0.34 * progress));
    gl.uniform2f(u.uSunL, -reach * (0.45 - sway), -height * (0.55 - 0.32 * progress));
    gl.uniform1f(u.uShift, scroll * 0.45);
    gl.uniform4fv(u['uWin[0]'], windows);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const step = (now) => {
    frame = 0;
    if (destroyed || !visible()) { last = 0; return; }
    if (!began) began = now;
    if (interval && last && now - last < interval - 4) { schedule(); return; }
    const dt = last ? clamp((now - last) / 1000, 0, 0.05) : 0;
    if (last && now - last > slowAfter) slowFrames++; else slowFrames = 0;
    last = now;
    if (slowFrames >= 24 && state.scale > 0.5) { state.scale = Math.max(0.5, state.scale - 0.125); slowFrames = 0; resize(); }
    for (let i = 0; i < 3; i++) {
      state.light[i] = reducedMotion ? state.target.light[i] : approach(state.light[i], state.target.light[i], 7, dt);
      state.air[i] = reducedMotion ? state.target.air[i] : approach(state.air[i], state.target.air[i], 7, dt);
    }
    state.open = reducedMotion ? state.openTarget : approach(state.open, state.openTarget, 10, dt);
    render(reducedMotion ? 0 : (now - began) / 1000);
    // Reduced motion: draw on scroll and on changes only; otherwise let the dust drift.
    if (!reducedMotion) schedule();
  };
  const schedule = () => { if (!frame && !destroyed) frame = requestAnimationFrame(step); };
  const onScroll = () => schedule();
  // Resizing clears the canvas, so redraw on the next frame even under an fps cap.
  const onChange = () => { resize(); measure(); last = 0; schedule(); };
  const onVisibility = () => { last = 0; schedule(); };
  const observer = new ResizeObserver(onChange);

  resize();
  measure();
  observer.observe(canvas);
  watch.forEach((element) => element && observer.observe(element));
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  schedule();

  return {
    setMood(key) { state.target = MOODS[key] || MOODS.morning; schedule(); },
    setOpen(value) { state.openTarget = clamp(value, 0.08, 1); schedule(); },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      if (!gl.isContextLost()) { gl.deleteProgram(pass.prog); gl.deleteBuffer(quad); }
    },
  };
}
