import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clamp, lerp, ss, uT, uB, colliders, camBlocks, rnd, rr, pick, photo as PH, loadPhotos } from './util.js';
import { buildWorld, groundAt, terrain, roadZ, roadY, roadSlope, roadDist, HW, SEA, ACCESS, INSIDE, SPOTS, onSand as isBeach, inLot, LOOP, TUN } from './world.js'; import { METRO, inMetro, nearCross } from './metro.js';
import { makePlayer, makeNPC, loadPeople, Tiger, makeCar, makeBike, makeMoto, lamps, setRimRenderer, bounce, matte, Fleet } from './actors.js';
import { makeCitizen, loadCitizens } from './citizens.js';
import { Engine, Box, bake } from './engine.js';
import { Sfx, street } from './sfx.js';
import { Radio } from './dj.js';
import { Fx, FxPass, Marks, BlurPass } from './fx.js'; import { CITY } from './strip.js';
import { W, STORM, zone, loadPlants, makeWeather, AirPass, glows } from './storm.js'; import { makeSedan, MAREA } from './sedan.js'; import { host } from './host.js';

const $ = id => host.app.querySelector('#' + id), damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angD = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); host.renderer = renderer;
const gpu = (() => { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; })();
// Quality: 'fast' for integrated graphics, 'high' for native resolution, 'ultra' for 4K. The start screen can override the automatic pick.
const weak = /Intel|Iris|Mali|Adreno|PowerVR|SwiftShader|Basic Render/i.test(gpu) || matchMedia('(pointer:coarse)').matches;
const wantQ = host.quality, QUAL = ['fast', 'high'].includes(wantQ) ? wantQ : weak ? 'fast' : 'high', LOW = QUAL === 'fast', ULTRA = false;
setRimRenderer(renderer); renderer.debug.checkShaderErrors = false; // asking for the log makes the browser wait for every shader
{ const s = $('quality'); s.value = QUAL; s.onchange = () => host.restart(s.value); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .12, 5000);
const fill = new THREE.HemisphereLight(0xffe6c4, 0xb07a48, 0); scene.add(fill);
scene.fog = new THREE.FogExp2(0xb8cad6, .00095);
const sun = new THREE.DirectionalLight(0xfff0d8, 4.6);
sun.castShadow = true; sun.shadow.mapSize.setScalar(LOW ? 2048 : 4096); sun.shadow.bias = -.00015; sun.shadow.normalBias = LOW ? .05 : .035; scene.add(sun, sun.target);

// ------------------------------------------------------------- sky and time of day
const skyU = { sun: { value: V3(0, 1, 0) }, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, cl: { value: new THREE.Color() }, sc: { value: new THREE.Color() }, disc: { value: 1 }, nt: { value: 0 }, uT, st: W.st, sT: W.sT, sg: W.sg, sTi: { value: V3(4.1, 2.05, 1.25) } };
const say = t => new Promise((r, no) => { $('load').textContent = t; setTimeout(() => host.gone ? no(Error('closed')) : r(), 30); }); await say('Developing the holiday photos'); await Promise.all([loadPhotos(LOW ? 8 : 16), loadPlants(LOW ? 4 : 16, roadZ)]);
const DAY = V3(-.52, .50, .49).normalize(), DUSK = V3(-.42, .085, .9).normalize(), MOON = V3(.38, .55, .62).normalize(), MORN = V3(.80, .17, .57).normalize();
// photographed skies: each is turned so its own sun or moon sits where the game's light comes from
const SKYFN = `${STORM} uniform sampler2D s0,s1,s2; uniform vec3 sOff,sTi; uniform vec2 sMix;
  float cH(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4758.5453); } float ci(vec2 p){ float s=0.,a=.55; for(int i=0;i<3;i++){ vec2 i2=floor(p),f=fract(p); f=f*f*(3.-2.*f); s+=a*mix(mix(cH(i2),cH(i2+vec2(1,0)),f.x),mix(cH(i2+vec2(0,1)),cH(i2+vec2(1,1)),f.x),f.y); p=p*2.1+7.3; a*=.5; } return s; }
  vec3 skyTex(vec3 v){ float e=asin(clamp(v.y,-1.,1.))*57.29578, t=1.-(90.-e)/93.516, a=atan(v.x,v.z)/6.2831853; vec3 c=pow(textureLod(s0,vec2(sOff.x-a,t),0.).rgb,vec3(2.2)); { float l=dot(c,vec3(.3,.59,.11)); c=max(mix(vec3(l),c,1.12),0.)*3.7*mix(vec3(.86,1.,1.08),vec3(1.),smoothstep(.1,.5,l)); }
    if(sMix.x<1.&&v.y>.03){ vec2 q=v.xz/(v.y+.22); q=mat2(.86,.5,-.5,.86)*q; float g=ci(q*vec2(1.0,3.2)+ci(q*1.3)*2.4), h=ci(q*vec2(2.6,9.)+ci(q*2.7)*1.5+3.); g=smoothstep(.50,.92,g*.68+h*.36)*smoothstep(.04,.3,v.y)*.25; c=mix(c,vec3(1.9,2.,2.1),g*(1.-smoothstep(.55,1.1,dot(c,vec3(.33))))); } if(sMix.x>0.){ float w=.5+.5*cos(6.2831853*(sOff.y-a-.6047)); w=pow(w,1.1)*(1.-smoothstep(12.,75.,e)*.6); vec3 k=pow(textureLod(s1,vec2(sOff.y-a,t),0.).rgb,vec3(2.2)); float l=dot(k,vec3(.3,.59,.11)); k=mix(mix(vec3(l),k,.55)*vec3(5.4,5.0,6.1),k*sTi,w); c=mix(c,k,sMix.x); } if(sMix.y>0.) c=mix(c,pow(textureLod(s2,vec2(sOff.z-a,t),0.).rgb,vec3(2.2))*vec3(.27,.37,.56),sMix.y); if(st>.002) c=mix(c,stormSky(v),st); return c; }`;
