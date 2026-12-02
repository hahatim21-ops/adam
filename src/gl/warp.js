// "Living painting": draws a painting through a smooth displacement field, so regions
// (an elephant's trunk, a lion's head, the grass) move a few px without cut-outs,
// tears or doubled edges. Optionally crossfades between two textures.

const MAX = 24;
const KIND = { move: 0, rotate: 1, breathe: 2 };

const VS = `attribute vec2 a; varying vec2 v;
void main(){ v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

const FS = `precision highp float;
varying vec2 v;
uniform sampler2D uA, uB;
uniform float uMix, uTime;
uniform vec2 uSize;
uniform vec4 uR[${MAX}];   // region cx, cy, rx, ry
uniform vec4 uP[${MAX}];   // kind, a, b, c
uniform int uN;
uniform vec4 uWind;        // top, peak, amp, on
uniform vec4 uCalm;        // x0, y0, x1, y1 (no wind here)
uniform vec4 uSky;         // bottom, fade, amp, on (slow billow of the clouds)
uniform sampler2D uC0, uC1;  // actors: cut-outs that walk over the plate (phone elephants)
uniform vec4 uAB[2];       // actor box x0, y0, x1, y1 (painting px, where it was painted)
uniform vec4 uAO[2];       // actor offset dx, dy, rock (rad, about its bottom centre), on

