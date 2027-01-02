// SPDX-License-Identifier: LicenseRef-Nanduti-1.0
//
// Draws a shader on a canvas: Common, buffers A to D, images, the mouse and the keyboard, which is
// all that the node editor makes. It takes the app's own description of a shader (Program, in
// app/src/api.ts). The app's preview, app/src/preview.ts, covers the rest of Shadertoy's inputs.

const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
const HEADER = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 iResolution; uniform float iTime, iTimeDelta, iFrameRate; uniform int iFrame; uniform vec4 iMouse, iDate;
uniform vec3 iChannelResolution[4]; uniform sampler2D iChannel0, iChannel1, iChannel2, iChannel3; out vec4 shadertoy_out;
`;
const UNIFORMS = ["iResolution", "iTime", "iTimeDelta", "iFrameRate", "iFrame", "iMouse", "iDate", "iChannelResolution", "iChannel0", "iChannel1", "iChannel2", "iChannel3"];

/** Shadertoy's Export file, as far as this site's own shaders go: Buffer A in iChannel0. */
export const fromExport = ({ renderpass }) => {
  const code = (type) => renderpass.find((p) => p.type === type)?.code;
  const inputs = [{ channel: 0, kind: "buffer", buffer: "A", filter: "linear", wrap: "clamp" }];
  const buffer = code("buffer");
  return {
    common: code("common"),
    passes: [...(buffer ? [{ kind: "buffer", buffer: "A", code: buffer, inputs }] : []), { kind: "image", code: code("image"), inputs: buffer ? inputs : [] }],
  };
};

export class Player {
  /** `media` turns the name of an image a shader reads into its address. */
  constructor(canvas, media = (name) => name) {
    this.canvas = canvas;
    this.media = media;
    const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("sin WebGL2");
    this.gl = gl;
    // Buffers keep more than colours; without float ones, the most this device can hold.
    this.format = !gl.getExtension("EXT_color_buffer_float")
      ? [gl.RGBA8, gl.UNSIGNED_BYTE]
      : gl.getExtension("OES_texture_float_linear")
        ? [gl.RGBA32F, gl.FLOAT]
        : [gl.RGBA16F, gl.HALF_FLOAT];
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.black = this.texture(1, 1, new Uint8Array([0, 0, 0, 255]));
    this.keyboard = gl.createTexture();
    this.keys = new Uint8Array(256 * 3);
    this.samplers = new Map();
    /** Shaders already compiled, so that going back to one is instant. */
    this.ready = new WeakMap();
    this.images = new Map();
    this.mouse = [0, 0, 0, 0];
    this.passes = [];
    this.draw = this.draw.bind(this);
  }

  texture(width, height, data) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return texture;
  }

  /** How a texture is read belongs to who reads it, not to the texture. */
  sampler(filter, wrap, mipmaps) {
    const gl = this.gl;
    const key = `${filter} ${wrap} ${mipmaps}`;
    if (!this.samplers.has(key)) {
      const sampler = gl.createSampler();
      const near = filter === "nearest" ? gl.NEAREST : gl.LINEAR;
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, near);
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, filter === "mipmap" && mipmaps ? gl.LINEAR_MIPMAP_LINEAR : near);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.samplerParameteri(sampler, side, wrap === "repeat" ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      this.samplers.set(key, sampler);
    }
    return this.samplers.get(key);
  }

  compile(common, { code, kind, buffer, inputs }) {
    const gl = this.gl;
    const program = gl.createProgram();
    const source = `${HEADER}${common ?? ""}\n${code}