if (PH.sky) { const o = (u, d) => u + Math.atan2(d.x, d.z) / 6.2831853; Object.assign(skyU, { s0: { value: PH.sky[0] }, s1: { value: PH.sky[1] }, s2: { value: PH.sky[2] }, sOff: { value: V3(o(.595, DAY), o(.6047, DUSK), o(.5579, MOON)) }, sMix: { value: new THREE.Vector2() } }); } const off0x = skyU.sOff?.value.x;
const skyMat = new THREE.ShaderMaterial(PH.sky ? {
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 sun,sc,hor; uniform float disc,nt; ${SKYFN}
  void main(){ vec3 v=normalize(d); if(v.y<-.02&&disc<.5){ gl_FragColor=vec4(hor*vec3(.62,.55,.44),1.); return; }
    vec3 c=skyTex(vec3(v.x,max(v.y,.002),v.z)); float s=max(dot(v,sun),0.); if(disc>.5) c+=sc*(sMix.x*.4)*(1.-st)*(smoothstep(.99955,.99985,s)*9.+pow(s,900.)*1.2); gl_FragColor=vec4(c,1.); }`
} : {
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 sun,top,hor,cl,sc; uniform float disc,uT,nt;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float f(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+vec2(3.1,1.7);a*=.5;}return s;}
  void clouds(float az,float y,out vec3 cc,out float m,out float wisp){
    vec2 q=vec2(az*3.4+uT*.0016,y*10.5); float a=f(q+vec2(0.,f(q*1.7)*.35)), base=smoothstep(.03,.09,y)*smoothstep(.52,.16,y);
    m=smoothstep(.53,.70,a*(.82+.22*n(vec2(az*1.9,4.)))+base*.06-.05)*base; float lit=clamp(.55+(a-f(q+vec2(.05*sign(sun.x),.16)))*3.6,0.,1.3);
    cc=mix(cl*.52+top*.35,cl*1.06+sc*.05,lit); wisp=smoothstep(.5,.85,f(vec2(az*1.9+4.8,y*9.6)))*smoothstep(.2,.6,y); }
  void main(){
    vec3 v=normalize(d); float y=v.y;
    if(y<-.02&&disc<.5){gl_FragColor=vec4(hor*vec3(.42,.37,.3),1.);return;} y=max(y,0.);
    vec3 c=mix(hor,top,1.-exp(-y*4.2)); float s=max(dot(v,sun),0.); c+=sc*(pow(s,6.)*.10+pow(s,60.)*.25);
    float az=atan(v.x,v.z); vec3 cc; float m,w2; clouds(az,y,cc,m,w2);
    if(az>2.5){ vec3 c2; float m2,w3,k=smoothstep(2.5,3.1416,az); clouds(az-6.28319,y,c2,m2,w3); cc=mix(cc,c2,k); m=mix(m,m2,k); w2=mix(w2,w3,k); } // hide the wrap-around seam
    c=mix(c,cc,m*mix(.86,.6,nt)); c=mix(c,cl*.8,w2*.18);
    if(nt>.01&&disc>.5){ vec2 g=vec2(az*90.,asin(min(v.y,1.))*90.),i=floor(g); float k=h(i),r=length(fract(g)-.5-vec2(h(i+3.)-.5,h(i+7.)-.5)*.6); c+=vec3(.8,.88,1.)*step(.955,k)*smoothstep(.13,.02,r)*nt*(1.-m)*smoothstep(.04,.3,y)*(.4+2.2*fract(k*91.)); }
    if(disc>.5) c+=sc*(smoothstep(.99955,.99985,dot(v,sun))*9.+pow(s,900.)*1.2);
    gl_FragColor=vec4(c,1.); }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; sky.userData.noAO = true; scene.add(sky);
const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), skyMat));
const ENV = ULTRA ? 512 : 256, pm = new THREE.PMREMGenerator(renderer); let envRT, tod = 0, todWant = 0, envAt = -1, world;
const cA = new THREE.Color(), K = (o, a, b, t) => { o.set(a); cA.set(b); o.lerp(cA, t); };
const sunDir = V3(0, 1, 0);
const nk = (o, c, n) => { cA.set(c); o.lerp(cA, n); }; const soft = new THREE.HemisphereLight(0xa9a6b8, 0x5c4434, 0); scene.add(soft); let night = 0, storm = 0, stormAt = 0, air = null;
const goldHour = t => ss(.34, .62, t) * (1 - ss(1., 1.35, t)); // the hour before sunset: low sun, but plenty of light
const UPY = V3(0, 1, 0), H = Math.PI / 2; let turn = 0, tuck = 0, envTurn = 0; // in the city the sun stands at the end of the avenue
const cityTurn = x => ss(-60, -320, x) * ss(-1400, -1312, x);
function setTime(t) { // 0 = early afternoon, 1 = sunset, 2 = night
  tod = t; const mor = ss(.12, .95, -t), sw = storm; if (t < 0) sunDir.copy(DAY).lerp(MORN, ss(0, 1, -t)).normalize(); else if (t < 1.4) sunDir.copy(DAY).lerp(DUSK, Math.min(t, 1.08)).normalize(); else sunDir.copy(MOON); turn = t < 1.4 ? tuck * ((t < 0 ? H : -H) - Math.atan2(sunDir.x, sunDir.z) + .006) : 0; sunDir.applyAxisAngle(UPY, turn); if (sw > 0 && t < 1.4) sunDir.lerp(W.sg.value, sw).normalize(); skyU.sun.value.copy(sunDir); const g = ss(.35, 1, t), n = night = ss(1, 1.75, t); skyU.nt.value = ss(1.3, 1.9, t);
  K(skyU.top.value, 0x2c5480, 0x2a3566, g); K(skyU.hor.value, 0xb2cee2, 0xf09a62, g); K(skyU.cl.value, 0xfbeee6, 0xffa07a, g); K(skyU.sc.value, 0xfff2dc, 0xffa458, g); K(scene.fog.color, 0xaec9dc, 0xe0986e, g); K(sun.color, PH.sky ? 0xffe2b8 : 0xfff0da, 0xffa968, g);
  sun.intensity = (lerp(PH.sky ? 4.6 : 4.3, 3.4, g) + goldHour(t) * 1.7) * (1 - ss(1, 1.38, t)) + ss(1.4, 1.9, t) * 1.05;
  if (mor > 0) { sun.color.lerp(cA.set(0xffcf96), mor); sun.intensity = lerp(sun.intensity, 3.7, mor); }
  if (n > 0) { nk(skyU.top.value, 0x0a1230, n); nk(skyU.hor.value, 0x3c3460, n); nk(skyU.cl.value, 0x302c50, n); nk(skyU.sc.value, 0x7088c0, n); nk(scene.fog.color, 0x262644, n); if (t >= 1.4) sun.color.set(0x9db4ea); }
  for (const [m, a, b] of world.night) m.emissiveIntensity = lerp(a, b, ss(.8, 1.5, t)); const hl = Math.max(ss(.75, 1.15, t), sw), dk = Math.max(ss(.72, 1.1, t), sw); world.old.lit(dk); const el = Math.max(hl, .75 * ss(.5, .7, t)); lamps.head.forEach((m, i) => { m.emissiveIntensity = lerp(i ? 1.2 : .35, 7, el); }); lamps.tail.forEach((m, i) => { m.emissiveIntensity = lerp(i ? .7 : .03, i ? 3.2 : 1.6, el); }); if (lamps.glass) { lamps.glass.emissiveIntensity = lerp(.05, .55, el); lamps.edge.emissiveIntensity = lerp(1.5, 5, el); }
  world.club.u.on.value = ss(.7, 1.3, t); beamL.visible = t > .62 || hl > .03; clubL.forEach(l => { l.visible = t > .62; }); beamL.intensity = hl * lerp(130, 260, n); clubL.forEach(l => { l.intensity = ss(.9, 1.4, t) * 230; }); bloom.strength = lerp(.2, .36, n);
  if (PH.sky) { // haze and water take their colour from the photographs
    const a = ss(.3, .95, t), b = ss(1.12, 1.7, t), mx = (o, d, e, f) => o.setRGB(...d.map((v, i) => lerp(lerp(v, e[i], a), f[i], b))); skyU.sMix.value.set(Math.max(a, mor), b); skyU.sOff.value.y = .6047 + Math.atan2(t < 0 ? MORN.x : DUSK.x, t < 0 ? MORN.z : DUSK.z) / 6.2831853 + turn / 6.2831853; skyU.sOff.value.x = off0x + turn / 6.2831853; skyU.sTi.value.set(...(t < 0 ? [5.4, 4.5, 4.1] : [4.0, 2.35, 1.5]));
    mx(skyU.hor.value, [.52, .57, .69], [.60, .40, .36], [.02, .027, .066]); mx(skyU.top.value, [.29, .42, .77], [.27, .27, .42], [.014, .022, .085]); mx(scene.fog.color, [.50, .56, .67], [.46, .34, .36], [.018, .024, .06]);
  }
  if (mor > 0) { scene.fog.color.lerp(cA.setRGB(.60, .53, .50), mor); skyU.hor.value.lerp(cA.setRGB(.66, .52, .44), mor); }
  W.st.value = W.wet.value = sw; soft.intensity = sw * .95; if (sw > 0) { sun.color.lerp(cA.set(0xff8a42), sw); sun.intensity = lerp(sun.intensity, 1.1, sw); scene.fog.color.lerp(cA.setRGB(.115, .125, .145), sw); skyU.hor.value.lerp(cA.setRGB(.16, .165, .18), sw); skyU.top.value.lerp(cA.setRGB(.06, .07, .09), sw); } scene.fog.density = lerp(lerp(.00055, .00095, Math.max(mor, ss(.3, 1, t))), .0014, sw);
  if (air) { const u = air.m.uniforms, e = ss(.6, 1.2, t); u.hz.value = lerp(lerp(.00016 + mor * .0018, .0022, e), .0056, sw); u.hc.value.copy(scene.fog.color).multiplyScalar(lerp(1, .95, sw)); u.hs.value.setRGB(...(sw > .3 ? [.44, .145, .04] : t < 0 ? [1.5, 1.05, .72] : [1.15, .72, .5]).map(v => v * (1 - n))); u.sg.value = sw > .3 ? W.sg.value : sunDir; u.amb.value = lerp(lerp(1.5, .55, e), .34, sw); air.on = Math.max(dk, 0); air.enabled = u.hz.value > .0007 || dk > .02; }
  world.metro.light(sun.color, sun.intensity, skyU.hor.value);
  const w = world.water.uniforms; w.sun.value.copy(sunDir); w.sunC.value.copy(sun.color).multiplyScalar(sun.intensity); w.skyT.value.copy(skyU.top.value).multiplyScalar(1.1); w.skyH.value.copy(skyU.hor.value); w.fogD.value = scene.fog.density;
  if (Math.abs(t - envAt) > .06 || Math.abs(sw - stormAt) > .09 || Math.abs(turn - envTurn) > .16 || !envRT) { stormAt = sw; envTurn = turn; skyU.disc.value = 0; const n = pm.fromScene(envScene, LOW ? .02 : 0, .1, 100, { size: ENV }); skyU.disc.value = 1; scene.environment = n.texture; envRT?.dispose(); envRT = n; envAt = t; }
}

// ------------------------------------------------------------- build
const npcs = [], traffic = [], items = {}, rings = [];
await say('Paving the coast road'); world = buildWorld(scene, LOW);
if (PH.sky) { const m = world.water; for (const k of ['s0', 's1', 's2', 'sOff', 'sMix', 'sTi', 'st', 'sT', 'sg']) m.uniforms[k] = skyU[k]; const sw = (a, b) => { if (!m.fragmentShader.includes(a)) throw Error('water'); m.fragmentShader = m.fragmentShader.replace(a, b); }; m.fragmentShader = SKYFN + m.fragmentShader; sw('vec3 sky=mix(skyH,skyT,pow(clamp(r.y,0.,1.),.5));', 'vec3 sky=min(skyTex(normalize(r+vec3(0.,.03,0.))),vec3(4.));'); sw('c=mix(c,skyH,fo);', 'c=mix(c,skyTex(normalize(vec3(-v.x,.012,-v.z))),fo);'); }
await say('Waking everyone up');
await Promise.all([loadPeople(), loadCitizens()]); const me = makePlayer(); scene.add(me.root);
// everything you can drive: [model, state, spec]
const VAN = { name: 'van', kind: 'van', top: 31, acc: 6.8, brake: 13, wb: 3.4, ax: 1.72, r: 1.9, eye: 1.9, dist: [7.2, 9.5, 5.6], roll: 1, steer: [.62, .11] }, SUP = { name: 'supercar', kind: 'super', top: 66, acc: 15, brake: 24, wb: 2.6, ax: 1.3, r: 1.5, eye: 1.25, dist: [5.4, 7.4, 4.2], roll: .25, steer: [.6, .075] }, HOT = { ...SUP, name: 'Velastra', snd: 'v8', wb: 2.59, ax: 1.29 };
const rides = [[makeCar('van', 0x4d483e, { own: 1 }), VAN, SPOTS.van[0], SPOTS.van[1], 0], [makeCar('wedge', 0x0a0a0c, { own: 1, gold: 1 }), HOT, 11.2, -12, 0], [makeCar('gt', 0xa9aeb6, { own: 1 }), HOT, 455.2, 33.4, 0], [makeCar('super', 0x0a5ad0, { own: 1 }), SUP, 964.5, 231.2, 0], [makeCar('wedge', 0xe8e6de, { own: 1 }), HOT, 1172, 238, 1.2]].map(([car, sp, x, z, yaw]) => { scene.add(car); const y = groundAt(x, z); car.position.set(x, y, z); car.rotation.y = yaw; return { car, sp, x, y, z, yaw }; });
// every other car in town can be driven too; its handling comes from its own wheelbase
const FEEL = { van: VAN, sedan: { top: 46, acc: 9, brake: 17, eye: 1.45, roll: .8, steer: [.62, .09] }, suv: { top: 42, acc: 8.2, brake: 15, eye: 1.7, roll: 1.05, steer: [.62, .1] }, pickup: { top: 40, acc: 8, brake: 14, eye: 1.8, roll: 1, steer: [.6, .1] } };
const BIKES = { dirt: { name: 'dirt bike', kind: 'moto', moto: 1, top: 34, acc: 11.5, brake: 17, wb: 1.42, ax: .71, r: .55, eye: 1.5, dist: [4.1, 6, 2.9], roll: 0, steer: [.55, .075], sand: 22, rough: 25 }, scooter: { name: 'scooter', kind: 'moto', moto: 1, top: 21, acc: 6.5, brake: 13, wb: 1.24, ax: .62, r: .5, eye: 1.5, dist: [4, 5.8, 2.9], roll: 0, steer: [.6, .11], sand: 13, rough: 12 } };
const specOf = (t, car) => { if (t === 'super' || t === 'gt' || t === 'wedge') return t === 'super' ? SUP : HOT; if (t === 'van') return VAN; const f = car.wheels.find(w => w.front).z, b = car.wheels.find(w => !w.front).z; return FEEL[t].wb ? FEEL[t] : Object.assign(FEEL[t], { name: t === 'suv' ? 'SUV' : t, kind: 'van', wb: f - b, ax: (f - b) / 2, r: car.halfL * .68, dist: [6.4, 8.6, 5] }); };
let ride = rides[0], van = ride.car, spec = ride.sp;
const beamL = new THREE.SpotLight(0xfff0d8, 0, 80, .46, 1, 1.0); scene.add(beamL, beamL.target); const clubL = [[0xff4fa8, 1206, 1], [0x3cb8ff, 1218, -1]].map(([c, x]) => { const l = new THREE.PointLight(c, 0, 34, 1.6); l.position.set(x, 6.8, 250.5); scene.add(l); return l; });
{ const [x, z] = [938.5, 231.2]; const car = makeSedan(), y = groundAt(x, z); car.position.set(x, y, z); scene.add(car); rides.push({ car, sp: MAREA, x, y, z, yaw: 0 }); } const marea = rides[rides.length - 1];
const bike = makeBike(); scene.add(bike); const tiger = new Tiger(); scene.add(tiger.root);
const npc = (i, x, z, yaw, act = 'stand', o = {}) => {
  const h = o.city ? makeCitizen(i) : makeNPC(i); h.root.position.set(x, o.y ?? groundAt(x, z), z); h.root.rotation.y = yaw; h.root.scale.setScalar(rr(.97, 1.03) * (h.size || 1));
  if (act === 'seat') h.chair(0, npcs.length); if (act === 'sit') h.ground(0, npcs.length); if (o.pose !== undefined) h.pose = o.pose;
  scene.add(h.root); npcs.push({ h, act, x, z, yaw, hx: x, hz: z, r: o.r || 14, k: o.k || 0, y: o.y, sp: rr(.9, 1.5) * (h.pace || 1), t: rr(0, 5), f: npcs.length });
};
npc(1, 20.6, -7.6, -2.0); npc(0, 22.6, -7.2, -1.9); npc(6, 458.4, 46.3, Math.PI); npc(0, 442.5, 46.2, 1.4); npc(7, 447, 51.8, 0); npc(1, 438.8, 38.6, 2.6); const BEACH = [2, 3, 4, 5, 8, 9];
let mate = null; const chat = (i, at) => { if (i % 2 || !mate) { if (!(i % 2) || !mate) mate = null; } if (mate) { const [x, z, a] = mate; mate = null; const X = x + Math.sin(a) * 1.02, Z = z + Math.cos(a) * 1.02; return [X, Z, a + Math.PI + rr(-.25, .25), 'stand', { pose: pick([0, 3, 4, 1]) }]; } const [x, z] = at(), a = rr(0, 6.28); mate = [x, z, a]; return [x, z, a + rr(-.2, .2), 'stand', { pose: 5 }]; };
for (let i = 0; i < 17; i++) npc(BEACH[i * 5 % 6], rr(900, 1160), rr(297, 316), rr(0, 6), 'walk', { r: 16 });
for (let i = 0; i < 12; i++) npc(BEACH[i * 5 % 6], ...chat(i, () => [rr(900, 1160), rr(322, 340)]));
for (let i = 0; i < 9; i++) npc(BEACH[i * 5 % 6], (x => Math.abs(x - 966) < 9 ? x + 24 : x)(rr(920, 1120)), rr(268, 293), rr(-.6, .6), 'sit');
for (const [i, x, z, y] of [[0, 984, 228.6, 0], [3, 986.4, 228.4, .3], [2, 981, 262, 1.2], [5, 982.2, 262.6, -1.9], [6, 1012, 301, .4], [1, 1000, 118, .5]]) npc(i, x, z, y);
world.strip.spots.filter((q, i) => LOW ? i % 4 === 0 : i % 4 !== 3).slice(0, LOW ? 16 : 64).forEach(([x, z, a], i) => npc([0, 1, 7, 6, 2, 5, 3, 8][i % 8], x, z, a, 'seat'));
for (let i = 0; i < (LOW ? 14 : 78); i++) npc(BEACH[i * 5 % 6], rr(1000, 1440), rr(240, 318), rr(0, 6), i % 5 < 3 ? 'walk' : i % 5 === 3 ? 'stand' : 'sit', { r: 12 }); for (let i = 0; i < (LOW ? 4 : 24); i++) npc(i % 3 === 2 ? 1 + i % 2 * 6 : BEACH[i * 5 % 6], ...chat(i, () => [rr(1000, 1420), rr(262, 312)]));
for (let i = 0; i < (LOW ? 8 : 26); i++) npc([0, 1, 7, 6, 2, 8, 5][i % 7], rr(1000, 1450), rr(140, 176), rr(0, 6), i % 3 ? 'walk' : 'stand', { r: 20 });
for (let i = 0; i < (LOW ? 26 : 96); i++) npc([0, 1, 7, 6, 0, 7, 1, 5, 4][i % 9], rr(990, 1465), i % 2 ? rr(130.2, 132.4) : rr(108.9, 110.2), i % 4 < 2 ? 1.57 : -1.57, 'stroll'); // sidewalks
for (let i = 0; i < 10; i++) npc(BEACH[i % 6], rr(1080, 1180), rr(296, 314), rr(0, 6), 'walk', { r: 18 });
for (const [i, x, z, y] of [[1, 446, 36.6, 2.2], [7, 446.9, 35.9, -1], [4, 454, 24, .4], [6, 452.6, 24.6, 1.8], [0, 1003, 133, 2.6], [7, 1004, 132.2, -.8], [1, 1047, 132, .5], [2, 1021, 300, 2], [3, 1022.2, 300.6, -1.4], [8, 1021.4, 301.8, -2.8], [5, 1119, 233.4, 3], [9, 1120.4, 233.6, 3.3]]) npc(i, x, z, y);
for (let i = 0; i < 32; i++) { const a = i * 2.4, q = Math.sqrt((i + .6) / 32); npc([7, 0, 1, 3, 7, 2, 1, 0, 5, 4][i % 10], 1212 + Math.cos(a) * q * 7.8, 242.4 + Math.sin(a) * q * 5, i % 4 === 3 ? rr(0, 6) : Math.PI + rr(-.5, .5), 'dance', { k: i }); } // the club
npc(0, 1212, 231.4, 0, 'dance', { k: 1, y: 1.42 }); for (const [i, x, z, y] of [[7, 1224.1, 242, 1.6], [2, 1224, 244.2, 1.4], [5, 1224.1, 248, 1.7], [4, 1223.9, 249.2, 1.2], [6, 1228, 246, -1.57], [8, 1202, 252.5, 2.2], [9, 1203, 251.8, -.9], [3, 1188, 241.4, .4], [4, 1189.2, 241.6, -.6]]) npc(i, x, z, y);
for (const [i, x, z, y] of [[2, -4.6, -1.9, 1.57], [3, -4.2, 2.1, 1.57], [4, 4.6, -2, -1.57], [5, 4.2, 1.9, -1.57]]) npc(i, SPOTS.net[0] + x, SPOTS.net[1] + z, y, 'volley', { r: 1 });
for (let i = 0; i < (LOW ? 24 : 150); i++) { const s = i % 2 ? 1 : -1; npc(i, rr(METRO[0] + 20, METRO[1] - 14), s * (rr(13.6, 16.1)), i % 4 < 2 ? 1.57 : -1.57, 'stroll', { city: 1 }); }
npc(1, -200, -120, 0); const driver = npcs[npcs.length - 1];
const ball = new THREE.Mesh(new THREE.SphereGeometry(.13, 18, 12), new THREE.MeshStandardMaterial({ color: 0xf6e9b8, roughness: .6 })); ball.castShadow = true; scene.add(ball);
{
  const CC = [0xe4e2dc, 0x8d1f22, 0x1d2126, 0x9ba1a6, 0x25496e, 0x6fc0cc, 0xd8d2c0, 0x4b5a4a, 0xc7a24a];
  const SC = [0xf2c200, 0x0f8f5a, 0xc8102e, 0x7a1fd0, 0x101216, 0x18a8c8, 0xe8e8ea];
  const NT = LOW ? 26 : 64; for (let i = 0; i < NT; i++) { const sup = i % 5 === 1, type = sup ? ['super', 'gt', 'wedge'][(i / 5 | 0) % 3] : ['sedan', 'suv', 'pickup', 'sedan', 'suv', 'van'][i % 6], taxi = type === 'sedan' && (i % 3 !== 2 || i % 4 === 2), car = makeCar(type, taxi ? 0xf2b200 : sup ? SC[(i / 5 | 0) % SC.length] : CC[i % CC.length], { taxi }); scene.add(car); traffic.push({ car, sup, taxi, sp: specOf(type, car), off: 0, ln: (i >> 1) % 2, lo: 0, dir: i % 2 ? 1 : -1, x: i % 5 < 2 ? 960 + (i * 47) % 560 : i % 5 < 4 ? METRO[0] + 20 + (i * 71) % 920 : -300 + (i * 57) % 1200 + rr(-12, 12), v: 13, want: sup ? rr(16, 20) : rr(12, 16) }); }
  const park = (t, c, x, z, a) => { const k = makeCar(t, c), y = groundAt(x, z); k.position.set(x, y, z); k.rotation.y = a; scene.add(k); rides.push({ car: k, sp: specOf(t, k), x, y, z, yaw: a }); };
  park('sedan', 0xe9e6df, 438.5, 33.6, 0); park('pickup', 0x7c2622, 459.6, 33.4, 0); park('sedan', 0x6aa8b8, 444, 17, 1.57); park('suv', 0x3b4a58, 39, -14, 0); park('pickup', 0x55707a, -12.5, -14, 0); park('pickup', 0xdedbd2, 1034, 306, 1.2); for (const [t, c, k, n] of [['suv', 0x4a7486, 0, 1], ['pickup', 0x7c2622, 2, 1], ['gt', 0xf2c200, 3, 1], ['sedan', 0xe6e4de, 5, 1], ['van', 0x6fa8a0, 7, 1], ['sedan', 0x25496e, 13, 1], ['sedan', 0x9ba1a6, 1, 0], ['super', 0x7a1fd0, 7, 0], ['suv', 0xd8d2c0, 9, 0], ['pickup', 0x2c4a5a, 12, 0]]) park(t, c, 928.5 + k * 3, n ? 231.2 : 215.9, n ? 0 : Math.PI);
  for (const [t, a] of [['dirt', 2.75], ['scooter', -2.8]]) { const k = makeMoto(t), [x, z] = SPOTS[t], y = groundAt(x, z); k.position.set(x, y, z); k.rotation.set(0, a, .17, 'YXZ'); scene.add(k); rides.push({ car: k, sp: BIKES[t], x, y, z, yaw: a }); }
  { let n = 0; for (let x = CITY[0] + 9.1; x < CITY[1] - 9; x += 6.2) { if ([1100, 1230, 1360].some(c => Math.abs(x - c) < 14)) continue; for (const sd of [-1, 1]) { const h = (Math.sin(x * 12.9898 + sd * 78.2) * 43758.5) % 1, f = Math.abs(h); if (f > (LOW ? .42 : .8)) continue; const t = ['sedan', 'suv', 'pickup', 'sedan', 'gt', 'suv', 'van', 'sedan', 'super', 'suv', 'wedge'][n++ % 11]; park(t, [0xe4e2dc, 0x8d1f22, 0x1d2126, 0x9ba1a6, 0x25496e, 0x6fc0cc, 0xf0a0b4, 0x3f7a5a, 0xc7a24a, 0xf2f0ea, 0x2a5fb0][(n * 7) % 11], x, 120 + sd * 7.75, sd * Math.PI / 2); } } }
  { let n = 0; for (let x = METRO[0] + 30; x < METRO[1] - 14; x += 6.6) { if (nearCross(x, 17)) continue; for (const sd of [-1, 1]) { const f = Math.abs((Math.sin(x * 7.13 + sd * 41.7) * 43758.5) % 1); if (f > (LOW ? .2 : .52)) continue; park(['sedan', 'suv', 'van', 'sedan', 'suv', 'sedan', 'pickup', 'gt', 'suv'][n++ % 9], [0x16181b, 0xe4e2dc, 0x9ba1a6, 0x2b3038, 0xf2f0ea, 0x25496e, 0x6b7076, 0x7c2622, 0x1d2126, 0xb9b4a8][(n * 7) % 10], x, sd * 9.85, sd * Math.PI / 2); } } }
  park('super', 0x101216, 1172, 246, 1.2); park('super', 0xf2c200, 1172, 254, 1.2);
}
// objective marker, dust and pickups
const glowT = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.75)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c); })();
const marker = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0), new THREE.MeshBasicMaterial({ map: glowT, color: 0x54e6cf, transparent: true, side: 2, depthWrite: false, blending: THREE.AdditiveBlending }));
marker.userData.noAO = true; marker.renderOrder = 5; scene.add(marker);
const item = (k, n, x, y, z, parts) => { const g = new THREE.Group(); for (const [geo, c, px, py, pz] of parts) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: .35, emissive: c, emissiveIntensity: .12 })); m.position.set(px, py, pz); m.castShadow = true; g.add(m); } g.position.set(x, y, z); scene.add(g); items[k] = { g, n, x, y, z, got: false }; };
const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 14), bx = (a, b, c) => new THREE.BoxGeometry(a, b, c);
const GOODS = ['sun', 'drinks', 'snack', 'shirt'];
item('sun', 'the sunscreen', 445.45, 1.36, 46.2, [[cyl(.05, .05, .2), 0xf08a2c, 0, 0, 0], [cyl(.025, .03, .06), 0xf4f0e6, 0, .13, 0]]);
item('drinks', 'cold drinks', 443, 1.0, 52.6, [-1, 0, 1].map(i => [cyl(.035, .045, .26), [0x2f8f8c, 0xd84b38, 0xe8b23a][i + 1], i * .11, 0, 0]));
item('snack', 'the snacks', 452.5, 1.34, 48.4, [[bx(.24, .32, .1), 0xe8b23a, 0, 0, 0], [bx(.2, .12, .104), 0xc83a34, 0, .02, 0]]);
item('shirt', 'the beach shirt', 455.6, 1.3, 51.4, [[bx(.5, .6, .05), 0x1d1f24, 0, 0, 0], [bx(.12, .12, .056), 0xd8d6cc, .1, .1, 0], [bx(.1, .14, .056), 0xd8d6cc, -.12, -.1, 0], [bx(.7, .18, .05), 0x1d1f24, 0, .2, 0]]);
for (let i = 0; i < 8; i++) { const x = 972 + i * 14.5, z = 254 + Math.sin(i * 1.3) * 6, r = new THREE.Mesh(new THREE.TorusGeometry(1.5, .07, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffd45c })); r.position.set(x, groundAt(x, z) + 1.45, z); r.rotation.y = Math.PI / 2; r.visible = false; r.userData.noAO = true; scene.add(r); rings.push(r); }

// ------------------------------------------------------------- post processing
const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LOW ? 0 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }));
comp.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: .55, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: LOW ? 8 : 14 }); ao.blendIntensity = LOW ? .75 : .95; if (LOW) ao.updatePdMaterial({ samples: 8 }); { const f = ao.setSize.bind(ao), k = LOW || ULTRA ? .5 : .6; ao.setSize = (w, h) => f(Math.ceil(w * k), Math.ceil(h * k)); }
ao.setGBuffer(comp.renderTarget2.depthTexture); // reuse the main depth buffer instead of drawing the scene twice
comp.addPass(ao); const fx = new Fx(scene, LOW), marks = new Marks(scene, LOW); comp.addPass(new FxPass(fx, camera)); air = new AirPass(comp.renderTarget2.depthTexture, LOW); comp.addPass(air); const blurP = new BlurPass(comp.renderTarget2.depthTexture, LOW); comp.addPass(blurP); const sky3 = makeWeather(scene, LOW); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .16, .55, 1.0); if (LOW) { const f = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => f(w / 2, h / 2); } comp.addPass(bloom); comp.addPass(new OutputPass()); setTime(todWant = .5); // the game opens in the golden hour

const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT, spd: { value: 0 }, flash: { value: 0 }, car: { value: new THREE.Vector4(.5, .5, 0, 0) }, px: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float uT,spd,flash; uniform vec2 px; uniform vec4 car;
  float off(vec2 p){ return smoothstep(.92,1.22,length((p-car.xy)/max(car.zw,vec2(1e-4)))); }
  ${LOW ? '#define FX' : ''}
  float lm(vec2 p){return dot(texture2D(tDiffuse,p).rgb,vec3(.3,.59,.11));}
  void main(){ vec2 c=u-vec2(.5,.52); float r=length(c); vec3 k=texture2D(tDiffuse,u).rgb;
    vec3 b=(texture2D(tDiffuse,u+vec2(px.x,0.)).rgb+texture2D(tDiffuse,u-vec2(px.x,0.)).rgb+texture2D(tDiffuse,u+vec2(0.,px.y)).rgb+texture2D(tDiffuse,u-vec2(0.,px.y)).rgb)*.25; 
    #ifdef FX
    float nw=lm(u-px),ne=lm(u+vec2(px.x,-px.y)),sw=lm(u+vec2(-px.x,px.y)),se=lm(u+px),mm=lm(u); vec2 dr=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03,.008),im=1./(min(abs(dr.x),abs(dr.y))+rd); dr=clamp(dr*im,-8.,8.)*px;
    vec3 a1=.5*(texture2D(tDiffuse,u-dr/6.).rgb+texture2D(tDiffuse,u+dr/6.).rgb), a2=a1*.5+.25*(texture2D(tDiffuse,u-dr*.5).rgb+texture2D(tDiffuse,u+dr*.5).rgb); float l2=dot(a2,vec3(.3,.59,.11)); k=(l2<min(mm,min(min(nw,ne),min(sw,se)))||l2>max(mm,max(max(nw,ne),max(sw,se))))?a1:a2;
    k+=(k-b)*.2;
    #else
    k+=(k-b)*.35;
    #endif
    if(spd>.05){ float me=off(u); if(me>0.){ float w=spd*smoothstep(.3,.8,r)*.02, n=1.; vec3 s=k; for(int i=1;i<8;i++){ vec2 p=u-c*w*float(i)/4.; float a=off(p); s+=texture2D(tDiffuse,p).rgb*a; n+=a; } k=mix(k,s/n,me*smoothstep(.28,.45,r)); } } // the car itself always stays sharp
    float l=dot(k,vec3(.3,.59,.11)); k=clamp(k,0.,1.);
    k=mix(k,k*k*(3.-2.*k),.38);                                                      // print contrast
    l=dot(k,vec3(.3,.59,.11)); k=max(mix(vec3(l),k,mix(1.07,.95,smoothstep(.6,1.,l))),0.);   // colour drains out of the highlights, as film does
    k+=(1.-smoothstep(0.,.45,l))*vec3(-.004,.003,.004); k*=mix(vec3(1.),vec3(1.035,1.,.93),smoothstep(.3,.9,l)); // cool shadows, warm highlights
    k=k*.965+.012; k=min(k,k-max(k-.8,0.)*.32);                                      // soft black, highlights that never clip to paper white
    k*=1.-smoothstep(.45,1.05,r)*.26;
    k+=(fract(sin(dot(floor(u*vec2(1920.,1080.))+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5)-.5)*.034*(1.-l*.7); gl_FragColor=vec4(mix(k,vec3(1.),flash),1.); }`
}); comp.addPass(grade);
let q = 1; const PR = (w, h) => LOW ? Math.min(devicePixelRatio, 1.5) : ULTRA ? Math.min(Math.max(devicePixelRatio, 2160 / h), 3840 / w, 4) : Math.min(devicePixelRatio, 2); // ultra always draws about 3840x2160 and shrinks it to the window
function size() { const w = host.w || 1280, h = host.h || 720, p = PR(w, h) * q; renderer.setPixelRatio(p); renderer.setSize(w, h); comp.setPixelRatio(p); comp.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); grade.uniforms.px.value.set(1 / (w * p), 1 / (h * p)); }
if (LOW) q = Math.min(1, Math.sqrt(1.15e6 / (host.w * host.h || 1e6)) / Math.min(devicePixelRatio, 1.5)); const Q0 = q, QX = LOW ? q : ULTRA || devicePixelRatio > 1.7 ? 1 : devicePixelRatio > 1.2 ? 1.25 : 1.5; if (!LOW && !ULTRA && /RTX|RX [679]\d\d\d|Apple M\d/.test(gpu)) q = Math.min(QX, 1.25); // same pixel budget on any screen; spare speed goes into a sharper picture
host.resize = size; size();
// soft puffs: tyre smoke and sand
const smoke = fx.mesh, puff = (x, y, z) => fx.emit('dust', x, y, z, 0, .5, 0);
function puffStep(dt) { bounce.value.copy(sun.color).multiplyScalar(sun.intensity * .21 * (1 - storm * .5)); fx.step(dt, groundAt); fx.U.sun.value.copy(sunDir); fx.U.sc.value.copy(sun.color).multiplyScalar(sun.intensity * .34); fx.U.amb.value.copy(skyU.hor.value).multiplyScalar(.75).lerp(skyU.top.value, .4); }

