import type * as THREE from 'three';

/**
 * Measures FPS / frame time / draw calls / triangles / GPU resources / particles / JS heap.
 * Drives dynamic resolution so weaker phones stay smooth without changing the art style.
 */
export class PerfMonitor {
  fps = 60; frameMs = 16.7; private acc = 0; private frames = 0; private lowFor = 0; private highFor = 0;
  scale = 1; onScale: ((s: number) => void) | null = null; target = 60;
  stats: Record<string, string | number> = {};
  tick(dt: number, renderer: THREE.WebGLRenderer, extra: Record<string, number>) {
    this.acc += dt; this.frames++;
    this.frameMs = this.frameMs * 0.9 + dt * 1000 * 0.1;
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc; this.acc = 0; this.frames = 0;
      const info = renderer.info;
      const mem = (performance as any).memory;
      this.stats = { fps: this.fps.toFixed(0), ms: this.frameMs.toFixed(1), calls: info.render.calls, tris: info.render.triangles, geos: info.memory.geometries, tex: info.memory.textures, scale: this.scale.toFixed(2), heapMB: mem ? (mem.usedJSHeapSize / 1048576).toFixed(0) : 'n/a', ...extra };
      if (this.fps < this.target * 0.82) { this.lowFor += 0.5; this.highFor = 0; } else if (this.fps > this.target * 0.97) { this.highFor += 0.5; this.lowFor = 0; } else { this.lowFor = 0; this.highFor = 0; }
      if (this.lowFor >= 2 && this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.1); this.lowFor = 0; this.onScale?.(this.scale); }
      if (this.highFor >= 6 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.1); this.highFor = 0; this.onScale?.(this.scale); }
    }
  }
}
