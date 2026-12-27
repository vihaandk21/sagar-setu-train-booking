import * as THREE from "three";
import type { TimeKey } from "@/lib/train";

export interface Atmosphere {
  top: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  sunDir: THREE.Vector3;
  cloud: THREE.Color;
  deep: THREE.Color;
  shallow: THREE.Color;
  skyFill: THREE.Color;
  groundFill: THREE.Color;
  numbers: {
    sunI: number;
    hemiI: number;
    exposure: number;
    glow: number;
    lamps: number;
    stars: number;
    disc: number;
  };
}

type Def = [string, string, string, [number, number, number], string, string, string, string, string, Atmosphere["numbers"]];

const DEFS: Record<TimeKey, Def> = {
  morning: ["#2f6fb6", "#c3dbe8", "#fff0d0", [0.62, 0.48, 0.55], "#ffffff", "#04363d", "#13756f", "#cfe6ff", "#5b6a62",
    { sunI: 3.1, hemiI: 1.15, exposure: 1.0, glow: 0, lamps: 0.12, stars: 0, disc: 1 }],
  sunset: ["#34497c", "#f09a62", "#ff8f3c", [-0.86, 0.17, 0.3], "#ffb489", "#0c2c38", "#2b5c62", "#d7b4b6", "#4a3830",
    { sunI: 3.0, hemiI: 1.6, exposure: 1.1, glow: 0.75, lamps: 0.85, stars: 0, disc: 1 }],
  blue: ["#0c1b48", "#56699f", "#a9bcff", [-0.55, 0.32, 0.6], "#7b86b4", "#061c32", "#14435c", "#8ea4e0", "#232836",
    { sunI: 1.1, hemiI: 1.65, exposure: 1.1, glow: 1, lamps: 1, stars: 0.25, disc: 0 }],
  night: ["#01030b", "#0f1a33", "#c3d2ff", [0.3, 0.42, -0.72], "#111a2e", "#010a14", "#072232", "#5a6ea8", "#0e1018",
    { sunI: 1.15, hemiI: 1.8, exposure: 1.12, glow: 1, lamps: 1, stars: 1, disc: 0.45 }],
};

export function atmosphere(t: TimeKey): Atmosphere {
  const d = DEFS[t];
  const c = (h: string) => new THREE.Color(h);
  return {
    top: c(d[0]),
    horizon: c(d[1]),
    sun: c(d[2]),
    sunDir: new THREE.Vector3(...d[3]).normalize(),
    cloud: c(d[4]),
    deep: c(d[5]),
    shallow: c(d[6]),
    skyFill: c(d[7]),
    groundFill: c(d[8]),
    numbers: { ...d[9] },
  };
}

/** move `cur` a fraction k toward `to`; returns how far there is still to go */
export function blendAtmosphere(cur: Atmosphere, to: Atmosphere, k: number): number {
  let rest = 0;
  for (const key of ["top", "horizon", "sun", "cloud", "deep", "shallow", "skyFill", "groundFill"] as const) {
    rest += Math.abs(cur[key].r - to[key].r) + Math.abs(cur[key].b - to[key].b);
    cur[key].lerp(to[key], k);
  }
  rest += cur.sunDir.distanceTo(to.sunDir);
  cur.sunDir.lerp(to.sunDir, k).normalize();
  for (const n of Object.keys(to.numbers) as Array<keyof Atmosphere["numbers"]>) {
    rest += Math.abs(cur.numbers[n] - to.numbers[n]);
    cur.numbers[n] += (to.numbers[n] - cur.numbers[n]) * k;
  }
  return rest;
}

export function makeSharedUniforms() {
  return {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uCloud: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
    uStars: { value: 0 },
    uDisc: { value: 1 },
    uTime: { value: 0 },
    uTravel: { value: 0 },
  };
}
export type SharedUniforms = ReturnType<typeof makeSharedUniforms>;

const COMMON = /* glsl */ `
uniform vec3 uTop, uHorizon, uSun, uSunDir, uCloud, uDeep, uShallow;
uniform float uStars, uDisc, uTime, uTravel;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=0.5; } return s; }
vec3 skyBase(vec3 d){
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSun * (pow(s, 6.0)*0.14 + pow(s, 80.0)*0.35) * (0.1 + 0.9*uDisc*uDisc) * (1.0 - 0.6*uStars);
  return col;
}
`;

