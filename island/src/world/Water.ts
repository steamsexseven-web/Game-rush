// Stylised-realistic tropical water: turquoise shallows from terrain depth, waves, fresnel, sun glints, shore foam.
import * as THREE from 'three';
import { RIVER, RIVER_W, WORLD_SIZE } from './IslandData';

const common = /* glsl */`
uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uFogCol; uniform float uFogDen; uniform float uNight; uniform float uRain;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
vec3 waveNormal(vec2 p, float t, float k){
  float e = 0.15; vec2 q = p*0.35;
  float a = vn(q + vec2(t*0.35, t*0.2)) + 0.5*vn(q*2.3 - vec2(t*0.5, -t*0.3)) + 0.25*vn(q*5.1 + t*0.8);
  float bx = vn(q + vec2(e,0) + vec2(t*0.35, t*0.2)) + 0.5*vn((q+vec2(e,0))*2.3 - vec2(t*0.5, -t*0.3)) + 0.25*vn((q+vec2(e,0))*5.1 + t*0.8);
  float bz = vn(q + vec2(0,e) + vec2(t*0.35, t*0.2)) + 0.5*vn((q+vec2(0,e))*2.3 - vec2(t*0.5, -t*0.3)) + 0.25*vn((q+vec2(0,e))*5.1 + t*0.8);
  return normalize(vec3((a-bx)*k, 1.0, (a-bz)*k));
}
vec3 shadeWater(vec3 wp, vec3 n, float depth, float foam){
  vec3 V = normalize(cameraPosition - wp);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0)*0.85 + 0.04;
  vec3 shallow = vec3(0.25,0.86,0.80), mid = vec3(0.02,0.55,0.66), deep = vec3(0.01,0.18,0.38);
  vec3 body = mix(shallow, mid, smoothstep(0.3, 4.5, depth)); body = mix(body, deep, smoothstep(5.0, 22.0, depth));
  // caustic shimmer in shallows
  float ca = vn(wp.xz*0.6 + uTime*0.6) * vn(wp.xz*0.9 - uTime*0.4); body += vec3(0.25,0.3,0.25) * ca * (1.0 - smoothstep(0.0, 3.0, depth)) * (1.0-uNight);
  vec3 refl = uSkyCol * (1.0 - uNight*0.85);
  vec3 col = mix(body * (0.35 + 0.65*max(uSunDir.y, 0.0)) * (1.0-uNight*0.8) + body*0.06, refl, fres);
  vec3 H = normalize(uSunDir + V); float spec = pow(max(dot(n, H), 0.0), 280.0) * 6.0 + pow(max(dot(n,H),0.0), 40.0)*0.15;
  col += uSunCol * spec * step(0.0, uSunDir.y) * (1.0 - uRain*0.8);
  col = mix(col, vec3(0.95,0.98,1.0)*(1.0-uNight*0.7), foam);
  float dist = length(cameraPosition - wp); float f = 1.0 - exp(-pow(dist*uFogDen, 2.0)); col = mix(col, uFogCol, f);
  return col;
}`;

export function makeSeaMaterial(heightTex: THREE.Texture) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) }, uSkyCol: { value: new THREE.Color('#9fd3ff') },
      uFogCol: { value: new THREE.Color('#bfe0f0') }, uFogDen: { value: 0.0012 }, uNight: { value: 0 }, uRain: { value: 0 }, uHeight: { value: heightTex }, uWorld: { value: WORLD_SIZE } },
    vertexShader: /* glsl */`uniform float uTime; varying vec3 vW; void main(){ vec3 p = position; vec4 w = modelMatrix*vec4(p,1.0);
      w.y += sin(w.x*0.05 + uTime*0.9)*0.12 + sin(w.z*0.07 - uTime*1.1)*0.1; vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: common + /* glsl */`uniform sampler2D uHeight; uniform float uWorld; varying vec3 vW;
      void main(){ vec2 uv = vW.xz/uWorld + 0.5; float th = texture2D(uHeight, uv).r; if (uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) th = -40.0;
        float depth = max(0.0, vW.y - th);
        vec3 n = waveNormal(vW.xz, uTime, 0.9 + uRain);
        float shore = 1.0 - smoothstep(0.0, 0.9, depth); float fn = vn(vW.xz*0.8 + vec2(uTime*0.5, 0.0));
        float foam = shore * smoothstep(0.35, 0.75, fn + 0.35*sin(depth*6.0 - uTime*2.5)) * 0.85;
        vec3 col = shadeWater(vW, n, depth, foam);
        float alpha = mix(0.55, 0.97, smoothstep(0.0, 2.5, depth));
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

export function makeRiver(mat: THREE.ShaderMaterial) {
  const pts: THREE.Vector3[] = []; const widths: number[] = [];
  // densify polyline
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az, ah] = RIVER[i], [bx, bz, bh] = RIVER[i + 1]; const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
    for (let s = 0; s < steps; s++) { const t = s / steps; pts.push(new THREE.Vector3(ax + (bx - ax) * t, ah + (bh - ah) * t, az + (bz - az) * t)); widths.push(RIVER_W(i) + (RIVER_W(i + 1) - RIVER_W(i)) * t); }
  }
  const pos: number[] = [], uv: number[] = [], slope: number[] = [], idx: number[] = []; let along = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
    const dx = q.x - o.x, dz = q.z - o.z, L = Math.hypot(dx, dz) || 1; const nx = -dz / L, nz = dx / L; const w = widths[i] + 1.5;
    const sl = Math.abs(q.y - o.y) / Math.max(0.5, Math.hypot(q.x - o.x, q.z - o.z));
    if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
    pos.push(p.x + nx * w, p.y, p.z + nz * w, p.x - nx * w, p.y, p.z - nz * w); uv.push(0, along, 1, along); slope.push(sl, sl);
    if (i < pts.length - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSlope', new THREE.Float32BufferAttribute(slope, 1)); g.setIndex(idx); g.computeVertexNormals();
  const rm = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: mat.uniforms,
    vertexShader: `attribute float aSlope; varying vec3 vW; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = aSlope; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: common + `varying vec3 vW; varying vec2 vUv; varying float vS; void main(){
      float fall = smoothstep(0.6, 1.5, vS); float flow = uTime*(2.0 + fall*8.0);
      vec3 n = waveNormal(vec2(vUv.x*12.0, vUv.y - flow), uTime, 1.2 + fall*3.0);
      float edge = smoothstep(0.42, 0.5, abs(vUv.x - 0.5));
      float streaks = vn(vec2(vUv.x*30.0, vUv.y*0.5 - flow*0.6));
      float foam = max(fall * (0.55 + 0.45*streaks), edge*0.5*vn(vec2(vUv.x*10.0, vUv.y - flow)));
      vec3 col = shadeWater(vW, n, 1.2 + (1.0-edge)*2.0, foam);
      gl_FragColor = vec4(col, mix(0.8, 0.95, fall));
        #include <colorspace_fragment>
    }` });
  const m = new THREE.Mesh(g, rm); m.position.y = 0.05; m.renderOrder = 2; return m;
}
