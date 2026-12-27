// Smoke, sand, spray, sparks, tyre marks and motion blur.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { rnd, rr, clamp, fbm } from './util.js';

// ---- soft lit puffs and flying grains, all in one draw call
const KIND = { // life, start size, growth, drag, lift, alpha, colour, spread; h: 0 soft puff, 1 solid chip, 2 torn sheet that flies along its own path, 3 bright streak
  smoke: { life: [1.0, 2.4], s: [.30, .55], grow: 2.1, drag: 1.7, g: .5, a: .34, c: [.86, .86, .88], j: .8 },
  sand: { life: [.8, 1.9], s: [.35, .7], grow: 1.7, drag: 2.1, g: -.8, a: .34, c: [.86, .755, .60], j: .8 },
  roost: { life: [.28, .7], s: [.12, .30], grow: 1.3, drag: 1.1, g: -9.2, a: .46, c: [.84, .73, .57], j: .8, h: 2, len: 1.5 },
  dust: { life: [.8, 1.7], s: [.5, .9], grow: 2.4, drag: 1.8, g: -.1, a: .32, c: [.80, .76, .70], j: 1.4 },
  dirt: { life: [.6, 1.3], s: [.28, .5], grow: 1.7, drag: 1.9, g: -.8, a: .30, c: [.40, .34, .24], j: .8 },
  sheet: { life: [.30, .72], s: [.12, .30], grow: .85, drag: .8, g: -9.6, a: .42, c: [.93, .97, 1.0], j: .55, h: 2, wet: 1, len: 1.7 },
  mist: { life: [.5, 1.1], s: [.25, .5], grow: 1.6, drag: 2.0, g: -1.8, a: .09, c: [.94, .98, 1.02], j: .9, wet: 1 },
  foam: { life: [.4, .8], s: [.10, .24], grow: .7, drag: 1.4, g: -8, a: .55, c: [.95, .98, 1.0], j: 1.1, h: 2, wet: 1, len: .8 },
  grain: { life: [.4, 1.0], s: [.005, .012], grow: 0, drag: .5, g: -9.8, a: .9, c: [.74, .62, .45], j: 1.6, h: 3 },
  drop: { life: [.35, .95], s: [.003, .0085], grow: 0, drag: .35, g: -9.8, a: .85, c: [1.0, 1.02, 1.05], j: 1.9, h: 3, wet: 1 },
  clod: { life: [.5, 1.1], s: [.008, .022], grow: 0, drag: .4, g: -9.8, a: 1, c: [.20, .24, .09], j: 1.6, h: 1 },
  spark: { life: [.15, .55], s: [.006, .012], grow: 0, drag: .6, g: -9.8, a: 1, c: [11, 5.4, 1.6], j: 3.8, h: 3 },
  glass: { life: [.6, 1.3], s: [.012, .03], grow: 0, drag: .3, g: -9.8, a: 1, c: [.75, .9, .95], j: 2.6, h: 1 }
};
export class Fx {
  constructor(scene, LOW) {
    const N = this.N = LOW ? 700 : 3800; this.p = Array.from({ length: N }, () => ({ l: 0 })); this.at = 0; this.gust = 1; this.LOW = LOW;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {}; for (const [k, n] of [['pa', 4], ['pc', 4], ['pd', 4], ['pv', 4]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.a[k] = a; }
    const tex = (px, D) => { const t = new THREE.DataTexture(D, px, px); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
    // four different puffs: billows inside billows, stored as thickness
    const px = LOW ? 256 : 512, S = px / 2, D = new Uint8Array(px * px * 4); for (let q = 0; q < 4; q++) { const bl = Array.from({ length: 40 }, (_, i) => { const a = rnd() * 6.3, r = Math.sqrt(rnd()) * (i < 14 ? .42 : .66); return [Math.cos(a) * r, Math.sin(a) * r, i < 14 ? rr(.28, .46) : rr(.10, .24)]; }); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * 2 - 1, v = y / S * 2 - 1, r = Math.hypot(u, v), n = fbm(x / S * .5 + q * .13, y / S * .5 + q * .29, 9, 5), n2 = fbm(x / S * .5 + q * .31 + .2, y / S * .5 + q * .17, 26, 3), uu = u + (n - .5) * .34, vv = v + (n2 - .5) * .34; let h = 0; for (const [a, b, c] of bl) { const d = 1 - ((uu - a) ** 2 + (vv - b) ** 2) / (c * c); if (d > 0) h += d * d * .20; } h = Math.min(1, h * (.35 + n * 1.0 + n2 * .35)) * clamp((1 - r) * 2.6); const i = ((q >> 1) * S + y) * px + (q & 1) * S + x; D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = 255 * n; D[i * 4 + 3] = 255 * h; } }
    // four torn sheets of water: fingers and holes drawn out along the way it flies, beads breaking off at the front and the edges
    const W = new Uint8Array(px * px * 4); for (let q = 0; q < 4; q++) { const o = q * .23, bd = Array.from({ length: 260 }, () => { const e = rnd(); return [rr(-.92, .95), (rnd() - .5) * 1.7, (.006 + .013 * e * e * e) * (S < 200 ? 1.7 : 1)]; });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * 2 - 1, v = y / S * 2 - 1, w = fbm(x / S * .22 + o, y / S * .5 + o * 1.7, 5, 3) - .5, vv = v + w * .5, f = fbm(x / S * .16 + o, vv * .25 + .5 + o, 30, 4), k = fbm(x / S * .45 + o * 2, y / S * .5 + o, 16, 4), rd = 1 - Math.abs(f * 2 - 1); const env = clamp(1.05 - Math.abs(vv) * (1.15 + .55 * u)) * clamp((u + 1) * 2.4) * clamp((.96 - u) * 1.5); let h = env * (.02 + rd * .60 + (k - .46) * 1.7); h = clamp(h * 1.2); for (const [a, b, c] of bd) { const dx = (u - a) / 1.3, dy = v - b, d = 1 - (dx * dx + dy * dy) / (c * c); if (d > 0) h = Math.max(h, .45 + .55 * Math.sqrt(d)); } h *= clamp((1 - Math.abs(u)) * 9) * clamp((1 - Math.abs(v)) * 9); const i = ((q >> 1) * S + y) * px + (q & 1) * S + x; W[i * 4] = W[i * 4 + 1] = W[i * 4 + 2] = 255 * k; W[i * 4 + 3] = 255 * h; } }
    this.U = { t: { value: tex(px, D) }, t2: { value: tex(px, W) }, sun: { value: new THREE.Vector3(0, 1, 0) }, sc: { value: new THREE.Color(1, 1, 1) }, amb: { value: new THREE.Color(.5, .5, .5) } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.U, vertexShader: `attribute vec4 pa,pc,pd,pv; varying vec2 q; varying vec4 c; varying vec3 L; varying float h,sd,age,wet; uniform vec3 sun;
      void main(){ vec4 v=viewMatrix*vec4(pa.xyz,1.); q=position.xy; c=pc; h=floor(pd.z+.5); wet=step(8.,h); h=mod(h,8.); sd=pd.y; age=pv.w; float soft=step(h,.5); c.a*=mix(1.,mix(.3,1.,smoothstep(2.2,8.5,-v.z)),soft); c.a*=smoothstep(1.2,3.4,-v.z); if(h>.5&&h<1.5) c.a*=smoothstep(3.,7.5,-v.z);
        vec3 V=(viewMatrix*vec4(pv.xyz,0.)).xyz; float vl=length(V.xy); float a=h>1.5?atan(V.y,V.x)+(h<2.5?(fract(pd.x*7.13)-.5)*.5:0.):pd.x; float s=sin(a),k=cos(a); vec2 p=position.xy;
        if(h>2.5){ float px=-v.z*.0011; float r=max(pa.w,px); c.a*=clamp(pa.w/px*1.2,.25,1.); p*=vec2(r+vl*(wet>.5?.0032:.0065),r); c.a*=smoothstep(2.,5.5,-v.z); } else if(h>1.5){ if(mod(sd,2.)>.5&&fract(pd.x*3.7)>.5) q.y=-q.y; p*=pa.w*vec2(1.+pd.w*min(vl*.11,1.),1.); } else if(h>.5) p*=pa.w*vec2(1.,1.+pd.w); else p*=pa.w;
        v.xy+=mat2(k,s,-s,k)*p; L=normalize((viewMatrix*vec4(sun,0.)).xyz); L.xy=mat2(k,-s,s,k)*L.xy; gl_Position=pc.a>.003?projectionMatrix*v:vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 c; varying vec3 L; varying float h,sd,age,wet; uniform sampler2D t,t2; uniform vec3 sc,amb;
      void main(){ vec3 S=sc,A=amb; if(wet>.5){ float l=dot(S,vec3(.3,.59,.11)), b=dot(A,vec3(.3,.59,.11)); S=mix(vec3(l)*vec3(.985,1.,1.02),S,.45); A=mix(vec3(b)*vec3(.95,1.,1.06),A,.6)*1.12; }
        if(h>2.5){ float r=dot(q,q); if(r>1.) discard; float a=(1.-r); gl_FragColor=vec4(c.r>2.?c.rgb:c.rgb*(A+S*(.62+wet*.35)),c.a*min(1.,a*1.7)); return; }
        if(h>1.5){ vec2 u=(q*.5+.5)*.5*.98+.005+vec2(mod(sd,2.),floor(sd/2.))*.5; vec4 d=texture2D(t2,u); float th=mix(.14,.86,age*age*.35+age*.65), a=smoothstep(th,th+.26,d.a)*c.a; if(a<.01) discard; float dx=texture2D(t2,u+vec2(.008,0.)).a-texture2D(t2,u-vec2(.008,0.)).a, dy=texture2D(t2,u+vec2(0.,.008)).a-texture2D(t2,u-vec2(0.,.008)).a;
          vec3 n=normalize(vec3(-dx*2.6,-dy*2.6,.7)); float df=clamp(dot(n,L)*.7+.3,0.,1.), bk=pow(max(-L.z,0.),2.); vec3 k=c.rgb*(A*.80+S*(.10+.66*df+bk*.5)); if(wet>.5) k*=mix(vec3(.74,.86,.93),vec3(1.04),smoothstep(th,.9,d.a)); else k*=.72+.28*smoothstep(th,.9,d.a); gl_FragColor=vec4(k,a); return; }
        if(h>.5){ float r=length(q); if(abs(q.x)*1.3+abs(q.y)*.75>1.||q.y+q.x*.5>.72||r>1.) discard; vec3 n=vec3(q,sqrt(max(0.,1.-r*r))); gl_FragColor=vec4(c.rgb*(A+S*(.25+.75*max(dot(n,L),0.))),c.a); return; }
        vec2 u=(q*.5+.5)*.5*.98+.005+vec2(mod(sd,2.),floor(sd/2.))*.5; vec4 d=texture2D(t,u); float a=smoothstep(.02+age*.10,.95,d.a)*c.a; if(a<.004) discard; float dx=texture2D(t,u+vec2(.02,0.)).a-texture2D(t,u-vec2(.02,0.)).a, dy=texture2D(t,u+vec2(0.,.02)).a-texture2D(t,u-vec2(0.,.02)).a;
        vec3 n=normalize(vec3(q*.55-vec2(dx,dy)*.9,.75)); float l=.42+.58*clamp(dot(n,L)*.7+.4,0.,1.); gl_FragColor=vec4(c.rgb*(A*.8+S*l*.74),a); }` });
    const me = this.mesh = new THREE.Mesh(g, m); me.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(me); // drawn on its own, after the contact shading
  }
  emit(kind, x, y, z, vx = 0, vy = 0, vz = 0, k = 1, a = 1) {
    const K = KIND[kind], e = this.p[this.at = (this.at + 1) % this.N], j = K.j; e.K = K; e.T = e.l = rr(...K.life); e.x = x; e.y = y; e.z = z; e.vx = vx + rr(-j, j); e.vy = vy + rr(-j, j) * .5; e.vz = vz + rr(-j, j); e.s = rr(...K.s) * k; e.k = k; e.a = K.a * a; const b = rr(.94, 1.05); e.c = K.c.map(v => v * b); e.r = rnd() * 6.3; e.w = rr(-.6, .6); e.v = rnd() * 4 | 0; e.g = undefined; return e;
  }
  shift(dx, dz) { for (const e of this.p) { e.x += dx; e.z += dz; } }
  step(dt, ground) {
    const { pa, pc, pd, pv } = this.a; let i = -1; for (const e of this.p) { i++;
      if (!(e.l > 0)) { if (e.dead) continue; e.dead = 1; pc.setW(i, 0); continue; } e.dead = 0; const K = e.K, H = K.h || 0; e.l -= dt; const d = Math.exp(-K.drag * dt); e.vx *= d; e.vz *= d; e.vy = e.vy * d + K.g * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.s += K.grow * e.k * dt * (.35 + e.l / e.T); if (!H) e.r += e.w * dt; if (e.g === undefined || (i + this.at) % 8 === 0) { e.g = ground(e.x, e.z, e.y); if (K.wet) e.g = Math.max(e.g, -1); } const lo = H === 2 ? .02 : H ? .5 : .25; if (e.y < e.g + e.s * lo) { e.y = e.g + e.s * lo; if (H === 1) { e.vy *= -.25; e.vx *= .5; e.vz *= .5; } else if (H) { if (e.vy < -.5) e.l = Math.min(e.l, .10); e.vy = Math.max(0, e.vy); e.vx *= .8; e.vz *= .8; } else e.vy = Math.max(0, e.vy); }
      const u = 1 - e.l / e.T, al = H === 2 ? Math.min(1, u * 14) * Math.min(1, e.l * 12) : H ? Math.min(1, (1 - u) * 4) : Math.min(1, u * 5.5) * (1 - u) ** 1.35; pa.setXYZW(i, e.x, e.y, e.z, e.s); pc.setXYZW(i, e.c[0], e.c[1], e.c[2], al * e.a); pd.setXYZW(i, e.r, e.v, H + (K.wet ? 8 : 0), H === 2 ? K.len : H === 1 ? Math.min(1.2, Math.abs(e.vy) * .12) : 0); pv.setXYZW(i, e.vx, e.vy, e.vz, u);
    } for (const k in this.a) this.a[k].needsUpdate = true;
  }
}

