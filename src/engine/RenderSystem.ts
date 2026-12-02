import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { QUALITY_PROFILES, type QualityLevel, type QualityProfile } from './Quality';
import { mats } from './Materials';

/** Renderer, lights, colour management, environment reflections, quality profiles and post-processing. */
export class RenderSystem {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  profile: QualityProfile = QUALITY_PROFILES.high;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private camera: THREE.Camera | null = null;
  resolutionScale = 1;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) throw new Error('WebGL is not supported on this device');
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl as WebGLRenderingContext, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.scene.fog = new THREE.Fog(0xcfe3ff, 60, 230);
    this.hemi = new THREE.HemisphereLight(0xd6ecff, 0xc9a58f, 1.25);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    this.sun.position.set(-14, 26, 10);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -22; sc.right = 22; sc.top = 30; sc.bottom = -26; sc.near = 1; sc.far = 90;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
  }

  setCamera(cam: THREE.Camera) { this.camera = cam; this.rebuildComposer(); }

  applyQuality(level: QualityLevel) {
    const p = (this.profile = QUALITY_PROFILES[level]);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.pixelRatioCap) * this.resolutionScale);
    this.renderer.shadowMap.enabled = p.shadows;
    this.renderer.shadowMap.type = p.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.sun.castShadow = p.shadows;
    if (this.sun.shadow.mapSize.x !== p.shadowMapSize) { this.sun.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    (this.scene.fog as THREE.Fog).far = p.fogFar;
    (this.scene.fog as THREE.Fog).near = p.fogFar * 0.3;
    this.scene.environmentIntensity = p.index >= 2 ? 0.6 : 0.45;
    mats().setQuality(p.index);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.rebuildComposer();
  }

  private rebuildComposer() {
    this.composer?.dispose(); this.composer = null; this.bloom = null;
    if (!this.camera || !this.profile.bloom) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.5, 0.88); // subtle: only highlights glow
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(size.x, size.y);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
  }
  setResolutionScale(s: number) {
    this.resolutionScale = s;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.profile.pixelRatioCap) * s);
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer?.setPixelRatio(this.renderer.getPixelRatio()); this.composer?.setSize(size.x, size.y);
  }
  /** Keeps the shadow frustum centred on the player so shadows stay sharp along an endless road. */
  followShadow(z: number) {
    this.sun.position.set(-14, 26, z + 10);
    this.sun.target.position.set(0, 0, z - 6);
  }
  render(cam: THREE.Camera) {
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, cam);
  }
}
