import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITY = {
  low: { pr: 0.85, shadows: false, shadowSize: 512, bloom: false, lamps: 2 },
  medium: { pr: 1.25, shadows: true, shadowSize: 1024, bloom: true, lamps: 3 },
  high: { pr: 2, shadows: true, shadowSize: 2048, bloom: true, lamps: 4 },
};

/** Film look: grain, vignette, chromatic aberration, cold grade, fear distortion + damage flash. */
const HorrorShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, fear: { value: 0 }, grain: { value: 0.08 }, flash: { value: 0 }, brightness: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
uniform sampler2D tDiffuse; uniform float time; uniform float fear; uniform float grain; uniform float flash; uniform float brightness;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  // fear: wobble + stronger chromatic aberration
  uv += c * fear * 0.012 * sin(time*7.0 + uv.y*30.0);
  float ca = 0.0015 + fear * 0.006;
  vec3 col;
  col.r = texture2D(tDiffuse, uv + c*ca).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - c*ca).b;
  col *= brightness;
  // cold grade: teal shadows, slightly desaturated
  float l = dot(col, vec3(0.299,0.587,0.114));
  col = mix(vec3(l), col, 0.78);
  col += vec3(-0.004, 0.006, 0.012) * (1.0 - smoothstep(0.0, 0.25, l));
  col *= vec3(0.96, 1.0, 1.02);
  // vignette (tighter with fear)
  float v = smoothstep(0.85, 0.25 - fear*0.12, length(c*vec2(1.1,1.0)));
  col *= mix(0.25, 1.0, v);
  // grain (temporal) + scanline flicker
  float g = hash(uv*vec2(1920.0,1080.0) + fract(time)*100.0) - 0.5;
  col += g * (grain + fear*0.05);
  col *= 0.985 + 0.015*sin(time*60.0);
  col = mix(col, vec3(0.6,0.0,0.0), flash);
  gl_FragColor = vec4(col, 1.0);
}`,
};

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private composer!: EffectComposer;
  private horror!: ShaderPass;
  quality: Quality = 'high';
  fear = 0; flash = 0; brightness = 1;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(0x020304);
    this.scene.fog = new THREE.FogExp2(0x030506, 0.085);
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 80);
    this.build();
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  private build() {
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (QUALITY[this.quality].bloom) this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.6, 0.72));
    this.composer.addPass(new OutputPass());
    this.horror = new ShaderPass(HorrorShader);
    this.composer.addPass(this.horror);
  }
  setQuality(q: Quality) {
    this.quality = q;
    this.renderer.shadowMap.enabled = QUALITY[q].shadows;
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.build(); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[this.quality].pr));
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 82 : 72; this.camera.updateProjectionMatrix();
  }
  render(t: number) {
    const u = this.horror.uniforms;
    u.time.value = t; u.fear.value = this.fear; u.flash.value = this.flash; u.brightness.value = this.brightness;
    u.grain.value = this.quality === 'low' ? 0.05 : 0.08;
    this.composer.render();
  }
}
