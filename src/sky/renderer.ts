import { STRIDE, type SkyLayout } from './layout';

export interface View {
  yaw: number;
  /** Angle above the disc, radians. */
  pitch: number;
  zoom: number;
  /** 0 galaxy … 1 skyline */
  morph: number;
  /** Birth time reached by the time-lapse; keeps running past 1 so flashes fade. */
  now: number;
  /** Real seconds that one unit of `now` takes. */
  pace: number;
  time: number;
  /** Birth range to single out, and how strongly. */
  focus: { from: number; to: number; amount: number };
  /** Galaxy centre in clip space. */
  center: [number, number];
  /** Half extents the disc should fill, in clip space. */
  fit: [number, number];
  /** Skyline rectangle in clip space: x, y, width, height. */
  plot: [number, number, number, number];
}

const FOV = 1 / Math.tan((38 * Math.PI) / 360);

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_galaxy;
layout(location=1) in vec2 a_plot;
layout(location=2) in float a_birth;
layout(location=3) in vec3 a_look;
uniform vec4 u_cam;    // cos yaw, sin yaw, cos pitch, sin pitch
uniform vec4 u_proj;   // fov/aspect, fov, distance, -
uniform vec2 u_center;
uniform vec4 u_plot;
uniform vec4 u_t;      // now, pace, time, morph
uniform vec3 u_focus;
uniform vec2 u_res;
flat out vec2 v_light;
flat out float v_size;
void main() {
  float seed = a_look.x;
  float age = (u_t.x - a_birth) * u_t.y;
  if (age < 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; return; }
  float x = a_galaxy.x * u_cam.x - a_galaxy.z * u_cam.y;
  float z = a_galaxy.x * u_cam.y + a_galaxy.z * u_cam.x;
  float y = a_galaxy.y * u_cam.z - z * u_cam.w;
  float d = u_proj.z + z * u_cam.z + a_galaxy.y * u_cam.w;
  vec2 g = vec2(x * u_proj.x, y * u_proj.y) / d + u_center;
  vec2 s = u_plot.xy + a_plot * u_plot.zw;
  float m = smoothstep(0.0, 1.0, clamp(u_t.w * 1.7 - seed * 0.7, 0.0, 1.0));
  vec2 pos = mix(g, s, m);
  pos.y += sin(m * 3.14159) * (seed - 0.35) * 0.5;

  bool thread = a_look.z < 0.0;
  float flash = thread ? 0.0 : exp(-age * 2.2);
  if (!thread) pos += vec2(0.10, 0.22) * pow(max(0.0, 1.0 - age * 1.8), 2.0) * (0.4 + seed);

  float focused = step(u_focus.x, a_birth) * step(a_birth, u_focus.y) * u_focus.z;
  float size = a_look.y;
  if (flash > 0.35) size = max(size, 3.0);
  if (focused > 0.5 && !thread) size = max(size, 3.0);
  float near = mix(clamp(1.0 - (d - u_proj.z) * 0.42, 0.55, 1.4), 1.0, m);
  float step_t = floor(u_t.z * 7.0) / 7.0;
  float twinkle = size > 1.0 ? 0.82 + 0.3 * sin(step_t * (1.0 + seed * 2.6) + seed * 90.0) : 1.0;
  float light = near * twinkle * (1.0 + flash * 2.5) * mix(1.0, 0.4, u_focus.z * (1.0 - focused));
  // Notable people outshine the crowd around them, not just by size.
  light *= 1.0 + max(a_look.z, 0.0) * 5.0;
  if (thread) light = -a_look.z * (1.0 - m) * mix(1.0, 0.5, u_focus.z);
  float hot = clamp(max(step(0.1, a_look.z), max(focused, flash)), 0.0, 1.0);
  v_light = vec2(light * (1.0 - hot), light * hot * (1.0 + focused * 0.8));
  v_size = size;
  vec2 px = floor((pos * 0.5 + 0.5) * u_res) + 0.5;
  gl_Position = vec4(px / u_res * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = size;
}`;

/** The four-armed twinkle from the logo, drawn on whole pixels. */
const FRAG = `#version 300 es
precision highp float;
flat in vec2 v_light;
flat in float v_size;
out vec4 o;
void main() {
  float h = floor(v_size * 0.5);
  vec2 d = abs(floor(gl_PointCoord * v_size) - h);
  float a = 0.0;
  if (d.x + d.y == 0.0) a = 1.2 + 0.4 * h;
  else if (d.x == 0.0 || d.y == 0.0) a = pow(1.0 - (d.x + d.y) / (h + 1.0), 1.4) * (0.7 + 0.2 * h);
  else if (d.x == 1.0 && d.y == 1.0 && h >= 3.0) a = 0.35 * (h - 2.0);
  if (a <= 0.0) discard;
  o = vec4(v_light * a, 0.0, 1.0);
}`;

const QUAD = `#version 300 es
out vec2 v_uv;
void main() {
  v_uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  gl_Position = vec4(v_uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const BLUR = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_dir;
out vec4 o;
void main() {
  vec2 c = texture(u_tex, v_uv).rg * 0.17;
  for (int i = 1; i <= 7; i++) {
    float w = exp(-float(i * i) / 16.0) * 0.153;
    c += (texture(u_tex, v_uv + u_dir * float(i)).rg + texture(u_tex, v_uv - u_dir * float(i)).rg) * w;
  }
  o = vec4(c, 0.0, 1.0);
}`;

/** Light → log tone → ordered dither → sixteen colours sampled from the logo. */
const COMPOSE = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_stars;
uniform sampler2D u_glow;
uniform vec3 u_cool[8];
uniform vec3 u_warm[8];
uniform vec3 u_night[4];
uniform vec2 u_tone;   // white point, glow gain
out vec4 o;
float bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) {
    int x = (p.x >> i) & 1, y = (p.y >> i) & 1;
    v = v * 4 + ((x ^ y) * 2 + y);
  }
  // bits were gathered low-first, which is exactly the recursive Bayer order
  return (float(v) + 0.5) / 64.0;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float b = bayer(p);
  vec2 core = texelFetch(u_stars, p, 0).rg;
  vec2 glow = texture(u_glow, v_uv).rg * u_tone.y;
  vec2 l = core + glow;
  float sum = l.x + l.y;
  float level = log(1.0 + sum * 2.0) / log(1.0 + u_tone.x * 2.0);
  // Faint haze has to earn its first colour step, or the whole sky turns to noise.
  float q = floor(clamp(level, 0.0, 1.0) * 7.0 + b * 0.98);
  float n = (1.0 - v_uv.y) * 3.0;
  vec3 night = u_night[int(clamp(floor(n + b), 0.0, 3.0))];
  if (q < 1.0) { o = vec4(night, 1.0); return; }
  int i = int(min(q, 7.0));
  bool warm = l.y / max(sum, 1e-5) + (b - 0.5) * 0.6 > 0.5;
  o = vec4(warm ? u_warm[i] : u_cool[i], 1.0);
}`;

export const COOL = ['#000410', '#0a2140', '#143d6b', '#2a659c', '#5794c4', '#93c4e0', '#cde6ef', '#fffbea'];
export const WARM = ['#000410', '#360d06', '#722003', '#b63f00', '#df7c00', '#ffad38', '#ffd989', '#fff7dc'];
export const NIGHT = ['#00030d', '#000814', '#001024', '#011a35'];

const rgb = (hex: string[]) =>
  new Float32Array(
    hex.flatMap((h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255)),
  );

interface Target {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export class SkyRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<'stars' | 'blur' | 'compose', WebGLProgram>;
  private readonly uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private readonly vao: WebGLVertexArrayObject;
  private readonly empty: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private targets: { stars: Target; a: Target; b: Target } | null = null;
  private count = 0;
  private points = 0;
  private width = 0;
  private height = 0;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null;
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.programs = {
      stars: this.program(VERT, FRAG),
      blur: this.program(QUAD, BLUR),
      compose: this.program(QUAD, COMPOSE),
    };
    this.vao = gl.createVertexArray();
    this.empty = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    let offset = 0;
    for (const [loc, size] of [3, 2, 1, 3].entries()) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
      offset += size;
    }
    gl.bindVertexArray(null);
  }

  private program(vs: string, fs: string): WebGLProgram {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(s) ?? 'shader failed');
      }
    }
    gl.linkProgram(p);
    return p;
  }

  private at(p: WebGLProgram, name: string) {
    let known = this.uniforms.get(p);
    if (!known) this.uniforms.set(p, (known = new Map()));
    if (!known.has(name)) known.set(name, this.gl.getUniformLocation(p, name));
    return known.get(name)!;
  }

  load(layout: SkyLayout) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, layout.data, gl.STATIC_DRAW);
    this.count = layout.count;
    this.points = layout.points;
  }

  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.width = this.canvas.width = w;
    this.height = this.canvas.height = h;
    const { gl } = this;
    if (this.targets) {
      for (const t of Object.values(this.targets)) {
        gl.deleteFramebuffer(t.fbo);
        gl.deleteTexture(t.tex);
      }
    }
    const make = (tw: number, th: number): Target => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, tw, th);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex, w: tw, h: th };
    };
    const [hw, hh] = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
    this.targets = { stars: make(w, h), a: make(hw, hh), b: make(hw, hh) };
  }

  /** Same camera as the vertex shader. Returns clip-space x and y. */
  project(v: View, x: number, y: number, z: number): [number, number] {
    const c = this.camera(v);
    const [cy, sy, cp, sp] = c.cam;
    const rx = x * cy - z * sy;
    const rz = x * sy + z * cy;
    const d = c.dist + rz * cp + y * sp;
    return [(rx * c.fx) / d + v.center[0], ((y * cp - rz * sp) * FOV) / d + v.center[1]];
  }

  private camera(v: View) {
    const fx = FOV / (this.width / Math.max(1, this.height));
    const sp = Math.sin(v.pitch);
    const cp = Math.cos(v.pitch);
    // Far enough that the near edge of the disc still fits both ways.
    const dist = Math.max(fx / v.fit[0] + 0.25, (FOV * sp) / v.fit[1] + cp) / v.zoom;
    return { cam: [Math.cos(v.yaw), Math.sin(v.yaw), cp, sp] as const, fx, dist: Math.max(1.25, dist) };
  }

  draw(v: View) {
    const { gl, targets: t, programs: p } = this;
    if (!t || gl.isContextLost()) return;
    const c = this.camera(v);

    gl.bindFramebuffer(gl.FRAMEBUFFER, t.stars.fbo);
    gl.viewport(0, 0, t.stars.w, t.stars.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(p.stars);
    gl.uniform4f(this.at(p.stars, 'u_cam'), ...c.cam);
    gl.uniform4f(this.at(p.stars, 'u_proj'), c.fx, FOV, c.dist, 0);
    gl.uniform2f(this.at(p.stars, 'u_center'), ...v.center);
    gl.uniform4f(this.at(p.stars, 'u_plot'), ...v.plot);
    gl.uniform4f(this.at(p.stars, 'u_t'), v.now, v.pace, v.time, v.morph);
    gl.uniform3f(this.at(p.stars, 'u_focus'), v.focus.from, v.focus.to, v.focus.amount);
    gl.uniform2f(this.at(p.stars, 'u_res'), this.width, this.height);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, this.points);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.empty);

    gl.useProgram(p.blur);
    const reach = Math.max(1, this.height / 300);
    for (const [from, to, dx, dy] of [
      [t.stars, t.a, reach / t.a.w, 0],
      [t.a, t.b, 0, reach / t.a.h],
      [t.b, t.a, (reach * 2.6) / t.a.w, 0],
      [t.a, t.b, 0, (reach * 2.6) / t.a.h],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
      gl.viewport(0, 0, to.w, to.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, from.tex);
      gl.uniform2f(this.at(p.blur, 'u_dir'), dx, dy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(p.compose);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, t.b.tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.stars.tex);
    gl.uniform1i(this.at(p.compose, 'u_stars'), 0);
    gl.uniform1i(this.at(p.compose, 'u_glow'), 1);
    gl.uniform3fv(this.at(p.compose, 'u_cool'), rgb(COOL));
    gl.uniform3fv(this.at(p.compose, 'u_warm'), rgb(WARM));
    gl.uniform3fv(this.at(p.compose, 'u_night'), rgb(NIGHT));
    gl.uniform2f(this.at(p.compose, 'u_tone'), Math.min(150, Math.max(3, this.count / 600)), 0.42);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