export function makeSky(u: SharedUniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = skyBase(d);
        float s = dot(d, uSunDir);
        col += uSun * smoothstep(0.99955, 0.99975, s) * 4.0 * uDisc;
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.12);
          float c = smoothstep(0.5, 0.82, fbm(p*vec2(0.9,1.7) + vec2(uTime*0.004, 0.0)));
          c *= smoothstep(0.0, 0.1, d.y) * (1.0 - smoothstep(0.35, 0.8, d.y)*0.7);
          vec3 lit = uCloud + uSun * pow(max(s,0.0), 5.0) * 0.45;
          col = mix(col, lit, c*0.72);
          vec2 sp = d.xz / (d.y + 0.6) * 190.0;
          float star = step(0.9925, hash(floor(sp))) * smoothstep(0.35, 0.0, length(fract(sp)-0.5));
          star *= 0.6 + 0.4*sin(uTime*2.0 + hash(floor(sp))*40.0);
          col += vec3(star) * uStars * smoothstep(0.02, 0.2, d.y) * (1.0-c);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

export const PIER_SPACING = 16;

export function makeSea(u: SharedUniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vW;
      float waves(vec2 p){
        float t = uTime;
        float h = 0.0;
        h += sin(dot(p, vec2(0.11, 0.21)) + t*1.1)*0.22;
        h += sin(dot(p, vec2(-0.27, 0.19)) + t*1.5)*0.11;
        h += noise(p*0.32 + vec2(t*0.35, t*0.22))*0.55;
        h += noise(p*0.9 - vec2(t*0.5, -t*0.3))*0.2;
        h += noise(p*2.4 + vec2(-t*0.8, t*0.6))*0.07;
        return h;
      }
      void main(){
        vec2 p = vW.xz + vec2(uTravel, 0.0);   // the sea moves past as the train rolls
        float dist = length(cameraPosition - vW);
        float e = 0.18 + dist*0.0015;
        float h = waves(p);
        float calm = 1.0 / (1.0 + dist*0.004);
        vec3 n = normalize(vec3((h - waves(p+vec2(e,0.0)))/e*calm, 1.0, (h - waves(p+vec2(0.0,e)))/e*calm));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.025 + 0.975*pow(1.0 - max(dot(n,v),0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 refl = skyBase(r);
        float light = 0.35 + 0.65*clamp(uSunDir.y*2.0, 0.0, 1.0) * (0.3+0.7*uDisc);
        vec3 body = mix(uDeep, uShallow, clamp((h-0.2)*0.75, 0.0, 1.0)) * (0.55 + light*0.6);
        vec3 col = mix(body, refl, clamp(fres, 0.0, 0.85));
        vec3 hv = normalize(uSunDir + v);
        col += uSun * pow(max(dot(n,hv),0.0), 260.0) * 2.4 * (0.35 + 0.65*uDisc) * (1.0 - 0.78*uStars);

        // foam where the water meets the stone piers
        float px = mod(p.x + ${(PIER_SPACING / 2).toFixed(1)}, ${PIER_SPACING.toFixed(1)}) - ${(PIER_SPACING / 2).toFixed(1)};
        vec2 q = abs(vec2(px, vW.z)) - vec2(1.25, 2.7);
        float dPier = length(max(q, 0.0)) + min(max(q.x,q.y), 0.0);
        float churn = fbm(p*1.7 + vec2(uTime*0.55, -uTime*0.4));
        float foam = smoothstep(1.5, 0.0, dPier + (0.55-churn)*2.2);
        foam += smoothstep(0.35, 0.0, abs(dPier - 0.3 - 0.25*sin(uTime*1.6 + floor((p.x+8.0)/16.0)*2.0))) * churn;
        float trail = smoothstep(9.0, 1.0, -px) * step(px, 0.0) * smoothstep(2.2, 0.4, abs(abs(vW.z)-2.2));
        foam += trail * smoothstep(0.55, 0.8, churn) * 0.6;
        float crest = smoothstep(0.93, 1.08, h) * smoothstep(0.55, 0.8, churn) * 0.35;
        col *= 1.0 - 0.3*smoothstep(4.0, 1.5, abs(vW.z));
        vec3 foamCol = vec3(0.82,0.88,0.86) * (0.18 + light*0.75) * (1.0 - 0.62*uStars) + uHorizon*0.12;
        col = mix(col, foamCol, clamp(foam + crest, 0.0, 0.92));

        float haze = smoothstep(180.0, 2200.0, dist);
        col = mix(col, skyBase(normalize(vec3(-v.x, 0.015, -v.z))), haze);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
