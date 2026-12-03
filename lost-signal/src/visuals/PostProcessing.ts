import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * Camera lens pass (runs after tone mapping, in display space):
 * - contrast-adaptive sharpening (kills the soft "soap" look),
 * - slight barrel distortion + chromatic fringe toward the edges (cheap camcorder lens),
 * - fine animated film grain, lens vignette, danger pulse, fade to black.
 */
const LensShader = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 }, danger: { value: 0 }, fade: { value: 0 },
    sharp: { value: 0.55 }, warp: { value: 0 }, grain: { value: 0.028 }, distort: { value: 0.02 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float time, danger, fade, sharp, grain, distort, warp; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + fract(time)*91.7) * 43758.5453); }
    vec2 barrel(vec2 uv, float k){ vec2 c = uv - 0.5; float r2 = dot(c,c); return 0.5 + c * (1.0 + k * r2) / (1.0 + k * 0.25); }
    void main(){
      vec2 uv = barrel(vUv, distort + warp * 0.6);
      // level transition: the signal tears (line wobble, rolling bands)
      uv.x += warp * (sin(uv.y * 38.0 + time * 23.0) * 0.006 + step(0.985, fract(uv.y * 3.0 - time * 1.7)) * 0.03);
      vec2 c = uv - 0.5; float r2 = dot(c,c);
      vec2 px = 1.0 / res;
      // chromatic fringe grows toward the corners
      float ab = (0.0010 + danger * 0.006 + warp * 0.03) * r2 * 4.0;
      vec3 col = vec3(texture2D(tDiffuse, uv + c * ab).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - c * ab).b);
      // contrast-adaptive sharpen (AMD CAS-style, 5 taps)
      vec3 n = texture2D(tDiffuse, uv + vec2(0., px.y)).rgb, s = texture2D(tDiffuse, uv - vec2(0., px.y)).rgb;
      vec3 e = texture2D(tDiffuse, uv + vec2(px.x, 0.)).rgb, w = texture2D(tDiffuse, uv - vec2(px.x, 0.)).rgb;
      vec3 mn = min(col, min(min(n, s), min(e, w))), mx = max(col, max(max(n, s), max(e, w)));
      vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
      vec3 wgt = -amp * mix(0.125, 0.2, sharp);
      col = clamp((col + (n + s + e + w) * wgt) / (1.0 + 4.0 * wgt), 0.0, 1.0);
      // lens vignette
      col *= mix(1.0, 0.6, smoothstep(0.2, 0.5, r2 * (1.0 + danger * 0.8)));
      // grain, stronger in the shadows like a real sensor
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col *= 1.0 + (h(vUv * res) - 0.5) * grain * 2.0 * (1.4 - l);
      col *= 1.0 - danger * 0.15 * (0.5 + 0.5 * sin(time * 9.0));
      float st = h(floor(vUv * res / 3.0));
      col = mix(col, vec3(st) * 0.7, warp * warp * 0.45);
      gl_FragColor = vec4(col * (1.0 - fade), 1.0);
    }`,
};
export class PostProcessing {
  composer: EffectComposer; lens: ShaderPass; private bloom: UnrealBloomPass | null = null;
  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: 'low' | 'medium' | 'high') {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // MSAA render target: keeps edges clean even though the composer bypasses the canvas antialias
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'low' ? 2 : 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality !== 'low') { // glow only on the brightest things: troffers, exit sign, open door
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), quality === 'high' ? 0.3 : 0.22, 0.35, 1.6);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
    this.lens = new ShaderPass(LensShader); this.composer.addPass(this.lens);
  }
  setSize(w: number, h: number) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.lens.uniforms.res.value.set(s.x, s.y); }
  render(time: number, danger: number, fade: number, warp = 0) {
    const u = this.lens.uniforms; u.time.value = time; u.danger.value = danger; u.fade.value = fade; u.warp.value = warp;
    this.composer.render();
  }
  dispose() { this.composer.dispose(); }
}