// ------------------------------------------------------------- input
const key = {}, hit = {}, joy = { x: 0, y: 0 }, touch = matchMedia('(pointer:coarse)').matches; let locked = false, drag = null, on = false, camYaw = 0, camP = .12, lookT = 0;
host.listen(window, 'keydown', e => { if (!on) return; if (!e.repeat) hit[e.code] = 1; key[e.code] = 1; if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); });
host.listen(window, 'keyup', e => { key[e.code] = 0; }); host.listen(window, 'blur', () => { for (const k in key) key[k] = 0; });
const look = (x, y) => { camYaw -= x; camP = clamp(camP + y, -.45, 1.1); lookT = 1.6; }, cv = renderer.domElement;
const grab = () => { if (touch) return; try { cv.requestPointerLock()?.catch?.(() => {}); } catch { /* dragging still looks around */ } };
host.listen(document, 'pointerlockchange', () => { locked = host.shadow.pointerLockElement === cv; });
host.listen(window, 'mousemove', e => { if (locked) look(e.movementX * .0024, e.movementY * .0021); });
cv.addEventListener('pointerdown', e => { if (!on) return; if (e.pointerType === 'mouse' && !locked) grab(); drag = [e.pointerId, e.clientX, e.clientY]; });
host.listen(window, 'pointermove', e => { if (drag && drag[0] === e.pointerId && !locked) { look((e.clientX - drag[1]) * .005, (e.clientY - drag[2]) * .004); drag = [e.pointerId, e.clientX, e.clientY]; } });
host.listen(window, 'pointerup', e => { if (drag?.[0] === e.pointerId) drag = null; });
if (touch) {
  host.app.classList.add('touch'); const s = $('stick'), n = s.firstElementChild;
  const mv = e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = Math.max(1, Math.hypot(x, y)); joy.x = x / l; joy.y = -y / l; n.style.transform = `translate(${joy.x * 34}px,${-joy.y * 34}px)`; };
  s.onpointerdown = e => { s.setPointerCapture(e.pointerId); mv(e); }; s.onpointermove = e => { if (s.hasPointerCapture(e.pointerId)) mv(e); }; s.onpointerup = s.onpointercancel = () => { joy.x = joy.y = 0; n.style.transform = ''; };
  $('act').onpointerdown = () => { hit.KeyE = 1; };
}
const axis = () => ({ x: clamp((key.KeyD || key.ArrowRight ? 1 : 0) - (key.KeyA || key.ArrowLeft ? 1 : 0) + joy.x, -1, 1), y: clamp((key.KeyW || key.ArrowUp ? 1 : 0) - (key.KeyS || key.ArrowDown ? 1 : 0) + joy.y, -1, 1) });

// ------------------------------------------------------------- sound (effects are synthesised, songs are in music/)
let A, radio = true; const dj = new Radio(); // the songs load while the game does
const snd = {}, mid = n => 440 * 2 ** ((n - 69) / 12);
function audio() {
  try {
    A = new AudioContext(); host.audio = A; const out = A.createGain(), cp = A.createDynamicsCompressor(); out.gain.value = .62; cp.threshold.value = -7; cp.ratio.value = 14; cp.knee.value = 5; cp.attack.value = .004; cp.release.value = .14; out.connect(cp).connect(A.destination); snd.out = out;
    const len = A.sampleRate * 2, nb = snd.nb = A.createBuffer(1, len, A.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const nz = (f, t = 'lowpass') => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = nb; s.loop = true; b.type = t; b.frequency.value = f; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return g.gain; };
    snd.sea = nz(520); snd.wind = nz(300);
    const body = A.createGain(), warm = A.createBiquadFilter(), echo = A.createConvolver(); warm.type = 'lowshelf'; warm.frequency.value = 110; warm.gain.value = 2.5; body.connect(warm).connect(out); echo.buffer = street(A); snd.wet = A.createGain(); snd.wet.gain.value = 0; body.connect(snd.wet).connect(echo).connect(out); snd.fx = new Sfx(A, body);
    snd.eng = {}; for (const k of ['moto', 'van', 'super', 'v8']) snd.eng[k] = new Engine(A, body, k);
    snd.pan = A.createStereoPanner(); snd.pan.connect(out); snd.by = { van: new Engine(A, snd.pan, 'van', false), super: new Engine(A, snd.pan, 'super', false) };
    snd.club = A.createGain(); snd.club.gain.value = 0; snd.clubF = A.createBiquadFilter(); snd.clubF.frequency.value = 300; snd.club.connect(snd.clubF).connect(out);
    snd.rg = A.createGain(); snd.rg.gain.value = 0; const rf = snd.rf = A.createBiquadFilter(); rf.frequency.value = 9000; snd.rg.connect(rf).connect(out); snd.mix = A.createGain(); const sub = A.createBiquadFilter(), mud = A.createBiquadFilter(); sub.type = 'lowshelf'; sub.frequency.value = 88; sub.gain.value = 5; mud.type = 'peaking'; mud.frequency.value = 310; mud.Q.value = .8; mud.gain.value = -2.5; snd.mix.connect(sub).connect(mud).connect(snd.rg); snd.mix.connect(snd.club); dj.start(A, snd.mix);
  } catch { A = null; }
}
const tone = (f, t = .12, v = .12, type = 'sine', when = 0, dst) => { if (!A) return; const s = A.currentTime + Math.max(0, when), o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + .01); g.gain.exponentialRampToValueAtTime(.0008, s + t); o.connect(g).connect(dst || snd.out); o.start(s); o.stop(s + t + .05); };
const thud = (v, f = 500) => { if (!A) return; const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = snd.nb; b.frequency.value = f; g.gain.setValueAtTime(v, A.currentTime); g.gain.exponentialRampToValueAtTime(.001, A.currentTime + .12); s.connect(b).connect(g).connect(snd.out); s.start(0, Math.random()); s.stop(A.currentTime + .14); };
const thump = v => { if (!A) return; const n = A.currentTime, o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(92, n); o.frequency.exponentialRampToValueAtTime(36, n + .16); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(v, n + .008); g.gain.exponentialRampToValueAtTime(.001, n + .24); o.connect(g).connect(snd.out); o.start(n); o.stop(n + .26); }; // a gear going home
const pop = () => { for (let i = 0; i < 3; i++) setTimeout(() => thud(.16 + Math.random() * .16, 1500), 60 + i * 70 + Math.random() * 50); };
const side = (x, z) => { const e = camera.matrixWorld.elements, dx = x - e[12], dz = z - e[14], l = Math.hypot(dx, dz) || 1; return (dx * e[0] + dz * e[2]) / l; };
const chime = () => [659, 880, 1175].forEach((f, i) => tone(f, .35, .1, 'triangle', i * .08));

// ------------------------------------------------------------- game state
const P = { x: SPOTS.start[0], z: SPOTS.start[1], y: groundAt(...SPOTS.start), vy: 0, yaw: Math.PI + .02, v: 0, st: 1, step: 0 };
const C = { x: SPOTS.van[0], z: SPOTS.van[1], yaw: 0, v: 0, lat: 0, st: 0, y: 0, pit: 0, rol: 0, run: 0, pv: 0, ac: 0, bx: 0, bxv: 0, bz: 0, bzv: 0, by: 0, byv: 0, slip: 0, lock: 0 };
const Bk = { x: SPOTS.bike[0], z: SPOTS.bike[1], yaw: 1.5, v: 0, ph: 0, st: 0 }, Tg = { x: SPOTS.tiger[0], z: SPOTS.tiger[1], yaw: 0, v: 0, t: 0, go: 0, w: 0 };
let danced = 0, mode = 'foot', stage = 1, job = false, ring = 0, camD = 3, camTY = 0, sitT = 0, farView = 0, snap = false, shake = 0, clock = 13 * 60 + 2;
const inside = (x, z) => INSIDE.findIndex(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]);
const O = ['', 'Get into any car you like', 'Drive to Pelican Mart', 'Pick up beach supplies', 'Pay at the counter', 'Get back behind the wheel', 'Drive to Coral Key Beach', 'Set up the umbrella', 'Ride the beach cruiser through the rings', 'Take a photo of the tiger', 'Lie back and watch the sunset', 'Head to Coral Club for the night'];
const MSG = { 3: ['Pelican Mart', 'Sunscreen, cold drinks, snacks and a shirt'], 5: ['Stocked up', 'Nice shirt. Next stop, the beach'], 7: ['Coral Key Beach', 'Your spot is marked on the sand'], 8: ['Shade sorted', 'There is a beach cruiser waiting for you'], 9: ['Smooth riding', 'Is that a tiger?'], 10: ['One for the fridge', 'Your lounger is ready'] };
let toastId; const toast = (t, s = '') => { const e = $('toast'), b = document.createElement('b'), i = document.createElement('span'); b.textContent = t; i.textContent = s; e.replaceChildren(b, i); e.className = 'on'; clearTimeout(toastId); toastId = setTimeout(() => { e.className = ''; }, 3600); };
const obj = () => { if (!job) { $('obj').textContent = 'Free roam'; return; } let t = O[stage]; if (stage === 11 && danced) t = ''; if (stage === 3) t += ` · ${GOODS.filter(k => items[k].got).length} of 4`; if (stage === 8) t += ` · ${ring} of ${rings.length}`; $('obj').textContent = t; };
const next = () => { stage++; if (stage === 3 && GOODS.every(j => items[j].got)) stage = 4; if (stage === 8) ring = 0; obj(); chime(); if (MSG[stage]) toast(...MSG[stage]); };
const toggleJob = () => { job = !job; obj(); chime(); if (job) toast('Beach day', O[stage]); else toast('Free roam', 'Go anywhere, drive anything'); };
const target = () => { // [x, z, marker radius]
  if (!job) return null;
  switch (stage) {
    case 1: case 5: return mode === 'van' ? null : [C.x, C.z, 0]; case 2: return [...SPOTS.shopPark, 3];
    case 3: { const k = GOODS.find(j => !items[j].got); return k ? [items[k].x, items[k].z, 0] : null; } case 4: return [...SPOTS.pay, .6]; case 6: return [...SPOTS.beachPark, 3.2]; case 7: return [...SPOTS.umbrella, 1];
    case 8: return mode === 'bike' ? [rings[ring].position.x, rings[ring].position.z, 0] : [Bk.x, Bk.z, .9]; case 9: return [Tg.x, Tg.z, 0]; case 10: return mode === 'sit' ? null : [...SPOTS.chair, 0]; case 11: return mode === 'dance' || danced ? null : [...SPOTS.club, 0];
  } return null;
};
function checkpoint(n) { // jump straight to a point in the day
  enter(rides[0]); mode = 'foot'; job = true; stage = Math.max(1, n); ring = 0; todWant = 0; setTime(0); for (const k in items) { items[k].got = n > 3; items[k].g.visible = !items[k].got; } world.umbrella.visible = n > 7; me.wear(n > 4);
  const p = n === 0 ? SPOTS.bed : n === 1 ? [5.2, -16.5] : n < 3 ? [16, -10] : n < 6 ? [449, 37] : n === 6 ? [447, 28] : [962, 256]; Object.assign(P, { x: p[0], z: p[1], y: groundAt(...p, 2), vy: 0, v: 0, yaw: n < 7 ? 0 : .4 }); camYaw = P.yaw;
  Object.assign(C, n < 3 ? { x: SPOTS.van[0], z: SPOTS.van[1], yaw: 0 } : n < 7 ? { x: 449, z: 31, yaw: 0 } : { x: 956, z: 228, yaw: .2 }, { v: 0 }); C.y = groundAt(C.x, C.z, 2); if (n === 2 || n === 6) { mode = 'van'; camYaw = C.yaw; } obj();
}