void main() { vec4 c = vec4(0.0, 0.0, 0.0, 1.0); mainImage(c, gl_FragCoord.xy); shadertoy_out = c; }`;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, source]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, "p");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return { program, buffer: kind === "buffer" ? buffer : null, inputs, at: Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) };
  }

  image(name) {
    const gl = this.gl;
    if (!this.images.has(name)) {
      const image = { texture: this.black, width: 1, height: 1, mipmaps: false };
      this.images.set(name, image);
      const file = new Image();
      image.loading = new Promise((done) => {
        file.onerror = done;
        file.onload = () => {
          image.texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, image.texture);
          // The first row of a file is its top, and a shader's is the bottom.
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, file);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.generateMipmap(gl.TEXTURE_2D);
          Object.assign(image, { width: file.naturalWidth, height: file.naturalHeight, mipmaps: true });
          done();
        };
      });
      file.src = this.media(name);
    }
    return this.images.get(name);
  }

  /** Takes a shader and starts it over. Resolves when the images it reads are there. */
  load(shader) {
    if (!this.ready.has(shader)) this.ready.set(shader, shader.passes.map((pass) => this.compile(shader.common, pass)));
    this.passes = this.ready.get(shader);
    this.dropTargets();
    this.restart();
    return Promise.all(this.passes.flatMap((p) => p.inputs.filter((i) => i.kind === "texture").map((i) => this.image(i.media[0]).loading)));
  }

  restart() {
    this.time = this.frame = this.last = 0;
    this.mouse = [0, 0, 0, 0];
    this.keys.fill(0);
  }

  dropTargets() {
    this.targets?.forEach((pair) =>
      pair.forEach((t) => {
        this.gl.deleteTexture(t.texture);
        this.gl.deleteFramebuffer(t.framebuffer);
      }),
    );
    this.targets = null;
  }

  makeTargets(width, height) {
    const gl = this.gl;
    const [internal, type] = this.format;
    const make = () => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, gl.RGBA, type, null);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      return { texture, framebuffer };
    };
    // Each buffer has two, and swaps them: it draws on one while the other keeps the frame before.
    this.targets = new Map(this.passes.filter((p) => p.buffer).map((p) => [p.buffer, [make(), make()]]));
  }

  source(input) {
    const { width, height } = this.canvas;
    if (input.kind === "buffer" && this.targets.has(input.buffer)) return { texture: this.targets.get(input.buffer)[0].texture, width, height };
    if (input.kind === "texture") return this.image(input.media[0]);
    if (input.kind === "keyboard") return { texture: this.keyboard, width: 256, height: 3 };
    return { texture: this.black, width: 1, height: 1 };
  }

  pass({ program, at, inputs, buffer }, dt) {
    const gl = this.gl;
    const { width, height } = this.canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer ? this.targets.get(buffer)[1].framebuffer : null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    const sizes = new Float32Array(12);
    for (const input of inputs) {
      const { texture, width: w, height: h, mipmaps } = this.source(input);
      gl.activeTexture(gl.TEXTURE0 + input.channel);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.bindSampler(input.channel, this.sampler(input.filter, input.wrap, !!mipmaps));
      gl.uniform1i(at[`iChannel${input.channel}`], input.channel);
      sizes.set([w, h, 1], input.channel * 3);
    }
    const now = new Date();
    gl.uniform3fv(at.iChannelResolution, sizes);
    gl.uniform3f(at.iResolution, width, height, 1);
    gl.uniform1f(at.iTime, this.time);
    gl.uniform1f(at.iTimeDelta, dt);
    gl.uniform1f(at.iFrameRate, 1 / dt);
    gl.uniform1i(at.iFrame, this.frame);
    gl.uniform4fv(at.iMouse, this.mouse);
    gl.uniform4f(at.iDate, now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (buffer) this.targets.get(buffer).reverse();
  }

  /** Draws one frame. Without a size, at the one the canvas has on the page. */
  render(dt, size) {
    const gl = this.gl;
    const [width, height] = (size ?? [this.canvas.clientWidth, this.canvas.clientHeight]).map((v) => Math.max(1, Math.round(v)));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      Object.assign(this.canvas, { width, height });
      this.dropTargets();
      this.frame = 0;
    }
    if (!this.targets) this.makeTargets(width, height);
    gl.bindTexture(gl.TEXTURE_2D, this.keyboard);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 3, 0, gl.RED, gl.UNSIGNED_BYTE, this.keys);
    for (const pass of this.passes) this.pass(pass, dt);
    // A key counts as just pressed for one frame, and so does a click.
    this.keys.fill(0, 256, 512);
    this.mouse[3] = -Math.abs(this.mouse[3]);
    this.time += dt;
    this.frame += 1;
  }

  /** The mouse at a place of the picture, from 0 to 1 and from the top; `down` when the button was just pressed. */
  point(x, y, down) {
    const at = [x * this.canvas.width, (1 - y) * this.canvas.height];
    this.mouse = down ? [...at, ...at] : [...at, this.mouse[2], this.mouse[3]];
  }

  release() {
    this.mouse[2] = -Math.abs(this.mouse[2]);
  }

  key(code, down) {
    if (down && !this.keys[code]) {
      this.keys[256 + code] = 255;
      this.keys[512 + code] ^= 255;
    }
    this.keys[code] = down ? 255 : 0;
  }

  // 30 frames a second, the plugin's default too.
  draw(now) {
    this.raf = requestAnimationFrame(this.draw);
    const elapsed = this.last ? (now - this.last) / 1000 : 1 / 30;
    if (elapsed < 1 / 32) return;
    this.last = now;
    this.render(Math.min(elapsed, 0.1), this.size);
    this.onframe?.();
  }

  play() {
    if (!this.raf && this.passes.length) this.raf = requestAnimationFrame(this.draw);
  }

  pause() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.last = 0;
  }
}