float weight(vec2 p, vec4 r){
  float q = length((p - r.xy) / r.zw);
  return 1.0 - smoothstep(0.4, 1.0, q);
}
vec2 disp(vec2 p){
  vec2 d = vec2(0.0);
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    vec4 r = uR[i]; vec4 q = uP[i];
    float w = weight(p, r);
    if (w <= 0.0) continue;
    if (q.x < 0.5) {
      d += q.yz * w;
    } else if (q.x < 1.5) {
      float an = q.w * w; vec2 o = p - q.yz;
      d += vec2(cos(an) * o.x - sin(an) * o.y, sin(an) * o.x + cos(an) * o.y) - o;
    } else {
      d.y += (p.y - q.z) * (q.w - 1.0) * w;
    }
  }
  return d;
}
vec4 actor(sampler2D tex, vec4 b, vec4 o, vec2 p){
  if (o.w < 0.5) return vec4(0.0);
  vec2 c = vec2((b.x + b.z) * 0.5, b.w);
  vec2 q = p - o.xy - c;
  q = vec2(cos(o.z) * q.x + sin(o.z) * q.y, -sin(o.z) * q.x + cos(o.z) * q.y) + c;
  if (q.x < b.x - 30.0 || q.y < b.y - 30.0 || q.x > b.z + 30.0 || q.y > b.w + 30.0) return vec4(0.0);   // cheap: skip far pixels
  q -= disp(q);
  vec2 uv = (q - b.xy) / (b.zw - b.xy);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(tex, uv);
}
void main(){
  vec2 p = vec2(v.x, 1.0 - v.y) * uSize;
  vec2 d = disp(p);
  if (uSky.w > 0.5) {
    float sk = 1.0 - smoothstep(uSky.x - uSky.y, uSky.x, p.y);
    d += uSky.z * sk * vec2(sin(uTime * 0.23 + p.y * 0.011 + 2.0 * sin(p.x * 0.004 + uTime * 0.13)),
                            0.35 * sin(uTime * 0.19 + p.x * 0.009 + p.y * 0.003));
  }
  if (uWind.w > 0.5) {
    float band = smoothstep(uWind.x, uWind.y, p.y);
    vec2 cin = smoothstep(uCalm.xy - 70.0, uCalm.xy + 40.0, p) * (1.0 - smoothstep(uCalm.zw - 40.0, uCalm.zw + 70.0, p));
    float calm = 1.0 - cin.x * cin.y;
    float sway = 0.6 * sin(uTime * 1.6 + p.x * 0.0042 + sin(p.x * 0.011 + uTime * 0.55) * 1.4)
               + 0.4 * sin(uTime * 2.7 + p.x * 0.017 + p.y * 0.01);
    d.x += uWind.z * band * calm * sway;
  }
  vec2 uv = (p - d) / uSize;
  vec4 ca = texture2D(uA, uv);
  vec4 col = uMix > 0.0 ? mix(ca, texture2D(uB, uv), uMix) : ca;
  vec4 a0 = actor(uC0, uAB[0], uAO[0], p);
  col.rgb = mix(col.rgb, a0.rgb, a0.a);
  vec4 a1 = actor(uC1, uAB[1], uAO[1], p);
  col.rgb = mix(col.rgb, a1.rgb, a1.a);
  gl_FragColor = col;
}`;

export class Warp {
  constructor(canvas, { size, texWidth }) {
    this.canvas = canvas;
    this.size = size;
    canvas.width = texWidth;
    canvas.height = Math.round((texWidth * size[1]) / size[0]);
    const gl = (this.gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: false }));
    if (!gl) throw new Error('WebGL unavailable');
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const pr = (this.pr = gl.createProgram());
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ['uA', 'uB', 'uMix', 'uTime', 'uSize', 'uR', 'uP', 'uN', 'uWind', 'uCalm', 'uSky', 'uC0', 'uC1', 'uAB', 'uAO']) this.u[n] = gl.getUniformLocation(pr, n);
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);
    gl.uniform1i(this.u.uC0, 2);
    gl.uniform1i(this.u.uC1, 3);
    this.AB = new Float32Array(8);
    this.AO = new Float32Array(8);
    gl.uniform2f(this.u.uSize, size[0], size[1]);
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.R = new Float32Array(MAX * 4);
    this.P = new Float32Array(MAX * 4);
    this.tex = [];
  }

  texture(unit, img) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex[unit] = t;
    return this;
  }

  /** An actor is a cut-out (unit 2 or 3) drawn over the painting where it was painted, then moved
   *  by `actors` in render; the warp handles still bend it (trunks, ears). */
  actor(i, img, box) {
    this.texture(2 + i, img);
    this.AB.set(box, i * 4);
    return this;
  }

  /** handles: [{ kind, region:[cx,cy,rx,ry], pivot:[x,y], amount }] — amount: [dx,dy] | degrees | scale
   *  actors: [{ dx, dy, rock (deg) }]  sky: { bottom, fade, amp } */
  render({ mix = 0, time = 0, handles = [], wind = null, actors = [], sky = null }) {
    const gl = this.gl, R = this.R, P = this.P;
    const n = Math.min(MAX, handles.length);
    for (let i = 0; i < n; i++) {
      const h = handles[i];
      R.set(h.region, i * 4);
      const k = KIND[h.kind];
      if (k === 0) P.set([0, h.amount[0], h.amount[1], 0], i * 4);
      else if (k === 1) P.set([1, h.pivot[0], h.pivot[1], (h.amount * Math.PI) / 180], i * 4);
      else P.set([2, h.pivot[0], h.pivot[1], h.amount], i * 4);
    }
    gl.uniform4fv(this.u.uR, R);
    gl.uniform4fv(this.u.uP, P);
    gl.uniform1i(this.u.uN, n);
    gl.uniform1f(this.u.uMix, mix);
    gl.uniform1f(this.u.uTime, time);
    if (wind) {
      gl.uniform4f(this.u.uWind, wind.top, wind.peak, wind.amp, 1);
      const c = wind.calm?.[0] || [0, 0, 0, 0];
      gl.uniform4f(this.u.uCalm, c[0], c[1], c[2], c[3]);
    } else gl.uniform4f(this.u.uWind, 0, 0, 0, 0);
    if (sky) gl.uniform4f(this.u.uSky, sky.bottom, sky.fade, sky.amp, 1);
    else gl.uniform4f(this.u.uSky, 0, 0, 0, 0);
    const AO = this.AO.fill(0);
    actors.forEach((a, i) => { if (a && this.tex[2 + i]) AO.set([a.dx, a.dy, ((a.rock || 0) * Math.PI) / 180, 1], i * 4); });
    gl.uniform4fv(this.u.uAB, this.AB);
    gl.uniform4fv(this.u.uAO, AO);
    for (let i = 0; i < 4; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[i] || this.tex[0]);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** Where a point painted on an actor is drawn now (offset + rock about the actor's bottom centre). */
export function actorPoint(px, py, box, a) {
  const cx = (box[0] + box[2]) / 2, cy = box[3], an = ((a.rock || 0) * Math.PI) / 180;
  const ox = px - cx, oy = py - cy;
  return { x: cx + Math.cos(an) * ox - Math.sin(an) * oy + a.dx, y: cy + Math.sin(an) * ox + Math.cos(an) * oy + a.dy, rot: a.rock || 0 };
}

/** Same displacement as the shader, evaluated in JS — so sprites (party hats) can ride along. */
export function displacement(px, py, handles) {
  let dx = 0, dy = 0, rot = 0;
  for (const h of handles) {
    const [cx, cy, rx, ry] = h.region;
    const q = Math.hypot((px - cx) / rx, (py - cy) / ry);
    const t = Math.min(1, Math.max(0, (q - 0.4) / 0.6));
    const w = 1 - t * t * (3 - 2 * t);
    if (w <= 0) continue;
    if (h.kind === 'move') { dx += h.amount[0] * w; dy += h.amount[1] * w; }
    else if (h.kind === 'rotate') {
      const an = (h.amount * w * Math.PI) / 180, ox = px - h.pivot[0], oy = py - h.pivot[1];
      dx += Math.cos(an) * ox - Math.sin(an) * oy - ox;
      dy += Math.sin(an) * ox + Math.cos(an) * oy - oy;
      rot += h.amount * w;
    } else dy += (py - h.pivot[1]) * (h.amount - 1) * w;
  }
  return { dx, dy, rot };
}