// ------------------------------------------------------------- movement
function push(p, r, y, h = 1.6) {
  let bump = 0;
  for (const c of colliders) {
    if (p.x < c.x0 - r || p.x > c.x1 + r || p.z < c.z0 - r || p.z > c.z1 + r || c.y1 < y + .42 || c.y0 > y + h) continue;
    const dx = p.x - clamp(p.x, c.x0, c.x1), dz = p.z - clamp(p.z, c.z0, c.z1), d = Math.hypot(dx, dz); if (d >= r) continue; bump = 1;
    if (d < 1e-4) { const o = [[p.x - c.x0, -1, 0], [c.x1 - p.x, 1, 0], [p.z - c.z0, 0, -1], [c.z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += o[1] * (o[0] + r); p.z += o[2] * (o[0] + r); } else { p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
  } return bump;
}
// the tunnels: walls inside, and no way round the outside
const tunnel = p => p.x < TUN[0][1] || p.x > TUN[1][0];
function bounds(p, w) {
  if (p.x > TUN[0][1] + 2 && p.x < TUN[1][0] - 2) return 0; const l = Math.hypot(1, roadSlope(p.x)), o = (p.z - roadZ(p.x)) / l, m = HW + .75 - w;
  if (Math.abs(o) > HW + 1.4) { p.x = clamp(p.x, TUN[0][1] + 2, TUN[1][0] - 2); return 1; } if (Math.abs(o) <= m) return 0; p.z = roadZ(p.x) + Math.sign(o) * m * l; return .3;
}
function wrap(p) { const k = p.x > LOOP.e ? -1 : p.x < LOOP.w ? 1 : 0; p.x += k * LOOP.dx; p.z += k * LOOP.dz; return k; } // round the loop
const gap = (from, to, dir) => { let e = (to - from) * dir; while (e < 0) e += LOOP.dx; while (e >= LOOP.dx) e -= LOOP.dx; return e; }; // distance along the loop
const rail = (p, w) => { if (p.x < 612 || p.x > 752 || roadDist(p.x, p.z) > HW + 2) return 0; const l = Math.hypot(1, roadSlope(p.x)), o = (p.z - roadZ(p.x)) / l, m = HW - w; if (Math.abs(o) <= m) return 0; p.z = roadZ(p.x) + Math.sign(o) * m * l; return 1; };
let stroll = 2.15; function foot(dt) {
  const a = axis(), m = Math.min(1, Math.hypot(a.x, a.y)), swim = terrain(P.x, P.z) < SEA - 1.05 && P.y < SEA, run = (key.ShiftLeft || key.ShiftRight || touch && m > .95 && inside(P.x, P.z) < 0) && P.st > .02;
  P.v = damp(P.v, m * (swim ? 2.4 : run ? 7.2 : inside(P.x, P.z) >= 0 ? 1.75 : stroll), m > .05 ? run ? 7 : 11 : 13, dt); P.st = clamp(P.st + (run && m ? -dt * .035 : dt * .16));
  if (m > .05) { const d = Math.atan2(a.y * Math.sin(camYaw) - a.x * Math.cos(camYaw), a.y * Math.cos(camYaw) + a.x * Math.sin(camYaw)); P.yaw += angD(P.yaw, d) * (1 - Math.exp(-dt * 13)); }
  P.x += Math.sin(P.yaw) * P.v * dt; P.z += Math.cos(P.yaw) * P.v * dt; push(P, .27, P.y); world.smash.block(P, .26, P.y); rail(P, .5); bounds(P, .4);
  for (const r of rides) { const o = r === ride ? C : r; if (Math.abs(P.x - o.x) > 4 || Math.abs(P.z - o.z) > 4) continue; const H = r.sp.r + (r.sp.moto ? .5 : 1.1), W = r.sp.moto ? .55 : 1.2, s = Math.sin(o.yaw), c = Math.cos(o.yaw), dx = P.x - o.x, dz = P.z - o.z; let l = dx * s + dz * c, w = dx * c - dz * s; if (Math.abs(l) < H && Math.abs(w) < W) { if (Math.abs(w) / W > Math.abs(l) / H) w = Math.sign(w) * W; else l = Math.sign(l) * H; P.x = o.x + l * s + w * c; P.z = o.z + l * c - w * s; } }
  P.z = clamp(P.z, -200, 440); wrap(P);
  const g = groundAt(P.x, P.z, P.y), fl = swim ? SEA - 1.25 : g; if (hit.Space && P.y <= fl + .03 && !swim) P.vy = 4.3; P.vy -= 12 * dt; P.y += P.vy * dt;
  if (P.y <= fl) { P.y = P.y < fl - .02 ? damp(P.y, fl, 22, dt) : fl; P.vy = Math.max(0, P.vy); } else if (P.y - fl < .3 && P.vy <= 0) { P.y = damp(P.y, fl, 14, dt); P.vy = 0; }
  if (swim) { me.swim(uT.value * 3.8); P.y = damp(P.y, SEA - 1.25, 4, dt); } else { me.walk(dt, P.v); if (me.strike && P.v > .5 && P.y - g < .1) thud(run ? .07 : .035, isBeach(P.x, P.z) ? 380 : 900); }
  me.root.position.set(P.x, P.y, P.z); me.root.rotation.set(0, P.yaw, 0); me.hairStep(dt, P.v, P.vy);
}
// how hard a tyre pulls sideways for a given slip angle: bites, peaks, then lets go gently
const bite = x => Math.sin(1.5 * Math.atan(8.5 * x));
const waterAt = (x, z) => SEA - groundAt(x, z), mass = T => T.moto ? .3 : T.kind === 'van' ? 1.7 : T.kind === 'super' ? 1.15 : 1.35;
const toWorld = o => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [s * o.v - c * (o.lat || 0), c * o.v + s * (o.lat || 0)]; };
const setVel = (vx, vz) => { const s = Math.sin(C.yaw), c = Math.cos(C.yaw); C.v = vx * s + vz * c; C.lat = vz * s - vx * c; };
const loose = []; // cars that have been knocked out of their lane
function knock(car, o, vx, vz, w) { if (!o.kn) { o.kn = { vx: 0, vz: 0, w: 0, t: 0 }; loose.push([car, o]); } o.kn.vx += vx; o.kn.vz += vz; o.kn.w = clamp(o.kn.w + w, -4, 4); o.kn.t = 0; }
function crash(x, y, z, k, vx, vz) { // sparks, glass and dust where metal meets something
  shake = Math.max(shake, .25 + k * .5); snd.fx?.crash(k, side(x, z)); for (let i = 0; i < 26 * k; i++) fx.emit('spark', x, y, z, vx * .5, 1.5, vz * .5); for (let i = 0; i < 22 * k; i++) fx.emit('glass', x, y + .2, z, vx * .5, 2, vz * .5); for (let i = 0; i < 5 * k; i++) fx.emit('dust', x, y - .2, z, vx * .2, .5, vz * .2, .8, .6);
}
// positions are worked out once per frame, and only for what can be seen
scene.matrixWorldAutoUpdate = false;
function place(o, f) { if (!o.visible && !o.isBone) { o.stale = 1; return; } // bones are marked hidden so the draw passes skip them; their positions still count
  if (o.matrixAutoUpdate) o.updateMatrix(); if (o.stale) { f = 1; o.stale = 0; } if (o.matrixWorldNeedsUpdate || f) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); o.matrixWorldNeedsUpdate = false; f = 1; } if (o.isSkinnedMesh && o.bindMode === 'attached') o.bindMatrixInverse.copy(o.matrixWorld).invert(); const c = o.children; for (let i = 0; i < c.length; i++) place(c[i], f); }