export class FxPass extends Pass {
  constructor(fx, camera) { super(); this.needsSwap = false; this.f = fx; this.cam = camera; }
  render(ren, wb, rb) { const a = ren.autoClear, m = ren.shadowMap.autoUpdate; ren.autoClear = false; ren.shadowMap.autoUpdate = false; ren.setRenderTarget(rb); ren.render(this.f.scene, this.cam); ren.autoClear = a; ren.shadowMap.autoUpdate = m; }
}

// ---- tyre marks: a long ring of quads that is overwritten from the far end
export class Marks {
  constructor(scene, LOW) {
    const N = this.N = LOW ? 700 : 2200, g = this.g = new THREE.BufferGeometry(); this.i = 0; this.last = {}; this.P = new Float32Array(N * 12); this.A = new Float32Array(N * 16); const I = []; for (let i = 0; i < N; i++) { const k = i * 4; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    this.ap = new THREE.BufferAttribute(this.P, 3); this.ac = new THREE.BufferAttribute(this.A, 4); g.setAttribute('position', this.ap); g.setAttribute('col', this.ac); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: 2, vertexShader: 'attribute vec4 col; varying vec4 c; varying float w; varying vec2 g; void main(){ c=col; g=position.xz; w=mod(float(gl_VertexID),2.)*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec4 c; varying float w; varying vec2 g; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float e=smoothstep(1.,.72,abs(w)), r=.82+.18*sin(w*15.); if(c.r>.7){ float k=n(g*2.3)*.6+n(g*6.1)*.4; gl_FragColor=vec4(c.rgb,c.a*smoothstep(1.,.35,abs(w))*smoothstep(.34,.66,k)); return; }
        if(c.r>.15){ float k=.62+.38*n(g*9.)+.35*(n(g*2.1)-.5), t=.82+.18*sin(w*11.+n(g*5.)*3.); gl_FragColor=vec4(vec3(.05,.03,.015),c.a*.62*k*t*smoothstep(1.,.45,abs(w)+(n(g*6.)-.5)*.35)); return; } gl_FragColor=vec4(c.rgb,c.a*e*r); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.userData.noAO = true; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  lay(id, x, y, z, a, col, hw) { // called every frame a wheel touches the ground; a = strength
    const q = this.last[id]; if (a < .03) { this.last[id] = null; return; } if (!q) { this.last[id] = { x, y, z, a: 0 }; return; }
    const dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz); if (l < .22) return; if (l > 4) { this.last[id] = null; return; } const nx = -dz / l * hw, nz = dx / l * hw, i = this.i = (this.i + 1) % this.N, p = q.n ? q.n : [nx, nz];
    this.P.set([q.x - p[0], q.y + .012, q.z - p[1], q.x + p[0], q.y + .012, q.z + p[1], x - nx, y + .012, z - nz, x + nx, y + .012, z + nz], i * 12); for (let k = 0; k < 4; k++) this.A.set([...col, k < 2 ? q.a : a], i * 16 + k * 4);
    this.ap.addUpdateRange(i * 12, 12); this.ac.addUpdateRange(i * 16, 16); this.ap.needsUpdate = this.ac.needsUpdate = true; this.last[id] = { x, y, z, a, n: [nx, nz] };
  }
}

// ---- motion blur from real movement: every pixel is traced back to where it was a moment ago. The car you drive moves with you and stays sharp.
export class BlurPass extends Pass {
  constructor(depth, LOW) {
    super(); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); const M = () => ({ value: new THREE.Matrix4() }), n = LOW ? 7 : 17; this.k = 0;
    this.U = { tD: { value: null }, tZ: { value: depth }, iP: M(), pP: M(), cI: M(), cP: M(), mv: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(1.16, .7, 2.62) }, k: { value: 0 } };
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.U, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 u; uniform sampler2D tD,tZ; uniform mat4 iP,pP,cI,cP; uniform vec3 mv,box; uniform float k;
      vec4 rel(vec2 q){ float z=textureLod(tZ,q,0.).r; vec4 p=iP*vec4(vec3(q,z)*2.-1.,1.); return vec4(p.xyz/p.w,z); }
      float inCar(vec3 r){ vec3 c=(cI*vec4(r,1.)).xyz; return step(abs(c.x),box.x)*step(abs(c.y-.82),box.y)*step(abs(c.z),box.z); }
      void main(){ vec4 r=rel(u); float me=inCar(r.xyz); if(me>.5){ gl_FragColor=texture2D(tD,u); return; } if(r.w>.99999) r.xyz=normalize(r.xyz)*2000.;
        vec4 p=pP*vec4(r.xyz+mv,1.); vec2 v=(u-(p.xy/p.w*.5+.5))*k; float l=length(v); if(p.w<=0.||l<.0006){ gl_FragColor=texture2D(tD,u); return; } v*=min(1.,mix(.016,.042,smoothstep(.18,.72,length((u-.5)*vec2(1.2,1.)-vec2(0.,.0))))/l);
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; vec3 s=vec3(0.); float w=0.; for(int i=0;i<${n};i++){ vec2 q=u+v*((float(i)+.5+j)/float(${n})-.5); if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; float a=1.-inCar(rel(q).xyz)*.999; s+=min(textureLod(tD,q,0.).rgb,vec3(6.))*a; w+=a; } gl_FragColor=vec4(w>.01?s/w:texture2D(tD,u).rgb,1.); }` });
    this.c = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.rt.texture } }, vertexShader: this.m.vertexShader, fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,u); }' }); this.q = new FullScreenQuad(this.m); this.was = null; this.R = new THREE.Matrix4(); this.X = new THREE.Matrix4();
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  // cam, the car's matrix (or null), frame time, exposure time
  aim(cam, car, dt, shutter) {
    cam.updateMatrixWorld(); const U = this.U, p = cam.position, now = { p: p.clone(), q: cam.quaternion.clone(), PV: new THREE.Matrix4(), car: null }; this.R.copy(cam.matrixWorld).setPosition(0, 0, 0); U.iP.value.multiplyMatrices(this.R, cam.projectionMatrixInverse); now.PV.copy(U.iP.value).invert(); if (car) { car.updateMatrixWorld(); U.cI.value.copy(car.matrixWorld); const e = U.cI.value.elements; e[12] -= p.x; e[13] -= p.y; e[14] -= p.z; U.cI.value.invert(); } else U.cI.value.makeTranslation(0, 9e3, 0);
    const w = this.was; if (w && w.p.distanceTo(p) < Math.max(3, dt * 120)) { U.pP.value.makeRotationFromQuaternion(w.q.clone().slerp(now.q, .62)).multiply(cam.projectionMatrixInverse).invert(); U.mv.value.subVectors(p, w.p); U.k.value = clamp(shutter / Math.max(dt, .004), 0, 4) * clamp((w.p.distanceTo(p) / Math.max(dt, .004) - 4) / 9); } else U.k.value = 0; this.was = now;
  }
  render(ren, wb, rb) { if (this.U.k.value < .01) return; this.U.tD.value = rb.texture; this.q.material = this.m; ren.setRenderTarget(this.rt); this.q.render(ren); this.q.material = this.c; ren.setRenderTarget(rb); this.q.render(ren); }
}
