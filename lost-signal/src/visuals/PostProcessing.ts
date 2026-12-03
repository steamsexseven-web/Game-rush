import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** Restrained "found footage" grade: film grain, vignette, slight lens fringe, sickly warm toe. Danger adds pulse. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, danger: { value: 0 }, fade: { value: 0 }, grain: { value: 0.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, danger, fade, grain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time*7.0) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c,c);
      float ab = 0.0015 + danger*0.004;
      vec3 col = vec3(texture2D(tDiffuse, vUv + c*ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c*ab).b);
      col *= mix(1.0, 0.25, smoothstep(0.12, 0.75, r2*(1.0+danger*0.8)));
      col = mix(col, col*vec3(1.04,1.0,0.86), 0.5);
      col += (h(vUv*vec2(1280.,720.)) - 0.5) * grain;
      col *= 1.0 - danger*0.15*(0.5+0.5*sin(time*9.0));
      gl_FragColor = vec4(col*(1.0-fade), 1.0);
    }`,
};
export class PostProcessing {
  composer: EffectComposer; grade: ShaderPass;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader); this.composer.addPass(this.grade);
  }
  setSize(w: number, h: number) { this.composer.setSize(w, h); }
  render(time: number, danger: number, fade: number) {
    this.grade.uniforms.time.value = time; this.grade.uniforms.danger.value = danger; this.grade.uniforms.fade.value = fade;
    this.composer.render();
  }
}