// Cars past a few metres: one draw per model for the whole street. Shadows and the car's mirror image use simple stand-ins from 14 m on.
const fleet = new Fleet(scene, .10, 200, false), standN = new Fleet(scene, .06, 90, true), standF = new Fleet(scene, .10, 200, true), swapped = [], wasV = []; standN.g.visible = standF.g.visible = false;
function fleetStep() {
  const e = camera.matrixWorld.elements; fleet.begin(); standN.begin(); standF.begin(); swapped.length = 0;
  const one = k => { if (!k.visible || !k.tint) return; const dx = k.position.x - e[12], dz = k.position.z - e[14], d = Math.hypot(dx, dz); if (k.lod > 2 && -dx * e[8] - dz * e[10] > -6) fleet.add(k); if (k !== van && d > (LOW ? 7 : 14)) { if (d < 45) standN.add(k); else if (d < 240) standF.add(k); swapped.push(k); } };
  for (const c of traffic) one(c.car); for (const c of rides) one(c.car); fleet.end(); standN.end(); standF.end();
}
function stand(on) { fleet.g.visible = !on; standN.g.visible = standF.g.visible = on; for (let i = 0; i < swapped.length; i++) { if (on) wasV[i] = swapped[i].visible; swapped[i].visible = on ? false : wasV[i]; } for (const [o, , near] of veg) if (near) o.geometry = o.userData.lods[on ? 1 : 0]; }
{ const sm = renderer.shadowMap, draw = sm.render; let inside = false; sm.render = (l, sc, c) => { if (!sm.enabled || !sm.autoUpdate && !sm.needsUpdate || !l.length || inside || sc !== scene) return draw.call(sm, l, sc, c); inside = true; stand(true); draw.call(sm, l, sc, c); stand(false); inside = false; }; }
function looseStep(dt) {
  for (let i = loose.length; i--;) { const [k, o] = loose[i], q = o.kn, p = k.position, sp = Math.hypot(q.vx, q.vz); q.t += dt; const f = Math.max(0, 1 - 7.5 * dt / Math.max(sp, .01)); q.vx *= f; q.vz *= f; q.w *= Math.exp(-dt * 1.7); p.x += q.vx * dt; p.z += q.vz * dt; k.rotation.y += q.w * dt * Math.min(1, sp * .5);
    for (const e of [1.4, -1.4]) { const s = Math.sin(k.rotation.y), c = Math.cos(k.rotation.y), t = { x: p.x + s * e, z: p.z + c * e }, x = t.x, z = t.z; if (push(t, .95, p.y, 1.6)) { const dx = t.x - x, dz = t.z - z, l = Math.hypot(dx, dz) || 1, vn = (q.vx * dx + q.vz * dz) / l; p.x += dx; p.z += dz; if (vn < 0) { q.vx -= dx / l * vn * 1.3; q.vz -= dz / l * vn * 1.3; } } }
    p.y = damp(p.y, groundAt(p.x, p.z, p.y + .5), 14, dt); k.rotation.z = damp(k.rotation.z, clamp(sp * .012 * Math.sign(q.w || 1), -.12, .12), 6, dt); if (sp > 4 && rnd() < dt * 26) fx.emit('smoke', p.x + rr(-1, 1), p.y + .1, p.z + rr(-1, 1), q.vx * .2, .2, q.vz * .2, .8, .6); o.x = p.x; o.z = p.z; if (o.y !== undefined) o.y = p.y; if (o.yaw !== undefined) o.yaw = k.rotation.y;
    if (sp < .1 && q.t > 1.2) { if (!o.dir) { loose.splice(i, 1); o.kn = null; } else if (q.t > 14 && Math.hypot(p.x - C.x, p.z - C.z) > 230) { loose.splice(i, 1); o.kn = null; o.v = 6; k.rotation.z = 0; } } }
}
const boxes = {}; let shift = null, surge = 0; // the gearbox of the car in use
const boxOf = T => boxes[T.snd || T.kind] ??= new Box(T.snd || T.kind);
function drive(dt) {
  const a = axis(), hb = key.Space, T = spec, bx = boxOf(T); C.th = damp(C.th || 0, a.y, a.y * (C.th || 0) < 0 ? 30 : 16, dt); if (Math.abs(C.th) < .03 && !a.y) C.th = 0; a.y = C.th;
  { const ev = bx.step(dt, C.v, C.v < -.3 ? Math.max(0, -a.y) : Math.max(0, a.y), hb); if (ev) shift = ev; } const pull = bx.pull, sup = T.kind === 'super', sand = isBeach(C.x, C.z) && !(C.x > 700 && groundAt(C.x, C.z) > .4 && C.z > 224 && C.z < 262 && C.x > 1174 && C.x < 1236), paved = C.x > 984 && C.x < 1473 && C.z > 102 && C.z < 133.2 || inMetro(C.x), rough = !sand && !paved && roadDist(C.x, C.z) > HW + 1 && Math.abs(C.x - ACCESS) > 6 && !inLot(C.x, C.z) && !(C.x > 410 && C.x < 495 && C.z > 0), deep = waterAt(C.x, C.z), wet = deep > .04;
  let top = sand ? T.sand || (sup ? 38 : 24) : rough ? T.rough || (sup ? 38 : 24) : T.top; if (wet) top = Math.min(top, lerp(30, 9, clamp(deep / .7)));
  const s0 = Math.sin(C.yaw), c0 = Math.cos(C.yaw), ox = C.x, oz = C.z; let rs = 0, fs = 0, spin = 0;
  if (T.moto) {
    const f = a.y > 0 ? (C.v < 0 ? T.brake : T.acc * pull * (1 - clamp(C.v / top))) : a.y < 0 ? (C.v > .5 ? -T.brake : -4 * (1 - clamp(-C.v / 7))) : 0; C.v += f * dt * Math.abs(a.y); if (C.v > top) C.v = damp(C.v, top, 1.6, dt); C.v -= C.v * (a.y ? .02 : .32) * dt; if (hb) C.v = damp(C.v, 0, 1.6, dt); if (!a.y && Math.abs(C.v) < .15) C.v = 0;
    C.st = damp(C.st, -a.x * lerp(...T.steer, ss(2, 28, Math.abs(C.v))), 10, dt); const tr = C.v * Math.tan(C.st) / T.wb * (hb ? 1.7 : 1); C.yaw += tr * dt; C.lat = damp(C.lat, tr * C.v * (hb ? .22 : .03), hb ? 3 : 7, dt); C.x += (s0 * C.v - c0 * C.lat) * dt; C.z += (c0 * C.v + s0 * C.lat) * dt; C.al = 0; rs = Math.abs(C.lat);
  } else {
    // two tyres, one in front and one behind: grip, weight and power decide where the car goes
    const n = 5, h = dt / n, A = T.ax, B = T.wb - T.ax, mu = (sand ? .74 : rough ? .78 : lerp(1, .8, storm)) * (sup ? 1.32 : 1.02) * (wet ? .8 : 1), I = T.wb * T.wb * .27, thr = a.y > 0 && C.v > -1 ? a.y : 0, brk = a.y < 0 && C.v > .6 ? -a.y : a.y > 0 && C.v < -1 ? -1 : 0, rev = a.y < 0 && C.v <= .6 ? -a.y : 0; let ayS = 0;
    for (let i = 0; i < n; i++) {
      const v = C.v, av = Math.abs(v), slide = Math.atan2(C.lat, Math.max(av, 3)), lim = lerp(T.steer[0], sup ? .13 : T.steer[1] + .03, ss(2, sup ? 44 : 32, av) ** .55), want = clamp(-a.x * lim - (v > 4 ? slide * .72 : 0), -.68, .68); C.st = damp(C.st, want, 13, h);
      const cs = Math.cos(C.st), sn = Math.sin(C.st), lf = C.lat - C.yr * A, lr = C.lat + C.yr * B, vs = Math.max(av, 1.2), af = Math.atan2(lf * cs + v * sn, vs), ar = Math.atan2(lr, vs), power = thr * T.acc * (sand || rough ? .82 : 1) * (1 - clamp(v / top)) ** (sup ? .75 : 1), kick = thr * (1 - ss(12, sup ? 40 : 20, av)) * (sup ? 1 : .45);
      const gr = hb ? .42 : 1 - (.16 + .3 * Math.min(1, Math.abs(a.x) * 1.4)) * kick, Ff = -mu * 4.9 * 1.04 * bite(af), Fr = -mu * 4.9 * gr * bite(ar), ar2 = Ff * cs + Fr; let fw = power - brk * Math.min(T.brake, mu * 14) * (v > 0 ? 1 : 1) - rev * 5 * (1 - clamp(-v / 9)) + Ff * sn - (hb ? mu * 5.2 * Math.sign(v) * Math.min(1, av) : 0) - v * (a.y ? .012 : .16) - v * av * (sand || rough ? .0011 : .0005) - (wet ? v * deep * 1.5 : 0); if (v > top) fw -= (v - top) * 1.4;
      C.v += (fw - C.lat * C.yr) * h; C.lat += (ar2 + v * C.yr) * h; C.yr += (-Ff * cs * A + Fr * B) / I * h; C.yr -= C.yr * 1.1 * h; if (Math.abs(slide) > .6) C.yr -= Math.sign(slide) * (Math.abs(slide) - .6) * 16 * h; { const k = 1 - Math.exp(-h * (hb ? .35 : 1 + (1 - Math.abs(a.x)) * 1.5)), g2 = Math.atan2(C.lat, C.v), m2 = Math.hypot(C.v, C.lat); if (C.v > 3) { C.v = m2 * Math.cos(g2 * (1 - k)); C.lat = m2 * Math.sin(g2 * (1 - k)); } } // never quite spins out
      const slow = 1 - ss(1, 4.5, av); if (slow > 0) { C.yr = damp(C.yr, v * Math.tan(C.st) / T.wb, 30 * slow, h); C.lat = damp(C.lat, 0, 16 * slow, h); }
      C.yaw += C.yr * h; const s = Math.sin(C.yaw), c = Math.cos(C.yaw); C.x += (s * C.v - c * C.lat) * h; C.z += (c * C.v + s * C.lat) * h; ayS += ar2 / n; rs = Math.max(rs, Math.abs(lr)); fs = Math.max(fs, Math.abs(lf * cs + v * sn)); spin = kick;
    }
    if (!a.y && Math.abs(C.v) < .2) C.v = 0; C.al = damp(C.al || 0, ayS, 9, dt);
  }
  C.lock = hb && Math.abs(C.v) > 1; C.slip = !T.moto && a.y > 0 && C.v > -1 ? spin * (sup ? 1 : .4) * (sand || rough ? 14 : 9) * (1 - ss(6, 26, C.v)) : 0; C.rs = rs;
  const s = Math.sin(C.yaw), c = Math.cos(C.yaw), spd = Math.hypot(C.v, C.lat), [vx, vz] = toWorld(C);
  // ---- what the tyres throw up
  const W = T.moto ? [[0, -T.ax]] : [[.78, -T.ax], [-.78, -T.ax], [.78, T.wb - T.ax], [-.78, T.wb - T.ax]], slipK = clamp((rs - 1.7) / 5) * .9 + (C.lock ? .5 * ss(3, 12, spd) : 0) + clamp(C.slip / 9) * .8, hit1 = (r) => { const n = r * dt; return Math.floor(n) + (rnd() < n % 1 ? 1 : 0); };
  W.forEach(([o, l], i) => {
    const x = C.x + s * l + c * o, z = C.z + c * l - s * o, y = groundAt(x, z, C.y + .5), rear = i < 2, out = Math.sign(o || rnd() - .5);
    if (deep > .03 && spd > 1.5) { // the front tyres cut the water open: it leaves as sheets, low and wide, tears and falls back as drops
      const k = clamp(spd / 20), dp = clamp(deep / .16, .35, 1), q = LOW ? .45 : 1, up = rr(.05, .15) * (.6 + dp * .6);
      if (!rear) { for (let j = hit1(46 * k * dp * q); j--;) { const b = rnd(), o2 = rr(.18, .50), f2 = rr(.40, .72); fx.emit('sheet', x + s * rr(-.1, .3) + c * out * .16, SEA + .03 + rnd() * .1, z + c * rr(-.1, .3) - s * out * .16, vx * f2 + c * out * spd * o2, .5 + spd * (up + b * b * .13), vz * f2 - s * out * spd * o2, .55 + k * .85); } for (let j = hit1(420 * k * dp * q); j--;) { const o2 = rr(.12, .72); fx.emit('drop', x + c * out * .2, SEA + .08, z - s * out * .2, vx * rr(.3, .8) + c * out * spd * o2, spd * (.05 + .36 * rnd() * rnd() + .06 * rnd()), vz * rr(.3, .8) - s * out * spd * o2); } }
      else { for (let j = hit1(11 * k * dp * q); j--;) fx.emit('sheet', x - s * .3, SEA + .05, z - c * .3, vx * rr(.3, .6) + c * out * spd * rr(-.05, .2), spd * rr(.04, .17), vz * rr(.3, .6) - s * out * spd * rr(-.05, .2), .5 + k * .7); for (let j = hit1(190 * k * q); j--;) fx.emit('drop', x - s * .3, SEA + .1, z - c * .3, vx * rr(.1, .6), spd * (.04 + .20 * rnd() * rnd()), vz * rr(.1, .6)); marks.lay('f' + i, x, SEA + .03, z, clamp(spd / 9) * .75, [.9, .97, .98], .62); }
      for (let j = hit1(16 * k * q); j--;) fx.emit('mist', x + c * out * .5, SEA + .3, z - s * out * .5, vx * .4 + c * out * 2.5 * k, 1.2 * k, vz * .4 - s * out * 2.5 * k, .8 + k * .8); if (rnd() < dt * 40) { const f = rr(-2.1, 2.1), e = out * 1.0; fx.emit('foam', C.x + s * f + c * e, SEA + .04, C.z + c * f - s * e, vx * .7 + c * out, .8, vz * .7 - s * out, .9); } } else if (marks.last['f' + i]) marks.last['f' + i] = null; if (deep > .03 && spd > 1.5) ;
    else if (sand) { // grains leave the tread in a low fan, the fine dust hangs behind
      const k = clamp(spd / 24) * (rear ? 1 : .45) + clamp(C.slip / 12) * (rear ? .7 : 0) + (rear ? slipK * .5 : 0), q = LOW ? .5 : 1; if (spd > 1.5 || C.slip) { for (let j = hit1(42 * k * q); j--;) fx.emit('roost', x - s * .32 + c * out * .1, y + .05, z - c * .32 - s * out * .1, vx * .30 - s * C.slip * .5 + c * out * rr(-.3, 2.4) * k, .3 + rr(.4, 2.6) * k, vz * .30 - c * C.slip * .5 - s * out * rr(-.3, 2.4) * k, .75 + k * .6); for (let j = hit1(22 * k * q); j--;) fx.emit('sand', x - s * .6 + c * out * .15, y + .12, z - c * .6 - s * out * .15, vx * .16 - s * C.slip * .3 + c * out * 1.6 * k, .4 + 1.0 * k, vz * .16 - c * C.slip * .3 - s * out * 1.6 * k, .7 + k * .6); for (let j = hit1(170 * k * q); j--;) fx.emit('grain', x - s * .3, y + .06, z - c * .3, vx * .3 - s * 3 * k, 1.5 + 4.5 * k, vz * .3 - c * 3 * k); } marks.lay(i, x, y, z, clamp(spd * .12) * .72, [.24, .175, .11], .17); }
    else if (rough) { const k = clamp(spd / 26) * .6 + (rear ? slipK * .8 : slipK * .2); for (let j = hit1(26 * k); j--;) fx.emit('dirt', x, y + .1, z, vx * .2, .7 + k, vz * .2, .8 + k * .5); for (let j = hit1(70 * k); j--;) fx.emit('clod', x, y + .08, z, vx * .3 - s * 3, 2 + 4 * k, vz * .3 - c * 3); marks.lay(i, x, y, z, clamp((slipK - .1) * 1.4) * .5, [.12, .09, .05], .13); }
    else { const k = rear ? slipK : clamp((fs - 3) / 6) * .5; if (k > .08) for (let j = hit1(80 * Math.min(1.4, k)); j--;) fx.emit('smoke', x, y + .1, z, vx * .28 + c * out * .5, .25, vz * .28 - s * out * .5, .8 + k * .7, Math.min(1.1, .45 + k * .7)); marks.lay(i, x, y, z, clamp((k - .1) * 1.5) * .72, [.02, .02, .022], rear ? .15 : .12); }
  });
  C.sq = sand || rough || deep > .03 ? 0 : clamp(slipK * 1.1 + clamp((fs - 3.4) / 6) * .5) * ss(1, 5, spd + (C.slip || 0)); C.soft = sand || rough; C.scr = damp(C.scr || 0, 0, 14, dt);
  // ---- things in the way
  const cost = world.smash.car(C, T.r * 1.45, T.moto); if (cost) { C.v -= Math.sign(C.v) * Math.min(Math.abs(C.v) * .5, cost); shake = Math.max(shake, clamp(cost * .12, 0, .35)); }
  let b = 0; const X0 = C.x, Z0 = C.z;
  for (const o of [T.r, 0, -T.r]) { const p = { x: C.x + s * o, z: C.z + c * o }, x = p.x, z = p.z; if (push(p, T.moto ? .42 : 1.0, C.y, 1.9)) b = 1; if (rail(p, T.moto ? .6 : 1.25)) b = b || .3; { const q = bounds(p, T.moto ? .6 : 1.15); if (q) b = Math.max(b, q); } C.x += p.x - x; C.z += p.z - z; const tw = clamp(((p.x - x) * c - (p.z - z) * s) * o * .06, -.05, .05); C.yaw += tw; C.yr = (C.yr || 0) + tw * 6; }
  if (b) { const dx = C.x - X0, dz = C.z - Z0, l = Math.hypot(dx, dz); if (l > 1e-5) { const [wx, wz] = toWorld(C), vn = (wx * dx + wz * dz) / l; if (vn < 0) { if (spd > 5) C.scr = Math.max(C.scr, clamp(spd / 26)); const j = -vn * 1.22, tx = wx + dx / l * j, tz = wz + dz / l * j, k = clamp(-vn / 16); setVel(tx * (1 - k * .25), tz * (1 - k * .25)); if (-vn > 3.5 && uT.value > (C.hitT || 0)) { C.hitT = uT.value + .25; crash(C.x - dx / l * 1.1, C.y + .5, C.z - dz / l * 1.1, .25 + k * .75, wx, wz); } } } }
  for (const t of [...traffic, ...rides]) { if (t === ride) continue; if (!t.dir) t.v = 0; // both vehicles are treated as a row of circles
    const k = t.car.position; if (Math.hypot(C.x - k.x, C.z - k.z) > 6.5 || Math.abs(k.y - C.y) > 2) continue; const ry = t.car.rotation.y, ts = Math.sin(ry), tc = Math.cos(ry), tm = t.sp?.moto, r2 = (T.moto ? .5 : 1.0) + (tm ? .4 : 1.0); let nx = 0, nz = 0, ho = 0, he = 0;
    for (const o of [T.r * .92, 0, -T.r * .92]) for (const e of tm ? [.5, -.5] : [1.45, 0, -1.45]) { const dx = C.x + s * o - k.x - ts * e, dz = C.z + c * o - k.z - tc * e, d = Math.hypot(dx, dz) || 1; if (d < r2) { C.x += dx / d * (r2 - d); C.z += dz / d * (r2 - d); nx += dx / d; nz += dz / d; ho = o; he = e; } }
    if (!nx && !nz) continue; const l = Math.hypot(nx, nz); nx /= l; nz /= l; const [wx, wz] = toWorld(C), q = t.kn, ovx = q ? q.vx : ts * (t.v || 0), ovz = q ? q.vz : tc * (t.v || 0), vn = (wx - ovx) * nx + (wz - ovz) * nz; if (vn >= 0) continue;
    const m1 = mass(T), m2 = mass(t.sp || {}), j = -1.2 * vn / (1 / m1 + 1 / m2); setVel(wx + nx * j / m1, wz + nz * j / m1); C.yr = clamp((C.yr || 0) + (nx * c - nz * s) * ho * j * .09, -3, 3);
    if (-vn > 2.2) { if (!q) knock(t.car, t, ovx, ovz, 0); knock(t.car, t, -nx * j / m2, -nz * j / m2, -(nx * tc - nz * ts) * he * j * .13); t.v = 0; if (uT.value > (C.hitT || 0)) { C.hitT = uT.value + .15; crash((C.x + k.x) / 2, C.y + .55, (C.z + k.z) / 2, clamp(-vn / 14, .2, 1), wx, wz); } }
  }
  C.z = clamp(C.z, -200, 430); { const k = wrap(C); if (k) { fx.shift(k * LOOP.dx, k * LOOP.dz); marks.last = {}; } }
  const home = () => { if (C.x > 760 && C.x < 1500 && C.z > 190) { C.x = ACCESS; C.z = 224; C.yaw = 0; } else { if (C.x > 600 && C.x < 760) C.x = 600; C.z = roadZ(C.x) + 2.6; C.yaw = Math.PI / 2; } C.v = C.lat = C.yr = 0; C.y = groundAt(C.x, C.z); };
  if (groundAt(C.x, C.z, C.y) < SEA - .95) { toast('Too deep to drive', 'Back on dry land'); home(); }
  if (hit.KeyR) home(); if (hit.KeyH) { tone(392, .4, .16, 'square'); tone(494, .4, .13, 'square'); }
}
function poseVan(dt) {
  const s = Math.sin(C.yaw), c = Math.cos(C.yaw), [a, b, d, e] = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(o => [o[0], o[1] * spec.ax]).map(o => groundAt(C.x + s * o[1] + c * o[0], C.z + c * o[1] - s * o[0], C.y + .8));
  if (mode !== 'van') C.slip = C.lock = 0;
  C.y = damp(C.y, (a + b + d + e) / 4, 16, dt), C.pit = damp(C.pit, -Math.atan2((a + b - d - e) / 2, spec.ax * 2), 11, dt), C.rol = damp(C.rol, Math.atan2((a + d - b - e) / 2, 2), 11, dt);
  if (spec.moto) { // leans into the turn, rests on its stand when nobody is on it
    const on2 = mode === 'van', v = C.v, want = on2 ? clamp(-Math.atan(v * v * Math.tan(C.st) / spec.wb / 9.8) * .85, -.72, .72) : .17; C.lean = damp(C.lean ?? .17, want, on2 ? 7 : 5, dt); C.rol = C.lean; }
  van.position.set(C.x, C.y, C.z); van.rotation.set(C.pit, C.yaw, C.rol, 'YXZ'); const vv = C.fv ?? C.v, n = isBeach(C.x, C.z) ? .9 : .16; C.run += Math.abs(vv) * dt;
  // body on springs: squats under power, dives under braking, leans in corners, rides over the surface
  if (dt > 1e-5) { const ac = clamp((vv - C.pv) / dt, -26, 18); C.pv = vv; C.ac = damp(C.ac, ac, 9, dt); } const k = spec.kind === 'super' ? .0027 : spec.moto ? .0032 : .0042, h = Math.min(dt, .034), bump = f => (Math.sin(C.run * f) + Math.sin(C.run * f * 1.71 + 1.3) * .6) * Math.min(1, Math.abs(vv) / 5) * n;
  const sp = (o, v, to, w, z) => { C[v] += (-(C[o] - to) * w * w - C[v] * 2 * z * w) * h; C[o] += C[v] * h; };
  sp('bx', 'bxv', -C.ac * k + bump(.83) * .006, 13, .42); sp('bz', 'bzv', clamp(spec.moto || mode !== 'van' ? 0 : -(C.al || 0), -13, 13) * -.0085 * (spec.kind === 'super' ? .45 : spec.roll) + bump(.61) * .007, 12, .4); sp('by', 'byv', bump(1.13) * .012, 15, .45); van.body.rotation.set(C.bx, 0, C.bz); van.body.position.y = C.by;
  const tn = Math.tan(C.st);
  for (const w of van.wheels) { // every wheel turns at its own speed, steers on its own arc and follows the ground under it
    w.p.rotation.y = w.front && Math.abs(tn) > 1e-3 ? Math.atan(spec.wb / (spec.wb / tn - w.x)) : 0; if (Math.abs(w.p.rotation.y) > 1) w.p.rotation.y = C.st;
    const plane = C.y - w.z * Math.sin(C.pit) + (w.x ? w.x * Math.sin(C.rol) : 0), g = groundAt(C.x + s * w.z + c * w.x, C.z + c * w.z - s * w.x, C.y + .8); w.dy = damp(w.dy || 0, clamp(g - plane + bump(1.9 + w.x * .1) * .008, -.09, .08), 26, dt); w.p.position.y = w.y + w.dy;
    van.roll(w, (vv * (1 - tn * w.x / spec.wb) + (w.front ? 0 : C.slip)) / van.R * (C.lock && !w.front ? 0 : 1), dt);
  }
}
function enter(r) { if (r !== ride) { Object.assign(ride, { x: C.x, y: C.y, z: C.z, yaw: C.yaw }); ride = r; van = r.car; spec = r.sp; Object.assign(C, { x: r.x, y: r.y, z: r.z, yaw: r.yaw, v: 0, lat: 0, yr: 0, al: 0, st: 0, pit: 0, rol: 0, lean: .17 }); } }
// take a car out of the traffic: the driver hops out and heads for the pavement
function take2(c) {
  traffic.splice(traffic.indexOf(c), 1); const k = c.car, r = { car: k, sp: c.sp, x: k.position.x, y: k.position.y, z: k.position.z, yaw: k.rotation.y, was: c }; k.rotation.x = 0; rides.push(r); thud(.3, 300);
  const s = Math.sin(r.yaw), q = Math.cos(r.yaw), n = driver; n.x = r.x + q * 1.9; n.z = r.z - s * 1.9; const l = Math.hypot(1, roadSlope(n.x)), sd = Math.sign(n.z - roadZ(n.x)) || 1; n.act = 'walk'; n.hx = n.x; n.hz = roadZ(n.x) + sd * (HW + 3.2) * l; n.r = 2; n.t = 6; n.stop = false; n.sp = 2.6; n.yaw = Math.atan2(n.hx - n.x, n.hz - n.z); n.h.root.rotation.y = n.yaw; return r;
}
function recycle() { // cars left behind rejoin the traffic somewhere out of sight
  const a = at(); for (const r of rides) if (r.was && r !== ride && Math.hypot(r.x - a.x, r.z - a.z) > 260) { rides.splice(rides.indexOf(r), 1); const c = r.was; c.x = a.x + 900; if (c.x > LOOP.e) c.x -= LOOP.dx; c.v = 8; c.off = 0; r.car.body.rotation.set(0, 0, 0); r.car.body.position.y = 0; for (const w of r.car.wheels) { w.p.rotation.y = 0; w.p.position.y = w.y; w.dy = 0; } traffic.push(c); return; }
}
function rideBike(dt) {
  const a = axis(); Bk.v += (a.y > 0 ? 4.2 * (1 - Bk.v / (key.ShiftLeft ? 9 : 6.5)) : a.y < 0 ? -7 : -.7) * dt; Bk.v = clamp(Bk.v, a.y < 0 ? -1.2 : 0, 9); Bk.st = damp(Bk.st, -a.x * .55, 6, dt); Bk.yaw += Bk.st * clamp(Bk.v, -2, 3.6) * .85 * dt;
  Bk.x += Math.sin(Bk.yaw) * Bk.v * dt; Bk.z += Math.cos(Bk.yaw) * Bk.v * dt; if (push(Bk, .45, groundAt(Bk.x, Bk.z)) || terrain(Bk.x, Bk.z) < SEA - .2 || bounds(Bk, .5)) Bk.v *= .9; wrap(Bk); Bk.ph += Bk.v * dt * 1.5; me.bike(Bk.ph); P.x = Bk.x; P.z = Bk.z; P.yaw = Bk.yaw; P.y = groundAt(Bk.x, Bk.z);
  if (job && stage === 8) { const r = rings[ring].position; if (Math.hypot(r.x - Bk.x, r.z - Bk.z) < 1.9) { ring++; tone(520 + ring * 90, .3, .16, 'triangle'); if (ring >= rings.length) next(); else obj(); } }
  if (hit.KeyH) { tone(1900, .5, .1); tone(1900, .5, .08, 'sine', .16); }
}
function poseBike() {
  const y = groundAt(Bk.x, Bk.z), f = groundAt(Bk.x + Math.sin(Bk.yaw) * .6, Bk.z + Math.cos(Bk.yaw) * .6); bike.position.set(Bk.x, y, Bk.z); bike.rotation.set(-(f - y) * 1.4, Bk.yaw, mode === 'bike' ? -Bk.st * Bk.v * .06 : .14, 'YXZ'); for (const w of bike.wheels) w.rotation.x = Bk.ph * 2;
  if (mode === 'bike') { me.root.position.copy(bike.position); me.root.quaternion.copy(bike.quaternion); me.root.translateZ(-.24); }
}
function lounge(dt) {
  sitT += dt; P.x = SPOTS.chair[0]; P.z = SPOTS.chair[1]; P.y = groundAt(P.x, P.z); P.yaw = 0; me.sit(.34, .5, 1.5); const b = me.b; b.hips.position.z = -.1; b.legL.rotation.x = b.legR.rotation.x = -1.02; b.shinL.rotation.x = b.shinR.rotation.x = .05; b.head.rotation.x = .25; b.armL.rotation.set(.12, 0, -.06); b.armR.rotation.set(.12, 0, .06); b.foreL.rotation.set(-.62, 0, -.5); b.foreR.rotation.set(-.62, 0, .5); me.root.position.set(P.x, P.y, P.z); me.root.rotation.set(0, 0, 0);
  if (job && stage === 10 && sitT > 12) { stage = 11; $('end').className = 'on'; $('obj').textContent = ''; chime(); setTimeout(() => { $('end').className = ''; toast('Night falls', 'Coral Club is lighting up along the beach'); todWant = 2; obj(); }, 8000); }
}

// ------------------------------------------------------------- interactions
const near = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r;
const take = k => { items[k].got = true; items[k].g.visible = false; tone(780, .14, .12, 'triangle'); tone(1040, .2, .12, 'triangle', .07); };
function interact() {
  if (mode === 'van') return Math.abs(C.v) < 3 ? [spec.moto ? 'Hop off' : 'Get out', () => { mode = 'foot'; C.v = 0; const w = spec.moto ? .95 : 1.75; { const at = q => ({ x: C.x + Math.cos(C.yaw) * w * q, z: C.z - Math.sin(C.yaw) * w * q }), room = q => { const p = at(q), o = { ...p }; push(o, .3, C.y + .1); let d = 3 - Math.hypot(o.x - p.x, o.z - p.z) * 20; for (const r of [...rides, ...traffic]) if (r !== ride) d = Math.min(d, Math.hypot(r.car.position.x - p.x, r.car.position.z - p.z)); return d; }, p = at(room(1) >= Math.min(2.6, room(-1)) ? 1 : -1); P.x = p.x; P.z = p.z; } P.y = groundAt(P.x, P.z, C.y + .5); P.yaw = C.yaw; P.v = 0; thud(.3, 300); }] : null;
  if (mode === 'bike') return Bk.v < 4 ? ['Hop off', () => { mode = 'foot'; P.x += Math.cos(Bk.yaw) * .8; P.z -= Math.sin(Bk.yaw) * .8; Bk.v = 0; }] : null;
  if (mode === 'dance') return ['Stop dancing', () => { mode = 'foot'; me.b.hips.position.x = 0; }];
  if (mode === 'sit') return sitT > 9 ? ['Stand up', () => { mode = 'foot'; P.z += 1.5; me.b.hips.position.z = 0; }] : null;
  for (const k of GOODS) if (!items[k].got && near(items[k].x, items[k].z, 2)) return ['Take ' + items[k].n, () => { take(k); obj(); if (k === 'shirt' && !(job && stage === 3)) me.wear(true); if (job && stage === 3 && GOODS.every(j => items[j].got)) { stage = 4; obj(); chime(); toast('That is everything', 'Take it to the counter'); } }];
  if (job && stage === 4 && near(...SPOTS.pay, 1.8)) return ['Pay $34.50', () => { me.wear(true); next(); }];
  if (job && stage === 7 && near(...SPOTS.umbrella, 3.6)) return ['Set up the umbrella', () => { world.umbrella.visible = true; world.umbrella.scale.setScalar(.05); next(); }];
  if (near(...SPOTS.chair, 4)) return ['Lie back', () => { mode = 'sit'; sitT = 0; todWant = job && stage === 10 ? 1 : (Math.round(tod) + 1) % 3; camYaw = -.35; camP = .1; }];
  if (job && stage === 9) { const d = Math.hypot(Tg.x - P.x, Tg.z - P.z), f = Math.abs(angD(camYaw, Math.atan2(Tg.x - P.x, Tg.z - P.z))); if (d < 24 && f < .42) return ['Take the photo', () => { snap = true; }]; }
  if (near(Bk.x, Bk.z, 2.6)) return ['Ride the cruiser', () => { mode = 'bike'; Bk.v = 0; camYaw = Bk.yaw; }];
  if (Math.abs(P.x - 1212) < 9.5 && Math.abs(P.z - 242) < 7) return ['Dance', () => { mode = 'dance'; P.v = 0; if (!danced && job && stage === 11) { danced = 1; chime(); toast('Coral Club', 'Best seat in town: no seat at all'); } }];
  let best = 3.8, pickd = null; for (const r of rides) { const o = r === ride ? C : r, d = Math.hypot(P.x - o.x, P.z - o.z); if (Math.abs(P.y - o.y) < 1.6 && d < best) { best = d; pickd = r; } }
  best = Math.min(best, 4.6); for (const c of traffic) { const o = c.car.position, d = Math.hypot(P.x - o.x, P.z - o.z); if (c.v < 9 && Math.abs(P.y - o.y) < 1.6 && d < best) { best = d; pickd = c; } }
  if (pickd) return [(pickd.dir ? 'Take the ' : pickd.sp.moto ? 'Ride the ' : 'Drive the ') + pickd.sp.name, () => { const r = pickd.dir ? take2(pickd) : pickd; enter(r); mode = 'van'; thud(.3, 300); if (snd.eng) { const e = boxOf(r.sp); e.rpm = e.K.red * .62; e.load = .9; e.g = 0; C.th = 0; } camYaw = C.yaw; }];
  return null;
}

