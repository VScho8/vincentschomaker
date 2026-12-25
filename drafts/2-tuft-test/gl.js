// The few WebGL2 pieces this page needs: programs, float targets, instance buffers.

export function openGL(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  return gl;
}

const shader = (gl, type, source) => {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${gl.getShaderInfoLog(s)}\n${source.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n')}`);
  return s;
};

// A linked program with its uniforms behind plain setters: prog.use().f('u_dt', dt).v2('u_view', w, h)
export class Program {
  constructor(gl, vert, frag) {
    this.gl = gl;
    this.id = gl.createProgram();
    gl.attachShader(this.id, shader(gl, gl.VERTEX_SHADER, vert));
    gl.attachShader(this.id, shader(gl, gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(this.id);
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.id));
    this.at = {};
    const n = gl.getProgramParameter(this.id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(this.id, i);
      this.at[name.replace('[0]', '')] = gl.getUniformLocation(this.id, name);
    }
  }
  use() { this.gl.useProgram(this.id); return this; }
  i(name, x) { this.gl.uniform1i(this.at[name], x); return this; }
  f(name, x) { this.gl.uniform1f(this.at[name], x); return this; }
  fs(name, list) { this.gl.uniform1fv(this.at[name], list); return this; }
  v2(name, x, y) { this.gl.uniform2f(this.at[name], x, y); return this; }
  v4(name, x, y, z, w) { this.gl.uniform4f(this.at[name], x, y, z, w); return this; }
  v4s(name, list) { this.gl.uniform4fv(this.at[name], list); return this; }
  tex(name, texture, unit) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.at[name], unit);
    return this;
  }
}

export const FULLSCREEN = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

export function floatTarget(gl, w, h) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { texture, frame, free() { gl.deleteTexture(texture); gl.deleteFramebuffer(frame); } };
}

// Two targets that swap roles, one read while the other is written.
export class Swap {
  constructor(gl, w, h) { this.a = floatTarget(gl, w, h); this.b = floatTarget(gl, w, h); }
  get read() { return this.a.texture; }
  get write() { return this.b.frame; }
  flip() { [this.a, this.b] = [this.b, this.a]; }
  free() { this.a.free(); this.b.free(); }
}

// A picture or a 2D canvas as a texture with mipmaps.
export function imageTexture(gl, source, single = false) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  if (single) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, single.w, single.h, 0, gl.RED, gl.UNSIGNED_BYTE, source);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  return texture;
}

// One yarn tuft is 12 bytes: root x, root y, four random bytes.
export const STRIDE = 12;
export class Tufts {
  constructor(gl, count) {
    this.gl = gl;
    this.count = 0;
    this.data = new ArrayBuffer(count * STRIDE);
    this.f = new Float32Array(this.data);
    this.b = new Uint8Array(this.data);
  }
  add(x, y, r1, r2, r3, r4) {
    const i = this.count++, j = i * STRIDE + 8;
    this.f[i * 3] = x; this.f[i * 3 + 1] = y;
    this.b[j] = r1 * 255; this.b[j + 1] = r2 * 255; this.b[j + 2] = r3 * 255; this.b[j + 3] = r4 * 255;
  }
  upload() {
    const { gl } = this;
    this.buffer = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(this.data, 0, this.count * STRIDE), gl.STATIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    this.point(0);
    gl.bindVertexArray(null);
    this.data = this.f = this.b = null;
    return this;
  }
  point(first) {
    const { gl } = this;
    this.first = first;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, STRIDE, first * STRIDE);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, STRIDE, first * STRIDE + 8);
  }
  draw(vertices, first = 0, count = this.count) {
    if (count <= 0) return;
    const { gl } = this;
    gl.bindVertexArray(this.vao);
    if (first !== this.first) this.point(first);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, count);
  }
  free() { this.gl.deleteBuffer(this.buffer); this.gl.deleteVertexArray(this.vao); }
}
