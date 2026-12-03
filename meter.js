export class Meter {
  constructor(renderer) {
    this.r = renderer;
    this.gl = renderer.getContext();
    this.ext = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.gpu = null;
    this.frames = [];
    this.cpu = [];
    this.capture = null;
    this.last = 0;
    this.load = 0;
    this.pending = null;
    this.counter = 0;
  }
  begin(now) {
    const gl = this.gl,
      e = this.ext;
    if (
      e &&
      this.pending &&
      gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE)
    ) {
      this.gpu = gl.getParameter(e.GPU_DISJOINT_EXT)
        ? null
        : gl.getQueryParameter(this.pending, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(this.pending);
      this.pending = null;
    }
    this.timing = false;
    if (e && !this.pending && this.counter++ % 25 === 0) {
      this.pending = gl.createQuery();
      gl.beginQuery(e.TIME_ELAPSED_EXT, this.pending);
      this.timing = true;
    }
    this.started = performance.now();
    this.dt = this.last ? now - this.last : 0;
    this.last = now;
  }
  end() {
    if (this.timing) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    const cpu = performance.now() - this.started;
    if (this.dt > 0) {
      this.frames.push(this.dt);
      this.cpu.push(cpu);
      if (this.frames.length > 180) {
        this.frames.shift();
        this.cpu.shift();
      }
      if (this.capture) {
        this.capture.frames.push(this.dt);
        this.capture.cpu.push(cpu);
        if (this.gpu !== null) this.capture.gpu.push(this.gpu);
      }
    }
  }
  read(frames = this.frames, cpu = this.cpu) {
    let sorted = [...frames].sort((a, b) => b - a),
      mean = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length),
      r = this.r.info;
    return {
      frames: frames.length,
      fps: 1000 / mean(frames),
      low1:
        1000 /
        mean(sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.01)))),
      ms: mean(frames),
      cpuMs: mean(cpu),
      gpuMs: this.gpu,
      drawCalls: r.render.calls,
      triangles: r.render.triangles,
      textures: r.memory.textures,
      heapMB: performance.memory
        ? performance.memory.usedJSHeapSize / 1048576
        : null,
      loadMs: this.load,
      assetBytes: performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/assets/chalet-"))
        .reduce((a, e) => a + e.encodedBodySize, 0),
    };
  }
  async sample(ms) {
    if (this.capture) throw Error("측정 진행 중");
    let s = (this.capture = { frames: [], cpu: [], gpu: [] });
    try {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return {
        ...this.read(s.frames, s.cpu),
        gpuMeanMs: s.gpu.length
          ? s.gpu.reduce((a, b) => a + b, 0) / s.gpu.length
          : null,
      };
    } finally {
      this.capture = null;
    }
  }
}