// ------------------------------------------------------------- crowd, traffic, tiger
const at = () => mode === 'van' ? C : P;
world.smash.onHit = (it, p, v) => snd.fx?.thing(it.K.n, v, side(p.x, p.z)); let fr = 0, volley = null;
// anyone in a car's path runs for it, or dives if there is no time left to run
function dodge(n, o, dt) {
  const [vx, vz] = mode === 'van' ? toWorld(C) : [0, 0], sp = Math.hypot(vx, vz), dx = n.x - C.x, dz = n.z - C.z; let f = n.fl;
  if (sp > 2.5 && (!f || f.k === 'run')) { const t = clamp((dx * vx + dz * vz) / (sp * sp), 0, 2), mx = dx - vx * t, mz = dz - vz * t, m = Math.hypot(mx, mz), soon = t < .55 && Math.hypot(dx, dz) < 13; if (Math.abs(C.y - o.position.y) < 1.5 && Math.hypot(dx, dz) < 34 && m < (soon ? 2.3 : 3.2) && (t > 0 || Math.hypot(dx, dz) < 3)) { const sd = Math.sign(-dx * vz + dz * vx) || 1, ux = -vz / sp * sd, uz = vx / sp * sd; f = n.fl = { k: soon ? 'dive' : 'run', t: 0, T: soon ? 1.9 : rr(1, 1.8), ux, uz, v: soon ? 6.5 + sp * .12 : rr(5, 6.4) }; if (n.act === 'seat' || n.act === 'sit') n.act = 'stand'; if (!n.yl || uT.value - n.yl > 3) { n.yl = uT.value; yell(n); } } }
  if (!f) return false; f.t += dt; const a = Math.atan2(f.ux, f.uz), p = { x: n.x, z: n.z };
  if (f.k === 'run') { p.x += f.ux * f.v * dt; p.z += f.uz * f.v * dt; push(p, .3, o.position.y); n.x = p.x; n.z = p.z; o.rotation.y += angD(o.rotation.y, a) * Math.min(1, dt * 12); o.position.set(n.x, groundAt(n.x, n.z, o.position.y + .5), n.z); n.h.walk(dt, f.v); if (f.t > f.T) { n.fl = null; n.stop = 1; n.t = rr(1, 3); n.yaw = Math.atan2(-dx, -dz); } return true; }
  const fly = .62, u = f.t / fly, g = groundAt(n.x, n.z, o.position.y + 1); if (u < 1.5) { const v = f.v * (u < 1 ? 1 : 1.5 - u); p.x += f.ux * v * dt; p.z += f.uz * v * dt; push(p, .35, g); n.x = p.x; n.z = p.z; } o.rotation.y = a; n.h.swim(u < 1 ? .2 : .05); const b = n.h.b, L = ss(0, .35, u); b.hips.rotation.x = 1.42 * L; b.armL.rotation.x = -2.9 * L; b.armR.rotation.x = -2.7 * L; b.legL.rotation.x = -.25 * (1 - L); b.legR.rotation.x = .15; b.shinL.rotation.x = .3; const up = ss(f.T - .55, f.T, f.t); o.position.set(n.x, g + lerp(lerp(0, -1.17, L) + Math.sin(Math.min(1, u) * Math.PI) * .75, 0, up), n.z);
  if (up > 0) { b.hips.rotation.x = 1.42 * (1 - up); b.hips.position.y = lerp(1.32, .55 + .41 * up, Math.min(1, up * 1.4)); b.legL.rotation.x = -1.3 * Math.sin(up * Math.PI); b.shinL.rotation.x = 1.6 * Math.sin(up * Math.PI); b.armL.rotation.x = -2.9 * (1 - up); b.armR.rotation.x = -2.7 * (1 - up); }
  if (f.t > f.T) { n.fl = null; n.stop = 1; n.t = rr(2, 4); if (sp > 3) n.yaw = Math.atan2(-dx, -dz); } return true;
}
const yell = n => { if (!A) return; const cp = camera.position, d = Math.hypot(n.x - cp.x, n.z - cp.z), v = .09 / (1 + d * .12), hi = n.f % 2, s = A.currentTime, o = A.createOscillator(), g = A.createGain(), f1 = A.createBiquadFilter(), f2 = A.createBiquadFilter(), T = rr(.28, .5), f0 = (hi ? 420 : 230) * rr(.9, 1.15); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, s); o.frequency.linearRampToValueAtTime(f0 * 1.45, s + T * .3); o.frequency.linearRampToValueAtTime(f0 * .85, s + T); f1.type = f2.type = 'bandpass'; f1.frequency.value = hi ? 900 : 700; f2.frequency.value = hi ? 1500 : 1150; f1.Q.value = f2.Q.value = 5; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v * 5, s + .04); g.gain.setTargetAtTime(0, s + T * .7, .07); o.connect(f1).connect(g); o.connect(f2).connect(g); g.connect(snd.out); o.start(s); o.stop(s + T + .3); }; const lod = d => LOW && !shot ? (d < 9 ? 0 : d < 18 ? 1 : d < 60 ? 2 : 3) : d < 16 ? 0 : d < 34 ? 1 : d < 80 ? 2 : 3;
const inWay = []; // cars left standing in a lane
function life(dt, t) {
  const a = at(), cp = camera.position, far = (LOW ? 120 : 190) * (shot ? 1.6 : 1), vx0 = -camera.matrixWorld.elements[8], vz0 = -camera.matrixWorld.elements[10]; fr++;
  if (mode === 'van' && !spec.moto && Math.hypot(C.v, C.lat || 0) > 1.5) { // last resort in a crowd: nobody ends up inside the car, they are thrown clear of its side
    const sn = Math.sin(C.yaw), cs = Math.cos(C.yaw), hl = (van.halfL || 2.2) + .3; for (const n of npcs) { const dx = n.x - C.x, dz = n.z - C.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(n.h.root.position.y - C.y) > 2) continue; const f = dx * sn + dz * cs, l = dx * cs - dz * sn; if (Math.abs(f) > hl || Math.abs(l) > 1.28) continue;
      const sd = Math.sign(l) || 1, p = { x: n.x + cs * sd * (1.3 - Math.abs(l)), z: n.z - sn * sd * (1.3 - Math.abs(l)) }; push(p, .3, n.h.root.position.y); n.x = p.x; n.z = p.z; n.h.root.position.x = p.x; n.h.root.position.z = p.z; if (n.act === 'seat' || n.act === 'sit') n.act = 'stand'; if (n.fl?.k === 'dive') { n.fl.ux = cs * sd; n.fl.uz = -sn * sd; } else n.fl = { k: 'dive', t: .12, T: 1.9, ux: cs * sd, uz: -sn * sd, v: 7 }; } }
  const dt0 = dt; for (const n of npcs) {
    dt = dt0; const o = n.h.root, d = Math.hypot(n.x - cp.x, n.z - cp.z); o.visible = d < far; if (!o.visible) continue; const nr = d < (shot ? 40 : 20); if (nr !== n.nr || (d < 42) !== n.sh) n.h.detail(n.nr = nr, n.sh = d < 42); const off = !shot && d > 22 && !n.fl && (n.x - cp.x) * vx0 + (n.z - cp.z) * vz0 < d * .42; if (off) o.visible = false; const k3 = off ? 4 : d > 55 && n.act !== 'dance' ? 3 : 1; if (k3 > 1 && (fr + n.f) % k3) continue; dt = dt0 * k3; if (off && n.act !== 'walk' && n.act !== 'stroll') continue;
    if (!off && (n.fl || mode === 'van' && Math.hypot(C.v, C.lat || 0) > 2.5)) { if (dodge(n, o, dt)) continue; }
    if (n.act === 'walk' || n.act === 'stroll') {
      n.t -= dt; if (n.t < 0) { n.t = rr(4, 11); if (n.act === 'stroll') { n.yaw = n.x > 1450 || n.x < 0 && n.x > METRO[1] - 14 ? -1.571 : n.x < 995 && n.x > 0 || n.x < METRO[0] + 18 ? 1.571 : Math.sin(n.yaw) > 0 ? 1.571 : -1.571; if (Math.abs(n.z - n.hz) > .5) n.yaw += clamp((n.z - n.hz) * .15, -.5, .5) * Math.sign(Math.sin(n.yaw)); } else n.yaw = Math.hypot(n.x - n.hx, n.z - n.hz) > n.r ? Math.atan2(n.hx - n.x, n.hz - n.z) : pick([1.57, -1.57]) + rr(-.4, .4); n.stop = n.act === 'walk' && rnd() < .3; }
      const v = n.stop ? 0 : n.sp; o.rotation.y += angD(o.rotation.y, n.yaw) * Math.min(1, dt * 4); n.x += Math.sin(o.rotation.y) * v * dt; n.z += Math.cos(o.rotation.y) * v * dt; o.position.set(n.x, groundAt(n.x, n.z), n.z); if (!off) n.h.walk(dt, v);
    } else if (n.act === 'dance') n.h.dance(uB.value, n.k); else if (n.act === 'seat') { if (nr) n.h.chair(t, n.f); } else if (n.act === 'sit') { if (nr) n.h.ground(t, n.f); } else if (n.act === 'stand' && d < 60) { n.h.stand(t); if (Math.hypot(a.x - n.x, a.z - n.z) < 6) { const w = clamp(angD(o.rotation.y, Math.atan2(a.x - n.x, a.z - n.z)), -1.1, 1.1); n.look = damp(n.look ?? 0, w, 4, dt); n.h.b.head.rotation.y = n.look * .6; n.h.b.neck.rotation.y = n.look * .4; } }
  }
  dt = dt0; { // volleyball: one long rally
    const T = 1.25, i = Math.floor(t / T), u = t / T - i, [nx, nz] = SPOTS.net, V = volley ??= npcs.filter(n => n.act === 'volley'), p = V[[0, 2, 1, 3][i % 4]], w = V[[0, 2, 1, 3][(i + 1) % 4]], gy = groundAt(nx, nz); ball.position.set(lerp(p.x, w.x, u) , gy + 1.95 + 4 * u * (1 - u) * 1.9, lerp(p.z, w.z, u)); ball.rotation.x = t * 5;
    for (const n of V) { const hitU = n === p ? 1 - ss(0, .3, u) : n === w ? ss(.72, 1, u) : 0, b = n.h.b; n.h.volley(t, hitU); n.h.root.position.y = gy + ss(.6, 1, hitU) * .10; }
  }
  if (fr % 12 === 1) { inWay.length = 0; for (const r of rides) if (r !== ride && Math.abs(r.z - roadZ(r.x)) < 7.3) inWay.push(r); } const all2 = mode !== 'van' && Math.abs(C.z - roadZ(C.x)) < 7.3;
  for (const c of traffic) {
    if (c.kn) { c.car.visible = Math.hypot(c.x - cp.x, c.z - cp.z) < 420; c.car.detail(lod(c.car.position.distanceTo(cp))); continue; } const cityK = ss(CITY[0] - 25, CITY[0] + 25, c.x) * (1 - ss(CITY[1] - 35, CITY[1], c.x)) + ss(METRO[0], METRO[0] + 50, c.x) * (1 - ss(METRO[1] - 50, METRO[1], c.x)), base = lerp(2.6, c.ln ? 4.75 : 1.65, cityK), f0 = gap(c.x, a.x, c.dir), onF = mode !== 'van', lane = Math.abs(a.z - roadZ(a.x) - c.dir * base); let f = 99; if (lane < (onF ? lerp(4.3, 2.6, cityK) : lerp(2.6, 1.9, cityK)) && Math.abs(a.x - c.x) < 700) { if (f0 < 22) f = f0; else if (onF && f0 > LOOP.dx - 3) f = .01; }
    if (onF && f < 13 && f0 > 4 && c.v < 3 && (c.hk = (c.hk || 0) - dt) < 0) { c.hk = rr(2.5, 6); tone(370, .3, .05, 'square'); tone(466, .3, .04, 'square'); }
    for (const o of traffic) if (o !== c && !o.kn && o.dir === c.dir && Math.abs((o.lo || 2.6 * o.dir) - (c.lo || 2.6 * c.dir)) < 1.7) { const e = gap(c.x, o.x, c.dir); if (e < f) f = e; }
    let by = 0; for (let i = all2 ? -1 : 0; i < inWay.length; i++) { const o = i < 0 ? C : inWay[i], e = gap(c.x, o.x, c.dir); if ((e < 26 || e > LOOP.dx - 7) && Math.abs(o.z - roadZ(o.x) - c.dir * base) < 2.3) by = 1; } for (const o of traffic) if (o.kn) { const e = gap(c.x, o.x, c.dir); if ((e < 26 || e > LOOP.dx - 7) && Math.abs(o.z - roadZ(o.x) - c.dir * base) < 2.3) by = 1; } c.off = damp(c.off, by * (cityK > .5 ? (c.ln ? -3.1 : 3.1) : 3.1), 1.6, dt); // steer round parked cars
    const w = Math.min(by ? 7 : c.want * lerp(1, .72, cityK), Math.max(0, (f - 8) * 1.1)); c.v = damp(c.v, w, w < c.v ? 4 : .8, dt); const sl = roadSlope(c.x), l = Math.hypot(1, sl); c.x += c.dir * c.v / l * dt; if (c.x > LOOP.e) c.x -= LOOP.dx; if (c.x < LOOP.w) c.x += LOOP.dx; const ox = cp.x > 1300 && c.x < -1100 ? 1 : cp.x < -1100 && c.x > 1360 ? -1 : 0, lo = c.lo = c.dir * (base + c.off);
    const k = c.car; k.position.set(c.x - sl / l * lo + ox * LOOP.dx, roadY(c.x) + .014, roadZ(c.x) + lo / l + ox * LOOP.dz); k.rotation.set(-Math.atan2(roadY(c.x + c.dir * 2) - roadY(c.x - c.dir * 2), 4), Math.atan2(c.dir, sl * c.dir), 0, 'YXZ'); c.z = k.position.z; k.visible = Math.hypot(k.position.x - cp.x, k.position.z - cp.z) < (LOW && !shot ? 280 : 520); { const d = k.position.distanceTo(cp); k.detail(lod(d), d > 14 && 'go'); } if (k.visible) for (const w2 of k.wheels) k.roll(w2, c.v / k.R, dt);
  }
  if (fr % 6 === 0) {
    const V = LOW ? 240 : 420, seen = (k, near) => { const d = k.position.distanceTo(cp); k.visible = !!shot || d < V; k.detail(lod(d * 26 / near), k !== van && !!k.wheels[0]?.set && d > 14); }; for (const r of rides) seen(r.car, 30);
    for (const [o, b, lim] of props) o.visible = !!shot || b.distanceToPoint(cp) < lim; for (const v of veg) { const o = v[0]; v[2] = !!shot || v[1].distanceToPoint(cp) < (LOW ? 32 : 75); o.geometry = o.userData.lods[v[2] ? 0 : 1]; }
  }
  for (const { q, M, i, front } of world.club.beams) { M.opacity = world.club.u.on.value * (.16 + .16 * Math.max(0, Math.sin(uB.value * Math.PI + i))); q.visible = M.opacity > .01; q.rotation.set((front ? -.25 : .35) + Math.sin(t * .9 + i * .8) * .55, 0, Math.sin(t * 1.3 + i * 1.9) * .75); }
  { const s = Math.sin(C.yaw), c = Math.cos(C.yaw); beamL.position.set(C.x + s * 1.9, C.y + .8, C.z + c * 1.9); beamL.target.position.set(C.x + s * 20, C.y + .1, C.z + c * 20); beamL.target.updateMatrixWorld(); }
  if (fr % 90 === 0) recycle();
  Tg.t -= dt; if (Tg.t < 0) { Tg.t = rr(4, 9); Tg.go = rnd() < .65 ? .95 : 0; Tg.w = Math.hypot(Tg.x - SPOTS.tiger[0], Tg.z - SPOTS.tiger[1]) > 9 ? Math.atan2(SPOTS.tiger[0] - Tg.x, SPOTS.tiger[1] - Tg.z) : rr(0, 6.28); }
  Tg.v = damp(Tg.v, Tg.go, 2, dt); Tg.yaw += angD(Tg.yaw, Tg.w) * Math.min(1, dt * .9) * Math.min(1, Tg.v + .05); Tg.x += Math.sin(Tg.yaw) * Tg.v * dt; Tg.z += Math.cos(Tg.yaw) * Tg.v * dt; push(Tg, .8, groundAt(Tg.x, Tg.z)); tiger.root.position.set(Tg.x, groundAt(Tg.x, Tg.z), Tg.z); tiger.root.rotation.y = Tg.yaw; tiger.root.scale.setScalar(1.12); if (Math.hypot(Tg.x - cp.x, Tg.z - cp.z) < 200) tiger.walk(dt, Tg.v);
}

