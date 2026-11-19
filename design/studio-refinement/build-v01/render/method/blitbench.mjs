// Micro-benchmark on the measurement GPU: MSAA half-float resolve cost (full, scissored, sub-rect),
// and a full-screen pass into a multisampled versus a plain canvas. about:blank, no app code.
import { join } from 'node:path';
import { launch, connect, newPage, evaluate, waitFor } from './studio-cdp.mjs';

const BENCH = `(async () => {
  const W = 2160, H = 1350, N = 24;
  const out = {};
  function timer(gl) {
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    return async (label, fn) => {
      const queries = [];
      for (let i = 0; i < N; i++) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); fn(); gl.endQuery(ext.TIME_ELAPSED_EXT); queries.push(q); }
      gl.finish();
      const values = [];
      for (const q of queries) {
        for (let t = 0; t < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); t++) await new Promise((r) => setTimeout(r, 5));
        values.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      }
      values.sort((a, b) => a - b);
      out[label] = Math.round(values[values.length >> 1] * 100) / 100;
    };
  }
  {
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
    const gl = canvas.getContext('webgl2', { antialias: false });
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
    const time = timer(gl);
    const msaa = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msaa);
    const color = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA16F, W, H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, W, H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    out.msaaStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.clearColor(0.2, 0.3, 0.4, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const resolved = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, resolved);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, W, H);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const blit = (scissor, rect) => () => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
      if (scissor) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...scissor); } else gl.disable(gl.SCISSOR_TEST);
      const [x0, y0, x1, y1] = rect ?? [0, 0, W, H];
      gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.SCISSOR_TEST);
    };
    await time('blitFull', blit(null));
    await time('blitScissor480x620', blit([1300, 500, 480, 620]));
    await time('blitScissor1000x1000', blit([800, 200, 1000, 1000]));
    await time('blitSubrect480x620', blit(null, [1300, 500, 1780, 1120]));
    await time('blitFullAgain', blit(null));
  }
  for (const antialias of [true, false]) {
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; document.body.appendChild(canvas);
    const gl = canvas.getContext('webgl2', { antialias, alpha: true });
    const time = timer(gl);
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, '#version 300 es\\nin vec2 p; out vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }'));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, '#version 300 es\\nprecision highp float; in vec2 uv; out vec4 c; void main() { vec3 x = vec3(uv, 0.5) * 1.3; x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); c = vec4(pow(x, vec3(1.0 / 2.2)), 1.0); }'));
    gl.linkProgram(program); gl.useProgram(program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, W, H);
    await time(antialias ? 'quadCanvasMsaa' : 'quadCanvasPlain', () => gl.drawArrays(gl.TRIANGLES, 0, 3));
    out[(antialias ? 'samples' : 'samplesPlain')] = gl.getParameter(gl.SAMPLES);
    canvas.remove();
  }
  out.renderer = (() => { const gl = document.createElement('canvas').getContext('webgl2'); const i = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(i.UNMASKED_RENDERER_WEBGL); })();
  return out;
})()`;

const browser = await launch({ port: 9354, profile: join(process.env.TEMP, 'studio-blitbench') });
const cdp = await connect(browser.wsUrl);
try {
  const page = await newPage(cdp, { width: 1440, height: 900, dpr: 2 });
  await page.s('Page.navigate', { url: 'about:blank' });
  await page.s('Page.bringToFront');
  await evaluate(page, 'window.__bench = null; (' + BENCH + ').then((r) => { window.__bench = r; }, (e) => { window.__bench = { error: String(e) }; }); 0');
  await waitFor(page, '!!window.__bench', 180000);
  console.log(JSON.stringify(await evaluate(page, 'window.__bench'), null, 1));
  await page.close();
} finally { cdp.close(); browser.proc.kill(); }