// ------------------------------------------------------------- camera and light
let camRoll = 0; const glide = { x: 0, z: 0, vx: 0, vz: 0, ux: 0, uz: 0, on: 0, run: 0 };
function cam(dt) {
  lookT -= dt; let tx = P.x, ty = P.y + 1.52, tz = P.z, D, side = 0; const inn = mode === 'foot' && inside(P.x, P.z) >= 0; if (hit.KeyC) farView = (farView + 1) % 3;
  const follow = (y, p, k) => { if (lookT < 0) { camYaw += angD(camYaw, y) * (1 - Math.exp(-dt * k)); camP = damp(camP, p, 2, dt); } };
  if (mode === 'van') { follow(C.v < -1.5 ? C.yaw + Math.PI : C.yaw - Math.atan2(C.lat || 0, Math.max(6, Math.abs(C.v))) * .55, spec.chase ? .035 : spec.moto ? .17 : .12, spec.chase ? 3.4 : 3.6); tx = C.x; ty = C.y + spec.eye; tz = C.z; surge = damp(surge, clamp(C.ac, -16, 14), 5, dt); D = spec.dist[farView] + Math.abs(C.v) * .02 + surge * (surge > 0 ? .045 : .03); } else if (mode === 'dance') { D = 4.4; side = 0; } else if (mode === 'bike') { follow(Bk.yaw, .2, 2); ty = P.y + 1.35; D = [4.6, 6.5, 3.4][farView]; } else if (mode === 'sit') { ty = P.y + 1.2; D = 3.6; } else { D = inn ? 2.1 : [3.1, 4.6, 2.2][farView]; side = inn ? .32 : .42; }
  if (mode === 'foot') { // the camera has a weight of its own: it trails a step behind and never copies a nudge or a stumble
    const g = glide, far = Math.hypot(tx - g.x, tz - g.z); if (!g.on || far > 4) { if (g.on && Math.abs(Math.abs(tx - g.x) - LOOP.dx) < 6) { const k = Math.sign(tx - g.x); g.x += k * LOOP.dx; g.z += k * LOOP.dz; } else { g.x = tx; g.z = tz; g.vx = g.vz = 0; } g.on = 1; }
    const w = 13, n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, ux = Math.sin(P.yaw) * P.v, uz = Math.cos(P.yaw) * P.v; for (let i = 0; i < n; i++) { g.ux = lerp(g.ux, ux, 1 - Math.exp(-h * 8)); g.uz = lerp(g.uz, uz, 1 - Math.exp(-h * 8)); g.vx += ((tx - g.x) * w * w - (g.vx - g.ux * .75) * 2 * w) * h; g.vz += ((tz - g.z) * w * w - (g.vz - g.uz * .75) * 2 * w) * h; g.x += g.vx * h; g.z += g.vz * h; } tx = g.x; tz = g.z;
    g.run = damp(g.run, ss(4, 7, P.v), 3.2, dt); D += g.run * .55; ty -= g.run * .06;
  } else { glide.on = 0; glide.ux = glide.uz = 0; }
  camTY = Math.abs(camTY - ty) > 3 ? ty : damp(camTY, ty, mode === 'foot' ? 9 : 14, dt); const cp = Math.cos(camP), fx = Math.sin(camYaw) * cp, fy = -Math.sin(camP), fz = Math.cos(camYaw) * cp, hx = tx - Math.cos(camYaw) * side, hz = tz + Math.sin(camYaw) * side, r = .16; let best = D;
  if (mode !== 'van') for (const b of camBlocks) { // pull the camera in front of walls
    if (b.x1 < hx - 8 || b.x0 > hx + 8 || b.z1 < hz - 8 || b.z0 > hz + 8) continue; let t0 = 0, t1 = best;
    for (const [o, d, lo, hi] of [[hx, -fx, b.x0 - r, b.x1 + r], [camTY, -fy, b.y0 - r, b.y1 + r], [hz, -fz, b.z0 - r, b.z1 + r]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) t1 = -1; continue; } const p = (lo - o) / d, e = (hi - o) / d; t0 = Math.max(t0, Math.min(p, e)); t1 = Math.min(t1, Math.max(p, e)); }
    if (t1 >= t0 && t0 > 0) best = Math.min(best, t0);
  }
  best = Math.max(.35, best); camD = best < camD ? damp(camD, best, best < D - .05 ? 26 : 4, dt) : damp(camD, best, 4, dt); const x = hx - fx * camD, z = hz - fz * camD; let y = camTY - fy * camD; const tp = { x, z }; if (tunnel(tp) && Math.abs(tp.z - roadZ(tp.x)) < HW + 9) { const l = Math.hypot(1, roadSlope(x)), o = (z - roadZ(x)) / l; tp.z = roadZ(x) + clamp(o, -HW - .4, HW + .4) * l; y = Math.min(y, 5.7); }  y = Math.max(y, groundAt(x, z, y) + .22, SEA + .25);
  shake = Math.max(0, shake - dt); const sp = mode === 'van' ? Math.min(1.25, Math.abs(C.v) / (spec.kind === 'super' ? 46 : 31)) : 0, j = shake * .12; const wob = f => Math.sin(uT.value * f) * .6 + Math.sin(uT.value * f * 1.73 + 2) * .4, hand = mode === 'van' ? .004 + sp * .012 : 0; camera.position.set(x + wob(1.3) * hand + wob(43) * j, y + wob(1.9) * hand + wob(37) * j, tp.z); camera.lookAt(x + fx * 10, y + fy * 10 + (mode === 'van' ? (spec.chase ? -.25 : .35) : 0), z + fz * 10); if (mode === 'van' && !spec.chase) { camRoll = damp(camRoll, clamp(C.al || 0, -12, 12) * .0019, 5, dt); camera.rotateZ(camRoll); } else camRoll = 0;
  const fv = (mode === 'van' && spec.fov || 58) + sp * (spec.chase ? 6 : 14) + (mode === 'foot' ? glide.run * 7 : 0); if (Math.abs(camera.fov - fv) > .05) { camera.fov = damp(camera.fov, fv, 3, dt); camera.updateProjectionMatrix(); } grade.uniforms.spd.value = 0; me.root.visible = (mode !== 'van' || !!spec.moto) && camD > .55;
}
let shotAt = null, shotS = 0; const SHUT = { v: 1 / 48 }; // how long the shutter stays open
function light(dt) { // the shadow box follows the action
  const a = shotAt || (on ? at() : { x: 1062, y: 0, z: 122 }), inn = on && mode === 'foot' ? inside(P.x, P.z) : -1, S = shotS || (!on ? 60 : mode === 'van' ? 62 : inn >= 0 ? 16 : 34), c = sun.shadow.camera;
  if (c.right !== S) { c.left = c.bottom = -S; c.right = c.top = S; c.near = 1; c.far = 900; c.updateProjectionMatrix(); }
  const o = shotAt || !on || inn >= 0 ? 0 : S * .55, st = S / 256, sn = v => Math.round(v / st) * st; sun.target.position.set(sn(a.x + Math.sin(camYaw) * o), sn(a.y), sn(a.z + Math.cos(camYaw) * o)); sun.position.copy(sun.target.position).addScaledVector(sunDir, inMetro(a.x, 60) ? 520 : 180); sun.target.updateMatrixWorld();
  const tu = on && !shotAt && tunnel(a) ? .8 : 1; fill.intensity = damp(fill.intensity, tu < 1 ? 1.5 : inn === 0 ? 1.15 : inn === 1 ? 1.25 : 0, 3, dt); const g = ss(.4, 1, tod); scene.environmentIntensity = damp(scene.environmentIntensity, inn === 0 ? .55 : inn === 1 ? .55 : lerp(PH.sky ? 1.02 : 1.15, PH.sky ? .85 : 1.05, g) * (1 + .38 * goldHour(tod)) * lerp(1, 2.1, night) * tu, 3, dt); renderer.toneMappingExposure = damp(renderer.toneMappingExposure, tu < 1 ? 1.15 : inn === 0 ? 1.7 : inn === 1 ? 1.15 : lerp(PH.sky ? .86 : 1.05, PH.sky ? .8 : 1.12, g) * (1 + .20 * goldHour(tod)) * lerp(1, 1.12, night) * lerp(1, 2.7, storm) * lerp(1, 1.5, ss(.2, .95, -tod)) * (inn < 0 ? (1 - lerp(.34, .20, tuck) * stopDown()) * (1 + .15 * tuck) : 1), 2.2, dt); sky.position.copy(camera.position);
}
const lookV = V3(0, 0, 0), stopDown = () => { camera.getWorldDirection(lookV); const h = Math.hypot(sunDir.x, sunDir.z) || 1; return ss(-.1, .95, (lookV.x * sunDir.x + lookV.z * sunDir.z) / h) * (1 - ss(.9, 1.4, tod)) * (1 - storm) * ss(-.7, .1, lookV.y + .2); }; // the lens closes a little when it faces the sun
scene.environmentIntensity = .8; renderer.toneMappingExposure = 1.12;

// ------------------------------------------------------------- hud
const mm = $('map').getContext('2d');
const dayClock = () => { const K = [[-1, 390], [0, 840], [1, 1140], [2, 1380]]; let i = 0; while (i < 2 && tod > K[i + 1][0]) i++; return lerp(K[i][1], K[i + 1][1], tod - K[i][0]) + (tod >= 2 ? held : 0); };
function hud() {
  const a = at(), W = 300, H = 170, cy = H * .62, zoom = mode === 'van' ? 1.15 : inside(a.x, a.z) >= 0 ? 5 : 2.4, [ox, oz] = world.mapO, rot = camYaw - Math.PI, t = target();
  mm.setTransform(1, 0, 0, 1, 0, 0); mm.fillStyle = '#5f9fbd'; mm.fillRect(0, 0, W, H); mm.translate(W / 2, cy); mm.rotate(rot); mm.scale(zoom, zoom); mm.translate(-(a.x - ox), -(a.z - oz)); mm.drawImage(world.map, 0, 0);
  if (t && Math.hypot(t[0] - a.x, t[1] - a.z) > 30) { // route along the road
    mm.strokeStyle = '#3ee6cf'; mm.lineWidth = 5 / Math.sqrt(zoom); mm.lineJoin = 'round'; mm.beginPath(); const L = (x, z) => mm.lineTo(x - ox, z - oz);
    L(a.x, a.z); if (a.z < 190 || t[1] < 190) { const e = t[1] > 190 ? ACCESS : t[0], b = a.z > 125 && a.x > 800 ? ACCESS : a.x, s = Math.sign(e - b); if (Math.abs(e - b) > 9) { for (let x = b; s > 0 ? x < e : x > e; x += s * 8) L(x, roadZ(x)); L(e, roadZ(e)); } if (t[1] > 190) L(ACCESS, 214); } L(t[0], t[1]); mm.stroke();
  }
  if (t) { const c = Math.cos(rot), s = Math.sin(rot), dx = (t[0] - a.x) * zoom, dz = (t[1] - a.z) * zoom; mm.setTransform(1, 0, 0, 1, 0, 0); mm.fillStyle = '#3ee6cf'; mm.strokeStyle = '#0c2b2b'; mm.lineWidth = 2.5; mm.beginPath(); mm.arc(clamp(W / 2 + dx * c - dz * s, 12, W - 12), clamp(cy + dx * s + dz * c, 12, H - 12), 7, 0, 7); mm.fill(); mm.stroke(); }
  mm.setTransform(1, 0, 0, 1, W / 2, cy); mm.rotate(camYaw - (mode === 'van' ? C.yaw : P.yaw)); mm.fillStyle = '#fff'; mm.strokeStyle = '#111'; mm.lineWidth = 2; mm.beginPath(); mm.moveTo(0, -9); mm.lineTo(6.5, 7); mm.lineTo(0, 3.5); mm.lineTo(-6.5, 7); mm.closePath(); mm.fill(); mm.stroke();
  const h = Math.floor((clock = job ? clock : dayClock(), clock) / 60) % 24, d = t ? Math.hypot(t[0] - a.x, t[1] - a.z) : 0; $('time').textContent = `${h % 12 || 12}:${String(Math.floor(clock % 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; $('b2').style.width = P.st * 100 + '%';
  $('dist').textContent = d > 160 ? (d / 1609).toFixed(2) + ' mi' : d > 4 ? Math.round(d) + ' m' : ''; $('spd').firstChild.data = mode === 'van' ? Math.round(Math.hypot(C.v, C.lat || 0) * 2.237) : ''; $('spd').className = mode === 'van' ? 'hud' : 'hud off'; host.app.classList.toggle('drive', mode === 'van' && !job && !key.Tab);
}
function photo() { const c = $('snap'), s = cv, r = Math.min(s.width / 4, s.height / 3); c.getContext('2d').drawImage(s, (s.width - r * 4) / 2, (s.height - r * 3) / 2, r * 4, r * 3, 0, 0, c.width, c.height); $('photo').className = 'on'; setTimeout(() => { $('photo').className = ''; }, 5200); }
function mix(t, dt) {
  const a = at(), n = A.currentTime, E = mode === 'van', v = Math.abs(C.v), K = E ? spec.snd || spec.kind : '', go = 0;
  for (const k in snd.eng) { const e = snd.eng[k]; if (k === K) { const q = boxOf(spec); e.rpm = q.rpm; e.load = q.load; const ev = shift; shift = null; if (ev) { const big = k === 'super' || k === 'v8' ? 1 : .45; if (ev === 'pop') big === 1 && pop(); else if (ev === 'up') { thump(.5 * big); if (big === 1) thud(.14, 1100); } else thump(.18 * big); } } e.set(k === K ? 1 : 0); }
  let b = null, bd = 60; for (const c of traffic) { const d = c.car.position.distanceTo(camera.position); if (d < bd) { bd = d; b = c; } } // nearest car passing by
  for (const k in snd.by) { const e = snd.by[k], q = b && (b.sup ? 'super' : 'van') === k; if (q) { e.step(dt, b.v, .45); const rel = V3().copy(b.car.position).sub(camera.position).normalize(), vr = (rel.x * Math.sin(b.car.rotation.y) + rel.z * Math.cos(b.car.rotation.y)) * b.v; e.rpm *= 1 - clamp(vr / 343, -.1, .1) * .4; snd.pan.pan.setTargetAtTime(clamp(rel.dot(V3(1, 0, 0).applyQuaternion(camera.quaternion)), -.9, .9), n, .05); } e.set(q ? Math.min(.75, 26 / (bd * bd + 20)) : 0); }
  const cd = Math.hypot(a.x - 1212, a.z - 238), cl = ss(150, 12, cd) ** 2 * lerp(.35, 1, ss(.5, 1.2, tod)); snd.club.gain.setTargetAtTime(cl * 1.1, n, .2); snd.clubF.frequency.setTargetAtTime(lerp(220, 20000, ss(45, 10, cd)), n, .2); dj.tick(dt);
  snd.wind.setTargetAtTime(.02 + (E ? v * .005 : 0), n, .2); snd.fx.tyres(E ? Math.hypot(C.v, C.lat || 0) : 0, E ? C.sq || 0 : 0, E && C.soft, E ? C.scr || 0 : 0); snd.wet.gain.setTargetAtTime(a.x > 985 && a.x < 1475 ? .34 * ss(170, 128, a.z) : a.x > 1475 && a.x < 1560 ? .8 : .06, n, .3); snd.sea.setTargetAtTime(ss(200, 320, a.z) * (a.x > 700 ? 1 : 0) * (.13 + Math.sin(t * .6) * .06), n, .3); snd.rg.gain.setTargetAtTime(radio ? (E ? .55 : .8) * (1 - ss(70, 30, cd) * ss(.5, 1.2, tod)) : 0, n, .25); snd.rf.frequency.setTargetAtTime(E ? 20000 : 15000, n, .25);
}

// ------------------------------------------------------------- loop
let prompt = null, frameN = 0, danced2 = 0, shot = null;
// the day passes by itself in free roam: morning to night in about nine minutes, night for two, then morning again
let held = 0, dayAcc = 0, bright = 0; const DAYLEN = 540;
function dayTick(dt) { if (tod >= 2) { held += dt; if (held > 120) { held = 0; todWant = -1; } return; } dayAcc += dt * 3 / DAYLEN * (tod > .5 && tod < .85 ? .4 : 1); if (dayAcc > .0015) { todWant = Math.min(2, tod + dayAcc); dayAcc = 0; setTime(todWant); } }
function weatherTick(dt) { // the storm hangs over the old road in the evening
  const x = camera.position.x, want = zone(x) * ss(.45, .82, tod) * (1 - ss(1.45, 1.9, tod)); if (Math.abs(want - storm) > .002) { storm = Math.abs(want - storm) > .5 && fresh ? want : damp(storm, want, 1.4, dt); if (Math.abs(want - storm) <= .002) storm = want; setTime(tod); } fresh = 0;
  world.old.update(camera, jump); jump = 0; const z = zone(x); sky3.step(camera, dt, storm, z * lerp(.35, 1, storm), renderer.domElement.height); sky3.U.amb.value.copy(skyU.hor.value).multiplyScalar(1.1).addScalar(.05);
  const u = air.m.uniforms, tl = van.tail || [[.62, .8, -spec.r * 1.65], [-.62, .8, -spec.r * 1.65]], s = Math.sin(C.yaw), c = Math.cos(C.yaw), br = mode === 'van' && (axis().y < 0 && C.v > .5 || key.Space) ? 1 : 0; bright = damp(bright, br, 14, dt); tl.forEach((p, i) => u.tp.value[i].set(C.x + s * p[2] + c * p[0], C.y + p[1], C.z + c * p[2] - s * p[0])); u.td.value.set(-s, -.12, -c).normalize(); u.tk.value = spec.moto || mode !== 'van' ? 0 : air.on * (.12 + bright * .6); if (air.enabled) air.aim(camera, glows, air.on);
  if (marea.car.wet) { marea.car.wet(storm); if (ride === marea) marea.car.mats.red.emissiveIntensity = lerp(.7, 1.25, air.on) * (1 + bright * 1.1); }
}
let fresh = 0, jump = 1;
function oldRoad() { // straight to the wheel on the old coast road
  if (mode === 'bike' || mode === 'sit' || mode === 'dance') mode = 'foot'; enter(marea); mode = 'van'; C.x = 398; C.z = roadZ(398) - 2.7 * Math.hypot(1, roadSlope(398)); C.y = groundAt(C.x, C.z); C.yaw = Math.atan2(-4, roadZ(396) - roadZ(400)); C.v = 9; C.st = C.lat = 0; camYaw = C.yaw; camP = .035; lookT = 0; camTY = C.y + MAREA.eye; camD = MAREA.dist[0]; camera.position.set(C.x + 7, 2, C.z); if (tod < .7 || tod > 1.25) { tod = todWant = .86; } fresh = jump = 1; toast('The old coast road', 'Take it slow and enjoy it');
}
function tick(dt, render = true) {
  const t = uT.value += dt; if (A) uB.value = dj.beat; else uB.value += dt * 2;
  if (on) {
    clock += dt * (mode === 'sit' && tod < 1 ? 26 : todWant > tod ? 14 : .3); if (mode === 'foot') foot(dt); else if (mode === 'van') drive(dt); else if (mode === 'bike') rideBike(dt); else if (mode === 'dance') { me.dance(uB.value, 0); me.root.position.set(P.x, P.y, P.z); if (!danced2) { danced2 = 1; obj(); } } else lounge(dt);
    if (hit.KeyJ) toggleJob(); if (hit.KeyT) { const w = Math.round(tod) + 1; todWant = w > 2 ? -1 : w; held = 0; toast(['Morning', 'Afternoon', 'Sunset', 'Night'][todWant + 1]); } if (hit.KeyG) oldRoad(); if (hit.KeyM) { radio = !radio; toast(radio ? 'Radio on' : 'Radio off', radio && dj.song ? `${dj.song.name} · ${dj.song.by}` : ''); } if (hit.KeyN && A) { radio = true; if (dj.skip()) toast(dj.song.name, dj.song.by);  }
    if (job && mode === 'van' && (stage === 1 || stage === 5)) next();
    const parked = (s, r) => Math.hypot(at().x - s[0], at().z - s[1]) < (mode === 'van' ? r : r * 2) && (mode !== 'van' || Math.abs(C.v) < 3); if (job && (stage === 2 && parked(SPOTS.shopPark, 9) || stage === 6 && parked(SPOTS.beachPark, 11))) next();
    prompt = interact(); if (hit.KeyE && prompt) { prompt[1](); prompt = interact(); } $('prompt').className = prompt ? 'on' : ''; if (prompt) $('ptext').textContent = prompt[0];
  }
  if (mode !== 'van') { if (C.v) C.v = 0; } poseVan(dt); poseBike(); if (mode === 'van' && spec.moto) { me.bike(0); me.b.legL.rotation.z = -.1; me.b.legR.rotation.z = .1; me.root.position.copy(van.position); me.root.quaternion.copy(van.quaternion); me.root.translateZ(-.22); me.root.translateY(spec === BIKES.dirt ? .02 + C.by : -.03 + C.by); } life(dt, t); if (Math.abs(todWant - tod) > .001) setTime(todWant > tod ? Math.min(todWant, tod + dt / 11) : Math.max(todWant, tod - dt / 4)); else if (on && !job && !shot) dayTick(dt); weatherTick(dt); { const x = (shotAt || at()).x, w = cityTurn(x), v = camera.position.x; if (Math.abs(w - tuck) > .003 || w !== tuck && (w === 0 || w === 1)) { tuck = w; setTime(tod); } if (matte.m) matte.m.envMapIntensity = lerp(3, 1.7, tuck); world.metro.root.visible = v < METRO[1] + (LOW ? 420 : 800) || v > LOOP.e - 60; }
  const g = on ? target() : null; marker.visible = !!g && g[2] > .1; if (marker.visible) { marker.position.set(g[0], groundAt(g[0], g[1], 3) + .02, g[1]); marker.scale.set(g[2], 1.1 + Math.sin(t * 2.4) * .12, g[2]); }
  for (const k in items) { const i = items[k]; if (i.got) continue; i.g.rotation.y = t * 1.2; i.g.position.y = i.y + .05 + Math.sin(t * 2.2) * .025; }
  rings.forEach((r, i) => { r.visible = job && stage === 8 && i >= ring && i < ring + 3; r.scale.setScalar(i === ring ? 1 + Math.sin(t * 4) * .04 : .9); }); const u = world.umbrella; if (u.visible && u.scale.x < 1) u.scale.setScalar(Math.min(1, u.scale.x + dt * 1.6));
  if (on) cam(dt); if (shot) shot(dt, t); else if (!on) { const a = Math.sin(t * .05); camera.position.set(1036 + a * 3, 1.9, 131.2); camera.lookAt(1096 + a * 3, 5.2, 113); } looseStep(dt); world.smash.cam = camera.position; world.smash.drv = on && mode === 'van'; world.smash.step(dt, at().x, at().z); puffStep(dt); light(dt);
  const f = grade.uniforms.flash; f.value = Math.max(0, f.value - dt * 1.8); if (A && on) mix(t, dt);
  if (render) { if (on) hud(); blurP.aim(camera, mode === 'van' ? van : null, dt, SHUT.v); place(scene, 0); fleetStep(); if (RC && !RC.off && (on || shot)) reflect(); comp.writeBuffer = comp.renderTarget1; comp.readBuffer = comp.renderTarget2; if (LOW) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (frameN++ & 1) === 0; } comp.render(); if (snap) { snap = false; photo(); f.value = 1; thud(.4, 3000); next(); } } for (const k in hit) hit[k] = 0;
}
// where the car sits on screen, so the speed blur can leave it alone
const carV = V3(0, 0, 0); function sharpCar() { const g = grade.uniforms; if (g.spd.value < .05) return; carV.set(C.x, C.y + .62, C.z); const d = carV.distanceTo(camera.position), T = Math.tan(camera.fov * Math.PI / 360); carV.project(camera); const f = V3(0, 0, -1).applyQuaternion(camera.quaternion), al = Math.abs(f.x * Math.sin(C.yaw) + f.z * Math.cos(C.yaw)), dd = Math.max(d, 1.5) * T * 2, hw = Math.hypot(1.35 * al, 2.7 * (1 - al * al) ** .5); if (carV.z > 1) g.car.value.set(9, 9, .01, .01); else g.car.value.set(carV.x * .5 + .5, carV.y * .5 + .5, (hw + .5) / (dd * camera.aspect), (spec.kind === 'super' ? 1.25 : 2) / dd); }
// live reflections: the car you use mirrors the street around it. One side of a small cube is redrawn per frame.
camera.layers.enable(1); // layer 1: undergrowth, left out of the car's mirror image
const RC = LOW ? null : (() => { const rt = new THREE.WebGLCubeRenderTarget(ENV, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.4, 900, rt); cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); scene.add(cam); return { rt, cam, i: 0, out: null, ride: null }; })();
function reflect(all) {
  if (Math.hypot(C.x - camera.position.x, C.z - camera.position.z) > 40) return; const hide = [van, me.root, smoke, marker, ...world.club.beams.map(b => b.q)], was = hide.map(o => o.visible), old = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate; hide.forEach(o => { o.visible = false; }); RC.cam.position.set(C.x, C.y + .85, C.z); RC.cam.updateMatrixWorld(true); renderer.shadowMap.autoUpdate = false;
  if (RC.ride !== ride) { for (const m of RC.ride?.car.shiny || []) { m.envMap = null; } RC.ride = ride; RC.i = 0; all = true; } stand(true);
  for (let n = all ? 6 : 1; n--;) { renderer.setRenderTarget(RC.rt, RC.i); renderer.clear(); renderer.render(scene, RC.cam.children[RC.i]); RC.i = (RC.i + 1) % 6; if (RC.i === 0) RC.out = pm.fromCubemap(RC.rt.texture, RC.out); }
  stand(false); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = au; hide.forEach((o, i) => { o.visible = was[i]; }); if (RC.out) for (const m of van.shiny || []) { if (m.envMap !== RC.out.texture) { m.envMap = RC.out.texture; m.needsUpdate = true; } m.envMapIntensity = Math.max(scene.environmentIntensity, .6) * 1.25; }
}
// Smoothness is evenness: every frame stays up for the same number of screen refreshes, and the world moves by exactly that much time.
const beat = { T: 1 / 60, div: 1, seen: performance.now(), last: performance.now(), hist: [], drift: 0, late: 0, n: 0, t: 0, ok: 0, cpu: 0, gpu: 0, hold: 3, odd: 0, fixed: false };
const gl2 = renderer.getContext(), tq = gl2.getExtension('EXT_disjoint_timer_query_webgl2'), tqs = [];
function gpuBegin() { if (!tq || tqs.length > 3 || beat.n % 6) return null; const k = gl2.createQuery(); gl2.beginQuery(tq.TIME_ELAPSED_EXT, k); return k; }
function gpuEnd(k) { if (k) { gl2.endQuery(tq.TIME_ELAPSED_EXT); tqs.push(k); } while (tqs.length && gl2.getQueryParameter(tqs[0], gl2.QUERY_RESULT_AVAILABLE)) { const o = tqs.shift(); if (!gl2.getParameter(tq.GPU_DISJOINT_EXT)) { const v = gl2.getQueryParameter(o, gl2.QUERY_RESULT) / 1e6; beat.gpu = beat.gpu ? lerp(beat.gpu, v, .2) : v; } gl2.deleteQuery(o); } }
const slow = 1 / 40, steps = () => { beat.div = 1; while (beat.div * beat.T < 1 / 92) beat.div++; }; steps();
function frame(n) {
  if (host.gone) return; requestAnimationFrame(frame); const raw = (n - beat.seen) / 1000; beat.seen = n; if (document.hidden || host.hold) { beat.last = n; return; }
  if (raw > .002 && raw < .06) { beat.hist.push(raw); if (beat.hist.length >= 90) { const T = beat.hist.sort((a, b) => a - b)[6], idle = Math.max(beat.cpu, beat.gpu) < beat.T * 800; beat.hist.length = 0; if (T < beat.T * .92 || T > beat.T * 1.3 && idle && ++beat.odd > 3) { beat.T = T; beat.odd = 0; steps(); } else if (Math.abs(T - beat.T) < beat.T * .05) { beat.T = lerp(beat.T, T, .2); beat.odd = 0; } } } // moved to another screen
  const T = beat.T, real = (n - beat.last) / 1000, k = Math.max(1, Math.round(real / T)); if (k < beat.div && real < .03) return; beat.last = n;
  let dt = k * T; if (real > .1) beat.drift = 0; else { beat.drift += real - dt; const c = clamp(beat.drift * .08, -.0004, .0004); beat.drift -= c; dt += c; }
  const t0 = performance.now(), q0 = gpuBegin(); try { tick(clamp(dt, .001, .05)); } catch (e) { host.failed(e); return; } gpuEnd(q0); beat.cpu = lerp(beat.cpu, performance.now() - t0, .08);
  // once a second: is the beat being kept? First give up pixels, then a refresh; take them back when there is clear room
  if (real > .3) return; beat.n++; beat.t += real; if (k > beat.div) beat.late++; if (beat.t < 1) return; const miss = beat.late / beat.n, due = beat.div * T * 1000, g = beat.gpu, c = beat.cpu; beat.t = beat.n = beat.late = 0; if (beat.hold-- > 0 || beat.fixed) return;
  const set = v => { q = v; beat.hold = 2; beat.gpu = 0; size(); }, more = (beat.div + 1) * T <= slow;
  const heavy = g > c * 1.15; // the picture is what takes the time, not the thinking
  if (heavy && miss > .02 && g > due * .9 && q > Q0 * .66 && !(more && g > due * 1.7)) { beat.ok = 0; set(Math.max(Q0 * .66, q * clamp(Math.sqrt(due * .76 / g), .72, .96))); }
  else if (miss > .12) { beat.ok = 0; if (++bad < 2) return; bad = 0; if (more) { beat.div++; beat.hold = 1; } else if (!tq || heavy && g > due * .7) { if (q > Q0 * .66) set(Math.max(Q0 * .66, q * .88)); else ao.enabled = false; } }
  else { bad = 0; if (miss > .03) { beat.ok = 0; return; } beat.ok++; const lo = beat.div > 1 && (beat.div - 1) * T >= 1 / 92 ? (beat.div - 1) * T * 1000 : 0; if (lo && beat.ok > 7 && c < lo * .7 && g < lo * .8) { beat.div--; beat.ok = 0; beat.hold = 1; } else if (q < QX && beat.ok > 5 && g && g < due * .52) { beat.ok = 0; set(Math.min(QX, q * 1.1)); } }
}
let bad = 0;
// small things stop drawing where nobody could make them out
// long pieces (the ground, kerbs, whole rows of buildings) are cut into sections, so that what is out of view costs nothing
function sections(o, cell = 130) {
  const g = o.geometry, p = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : p.count, bins = new Map(); for (let i = 0; i < n; i += 3) { const a = ix ? ix[i] : i, b = ix ? ix[i + 1] : i + 1, c = ix ? ix[i + 2] : i + 2, k = Math.floor((p.getX(a) + p.getX(b) + p.getX(c)) / 3 / cell); let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(a, b, c); } if (bins.size < 2) return;
  const box = new THREE.Box3(), v = V3(); for (const l of bins.values()) { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(l, 1) : new THREE.Uint16BufferAttribute(l, 1)); box.makeEmpty(); for (const i of l) box.expandByPoint(v.fromBufferAttribute(p, i)); q.boundingBox = box.clone(); q.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(q, o.material); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.layers.mask = o.layers.mask; m.name = o.name; m.userData = { ...o.userData, part: 1 }; if (o.customDepthMaterial) m.customDepthMaterial = o.customDepthMaterial; o.parent.add(m); } o.parent.remove(o); }
{ const big = [], look = o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.children.length && o !== marker && o !== world.umbrella) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3; if (n > 9000) { g.computeBoundingBox(); if (g.boundingBox.max.x - g.boundingBox.min.x > 220) big.push(o); } } }; for (const o of scene.children) look(o); for (const o of world.metro.root.children) look(o); big.forEach(o => sections(o)); }
const veg = [], props = []; for (const o of scene.children) if (o.isMesh && (!o.userData.noAO || o.userData.veg) && !o.userData.part && o !== world.umbrella) { let b, lim; if (o.isInstancedMesh) { o.computeBoundingBox(); b = o.boundingBox; const n = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; lim = o.userData.veg || (n < 10 ? 150 : n < 60 ? 260 : o.userData.smash ? 230 : 700); if (o.userData.lods) veg.push([o, b]); if (LOW && n < 10) o.count = Math.floor(o.count * .62); } else { o.geometry.computeBoundingBox(); o.updateMatrixWorld(true); b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (b.max.y - b.min.y > 14 || b.max.x - b.min.x > 400) continue; lim = 330; } props.push([o, b, lim * (LOW ? 1 : 1.8)]); }
obj(); await say('Tuning the engines'); bake('van'); bake('super'); bake('v8'); bake('moto'); { const seen = new Set(); for (const r of rides) if (r.car.wheels[0]?.set && !seen.has(r.car.key)) { seen.add(r.car.key); r.car.detail(1, true); r.car.detail(0, true); } } { const done = new Set(); for (const c of [...traffic, ...rides]) { const k = c.car, id = k.key + (k.lux ? 'g' : ''); if (!k.tint) continue; const l = k.lod; for (const f of [fleet, standN, standF]) f.kind(k); if (!done.has(id)) { done.add(id); for (const m of [true, 'go']) for (const v of [2, 1, 0]) k.detail(v, m); k.detail(l); } } }
await say('Letting the light in'); world.old.update(camera, 1);
{ // draw everything once while the loading screen is up, so nothing has to be prepared in the middle of a drive
  scene.traverse(o => { for (const m of [o.material].flat()) if (m && m.transparent && m.side === 2) m.forceSinglePass = true; });
  if (!LOW) scene.traverse(o => { for (const m of [o.material].flat()) if (m && m.alphaTest > 0 && !m.transparent && m.isMeshStandardMaterial) m.alphaToCoverage = true; }); // leaf, grass and hair edges use all four samples of a pixel // two passes would prepare the material afresh twice per draw
  const nl = [beamL, ...clubL], f = air.enabled, keep = [], rt = renderer.getRenderTarget(); scene.updateMatrixWorld(true);
  const ready = async () => { renderer.setRenderTarget(comp.renderTarget1); try { await renderer.compileAsync(scene, camera); } catch { /* prepared on first sight instead */ } renderer.setRenderTarget(rt); };
  nl.forEach(l => { l.visible = true; }); await ready(); nl.forEach(l => { l.visible = false; }); await ready();
  air.enabled = air.on = 1; scene.traverse(o => { if (o.isLight || o.isBone || o === RC?.cam || o.parent === RC?.cam) return; if (!o.visible || o.frustumCulled) { keep.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } });
  comp.setPixelRatio(1); comp.setSize(256, 144); air.aim(camera, glows, 1); for (const s of [0, 1]) { if (s) { camera.updateMatrixWorld(); if (RC) reflect(true); } comp.render(); await new Promise(r => setTimeout(r)); }
  for (const [o, v, c] of keep) { o.visible = v; o.frustumCulled = c; } beamL.visible = true; air.aim(camera, glows, 1); comp.render(); beamL.visible = false; air.enabled = f; size(); setTime(tod); await 0; }
await new Promise(r => { const v = []; let p = 0; const f = n => { if (p) v.push(n - p); p = n; if (v.length < 40) requestAnimationFrame(f); else { v.sort((a, b) => a - b); if (v[14] > 3 && v[14] < 45) beat.T = v[14] / 1000; steps(); r(); } }; requestAnimationFrame(f); setTimeout(r, 1500); });
beat.seen = beat.last = performance.now(); requestAnimationFrame(frame);
$('load').hidden = true; $('play').hidden = false;
$('play').onclick = () => { if (on) return; host.started(); host.app.classList.add('on'); on = true; audio(); grab(); $('fade').className = 'go'; if (!job) { camYaw = P.yaw; toast('Coral', touch ? 'Hop on the dirt bike or the scooter' : 'Hop on the dirt bike or the scooter. The car park is just ahead'); } };
$('road').onclick = () => { $('play').onclick(); oldRoad(); }; $('road').hidden = false;
// the buttons over the picture; on a phone they stand in for the keys
for (const [id, k] of [['b-cam', 'KeyC'], ['b-radio', 'KeyM'], ['b-time', 'KeyT'], ['b-horn', 'KeyH'], ['b-day', 'KeyJ'], ['b-reset', 'KeyR']]) $(id).onclick = () => { hit[k] = 1; cv.focus(); };
{ const b = $('jump'); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); hit.Space = key.Space = 1; }; b.onpointerup = b.onpointercancel = () => { key.Space = 0; }; }
host.game = { hold(v) { host.hold = v; }, tick, P, C, key, hit, camera, scene, renderer, comp, rides, npcs, traffic, world, dj, checkpoint, oldRoad, size, get mode() { return mode; }, get stage() { return stage; }, get job() { return job; }, get prompt() { return prompt?.[0]; }, look(y, p) { camYaw = y; camP = p; lookT = 99; }, time(v) { todWant = v; setTime(v); }, film(f, a, S) { shot = f; shotAt = a; shotS = S || 0; } };
