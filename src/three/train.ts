import * as THREE from "three";
import { CLASSES, COACHES, COACH_LENGTH, type ClassKey, type CoachDef } from "@/lib/train";
import { box, cyl, merge, mesh, std, strut } from "./util";
import {
  COACH_WALL_H,
  COACH_Y0,
  DOOR_X,
  canvasTexture,
  coachSideTexture,
  engineTexture,
  fabricTexture,
  laminateTexture,
  roofTexture,
  rustTexture,
  windowGlowTexture,
  windowsFor,
} from "./textures";

export const RAIL_Y = 5.5;
export const coachX = (i: number) => -(9.8 + 0.6 + COACH_LENGTH / 2 + i * (COACH_LENGTH + 1));
export const TRAIN_REAR = coachX(COACHES.length - 1) - COACH_LENGTH / 2;

export interface TrainMaterials {
  steel: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  rusty: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  cream: THREE.MeshStandardMaterial;
  inner: THREE.MeshStandardMaterial;
  glassGlow: THREE.Texture;
}

export function trainMaterials(): TrainMaterials {
  const rust = rustTexture();
  return {
    steel: std({ color: "#8b8d8c", metalness: 0.7, roughness: 0.45 }),
    dark: std({ color: "#3a3733", map: rust, metalness: 0.35, roughness: 0.8 }),
    rusty: std({ color: "#b39a88", map: rust, metalness: 0.3, roughness: 0.85 }),
    black: std({ color: "#17181a", roughness: 0.9 }),
    cream: std({ color: "#cfc7ab", roughness: 0.7 }),
    inner: std({ map: laminateTexture(), roughness: 0.85, metalness: 0 }),
    glassGlow: windowGlowTexture(),
  };
}

/* ---------- wheels: one instanced mesh for the whole train ---------- */
export class Wheels {
  private spots: Array<[number, number, number]> = [];
  mesh!: THREE.InstancedMesh;
  static R = 0.47;
  add(x: number, z: number) {
    this.spots.push([x, Wheels.R, z]);
  }
  build() {
    const face = canvasTexture(128, 128, (g, r) => {
      g.fillStyle = "#4a4038";
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = "#a69a8c";
      g.lineWidth = 7;
      g.beginPath();
      g.arc(64, 64, 58, 0, 7);
      g.stroke();
      g.fillStyle = "#1c1815";
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(64 + Math.cos(i * 1.047) * 34, 64 + Math.sin(i * 1.047) * 34, 10, 0, 7);
        g.fill();
      }
      g.fillStyle = "#8a7a68";
      g.beginPath();
      g.arc(64, 64, 15, 0, 7);
      g.fill();
      for (let i = 0; i < 600; i++) {
        g.fillStyle = `rgba(120,60,25,${r() * 0.6})`;
        g.fillRect(r() * 128, r() * 128, 2, 2);
      }
    });
    const geo = new THREE.CylinderGeometry(Wheels.R, Wheels.R, 0.14, 20).rotateX(Math.PI / 2);
    const rim = std({ color: "#55483d", metalness: 0.5, roughness: 0.6 });
    const side = std({ map: face, metalness: 0.4, roughness: 0.6 });
    this.mesh = new THREE.InstancedMesh(geo, [rim, side, side], this.spots.length);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.roll(0);
    return this.mesh;
  }
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private axis = new THREE.Vector3(0, 0, 1);
  roll(dist: number) {
    this.q.setFromAxisAngle(this.axis, -dist / Wheels.R);
    this.spots.forEach((spot, i) => {
      this.m.compose(this.p.set(...spot), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function bogie(cx: number, axles: number[], mats: TrainMaterials, wheels: Wheels, worldX: number) {
  const g: THREE.BufferGeometry[] = [];
  const half = Math.max(...axles.map(Math.abs)) + 0.55;
  for (const z of [-1.08, 1.08]) {
    g.push(box(half * 2, 0.2, 0.14, cx, 0.68, z));
    g.push(box(half * 0.9, 0.16, 0.14, cx, 0.36, z));
    for (const a of axles) {
      g.push(box(0.34, 0.32, 0.24, cx + a, 0.47, z));
      g.push(cyl(0.09, 0.09, 0.3, cx + a - 0.25, 0.86, z, 8));
      g.push(cyl(0.09, 0.09, 0.3, cx + a + 0.25, 0.86, z, 8));
    }
    g.push(cyl(0.16, 0.16, 0.42, cx, 0.72, z, 10));
  }
  g.push(box(0.5, 0.2, 2.2, cx, 0.78, 0));
  for (const a of axles) {
    g.push(cyl(0.08, 0.08, 1.7, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(cx + a, 0.47, 0));
    wheels.add(worldX + cx + a, -0.84);
    wheels.add(worldX + cx + a, 0.84);
  }
  return mesh(merge(g), mats.dark);
}

/* ---------- the green diesel engine ---------- */
export interface EngineModel {
  group: THREE.Group;
  lampMat: THREE.MeshBasicMaterial;
  beams: THREE.MeshBasicMaterial[];
  spot: THREE.SpotLight;
  cabGlass: THREE.MeshStandardMaterial;
  exhaust: THREE.Vector3;
}

export function buildEngine(mats: TrainMaterials, wheels: Wheels): EngineModel {
  const group = new THREE.Group();
  const paint = (t: THREE.Texture) => std({ map: t, metalness: 0.3, roughness: 0.55 });
  const hoodMat = paint(engineTexture("hood"));
  const plain = paint(engineTexture("plain"));
  const cabTex = engineTexture("cab");
  cabTex.repeat.set(1 / 4.2, 1 / 2.7);
  cabTex.offset.set(-3.4 / 4.2, -1.42 / 2.7);
  const cabMat = paint(cabTex);
  const yellow = std({ color: "#c99a34", map: rustTexture(), roughness: 0.6 });
  const red = std({ color: "#8e3226", roughness: 0.7 });

  // frame and running board
  group.add(mesh(merge([box(18.6, 0.34, 3.0, 0, 1.25, 0)]), mats.dark));
  group.add(mesh(merge([box(18.62, 0.09, 3.04, 0, 1.37, 0)]), yellow));
  // long hood with doors and louvres
  group.add(mesh(box(12.6, 2.2, 2.25, -2.9, 2.5, 0), [plain, plain, plain, plain, hoodMat, hoodMat]));
  group.add(mesh(box(12.6, 0.22, 1.9, -2.9, 3.7, 0), plain));
  group.add(mesh(box(3.0, 1.35, 2.85, -7.7, 3.35, 0), [plain, plain, plain, plain, hoodMat, hoodMat]));
  const top: THREE.BufferGeometry[] = [];
  for (const x of [-8.5, -6.9]) top.push(cyl(0.66, 0.72, 0.22, x, 4.12, 0, 22));
  top.push(box(1.1, 0.5, 0.9, -1.2, 3.98, 0), box(2.4, 0.2, 1.3, 1.4, 3.9, 0));
  top.push(cyl(0.07, 0.07, 0.3, 4.4, 4.28, 0.6), box(0.5, 0.14, 0.14, 4.55, 4.45, 0.6));
  group.add(mesh(merge(top), mats.dark));
  group.add(mesh(cyl(0.26, 0.3, 0.45, -1.2, 4.38, 0), mats.black));

  // cab, with sloped windscreen
  const cab = new THREE.Shape();
  cab.moveTo(3.4, 1.42);
  cab.lineTo(7.55, 1.42);
  cab.lineTo(7.55, 2.8);
  cab.lineTo(7.1, 3.85);
  cab.quadraticCurveTo(6.8, 4.15, 6.3, 4.15);
  cab.lineTo(3.4, 4.15);
  cab.closePath();
  group.add(mesh(new THREE.ExtrudeGeometry(cab, { depth: 3.02, bevelEnabled: false }).translate(0, 0, -1.51), [cabMat, plain]));
  const cabGlass = std({ color: "#15232b", metalness: 0.8, roughness: 0.12, emissive: "#ffca78", emissiveIntensity: 0 });
  const slope = Math.atan2(0.45, 1.05);
  for (const z of [-0.72, 0.72]) {
    const w = mesh(box(0.04, 0.78, 1.18), cabGlass, false);
    w.position.set(7.37, 3.33, z);
    w.rotation.z = slope;
    group.add(w);
  }
  for (const z of [-1.52, 1.52]) {
    for (const x of [4.45, 5.95]) group.add(mesh(box(1.05, 0.72, 0.03, x, 3.35, z), cabGlass, false));
  }
  // short nose
  group.add(mesh(box(1.55, 1.15, 2.5, 8.3, 2.0, 0), plain));
  group.add(mesh(box(1.57, 0.2, 2.52, 8.3, 1.75, 0), yellow));

  // buffer beams, buffers, couplers, cowcatcher
  const beam: THREE.BufferGeometry[] = [box(0.3, 0.48, 3.05, 9.3, 1.15, 0), box(0.3, 0.48, 3.05, -9.3, 1.15, 0)];
  group.add(mesh(merge(beam), red));
  const metal: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (const z of [-0.98, 0.98]) {
      metal.push(strut([s * 9.4, 1.1, z], [s * 9.8, 1.1, z], 0.1, 10));
      metal.push(cyl(0.24, 0.24, 0.08, 0, 0, 0, 18).rotateZ(Math.PI / 2).translate(s * 9.82, 1.1, z));
    }
    metal.push(box(0.5, 0.18, 0.3, s * 9.55, 0.95, 0));
  }
  for (let z = -1.3; z <= 1.31; z += 0.325) metal.push(strut([9.15, 1.0, z], [9.55, 0.22, z * 1.04], 0.045));
  metal.push(strut([9.55, 0.24, -1.36], [9.55, 0.24, 1.36], 0.07));
  group.add(mesh(merge(metal), mats.dark));

  // handrails along the walkway, steps and horns
  const rails: THREE.BufferGeometry[] = [];
  for (const z of [-1.47, 1.47]) {
    rails.push(strut([-9.1, 2.45, z], [3.3, 2.45, z], 0.035));
    for (let x = -9.1; x <= 3.4; x += 1.55) rails.push(strut([x, 1.4, z], [x, 2.45, z], 0.03));
    for (const x of [-9.0, 7.7]) {
      rails.push(box(0.5, 0.05, 0.35, x, 0.75, z), box(0.5, 0.05, 0.35, x, 0.45, z));
      rails.push(strut([x - 0.28, 0.4, z], [x - 0.28, 2.6, z], 0.03), strut([x + 0.28, 0.4, z], [x + 0.28, 2.6, z], 0.03));
    }
  }
  for (const z of [-1.1, 1.1]) rails.push(strut([8.0, 2.62, z], [9.0, 2.62, z], 0.03), strut([9.0, 2.62, z], [9.0, 1.5, z], 0.03));
  group.add(mesh(merge(rails), mats.cream));

  // fuel tank and air reservoirs
  const tank: THREE.BufferGeometry[] = [box(5.0, 0.55, 2.5, 0, 0.82, 0)];
  for (const z of [-1.12, 1.12]) tank.push(cyl(0.3, 0.3, 4.6, 0, 0, 0, 14).rotateZ(Math.PI / 2).translate(0, 0.72, z));
  group.add(mesh(merge(tank), mats.dark));
  group.add(bogie(5.9, [-1.75, 0, 1.75], mats, wheels, 0));
  group.add(bogie(-5.9, [-1.75, 0, 1.75], mats, wheels, 0));

  // headlights
  const lampMat = new THREE.MeshBasicMaterial({ color: "#fff6da" });
  const lamps: THREE.BufferGeometry[] = [];
  const housings: THREE.BufferGeometry[] = [];
  const lamp = (x: number, y: number, z: number, r: number) => {
    lamps.push(new THREE.CircleGeometry(r, 18).rotateY(Math.PI / 2).translate(x + 0.07, y, z));
    housings.push(cyl(r + 0.05, r + 0.05, 0.12, 0, 0, 0, 18).rotateZ(Math.PI / 2).translate(x, y, z));
  };
  lamp(7.28, 3.95, -0.17, 0.13);
  lamp(7.28, 3.95, 0.17, 0.13);
  lamp(9.08, 2.25, -0.75, 0.14);
  lamp(9.08, 2.25, 0.75, 0.14);
  group.add(mesh(merge(housings), mats.black));
  group.add(new THREE.Mesh(merge(lamps), lampMat));

  const beamTex = canvasTexture(8, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#fff");
    gr.addColorStop(1, "#000");
    g.fillStyle = gr;
    g.fillRect(0, 0, 8, 256);
  });
  const beams: THREE.MeshBasicMaterial[] = [];
  for (const [len, rad] of [
    [30, 3.2],
    [18, 1.4],
  ]) {
    const m = new THREE.MeshBasicMaterial({
      color: "#ffedba",
      alphaMap: beamTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 24, 1, true).translate(0, -len / 2, 0).rotateZ(Math.PI / 2), m);
    cone.position.set(9.2, 2.9, 0);
    cone.rotation.z = -0.045;
    group.add(cone);
    beams.push(m);
  }
  const spot = new THREE.SpotLight("#ffe7b0", 0, 90, 0.36, 0.5, 1.2);
  spot.position.set(9.4, 3.6, 0);
  spot.target.position.set(34, -0.4, 0);
  group.add(spot, spot.target);

  return { group, lampMat, beams, spot, cabGlass, exhaust: new THREE.Vector3(-1.2, RAIL_Y + 4.7, 0) };
}

/* ---------- blue coaches ---------- */
const ROOF_Y = COACH_Y0 + COACH_WALL_H;

function wallShape(cls: ClassKey, inner: boolean) {
  const h = inner ? COACH_WALL_H - 0.02 : COACH_WALL_H;
  const half = COACH_LENGTH / 2 - (inner ? 0.06 : 0);
  const s = new THREE.Shape();
  s.moveTo(-half, COACH_Y0);
  s.lineTo(half, COACH_Y0);
  s.lineTo(half, COACH_Y0 + h);
  s.lineTo(-half, COACH_Y0 + h);
  s.closePath();
  const holes: Array<[number, number, number, number]> = [...windowsFor(cls), [-DOOR_X, 0.42, 2.45, 2.95], [DOOR_X, 0.42, 2.45, 2.95]];
  for (const [cx, w, y0, y1] of holes) {
    const p = new THREE.Path();
    p.moveTo(cx - w / 2, y0);
    p.lineTo(cx - w / 2, y1);
    p.lineTo(cx + w / 2, y1);
    p.lineTo(cx + w / 2, y0);
    p.closePath();
    s.holes.push(p);
  }
  return s;
}

function arc(z: number) {
  const k = Math.min(1, Math.abs(z) / 1.64);
  return ROOF_Y + 0.62 * Math.sqrt(1 - Math.pow(k, 2.4));
}
function roofGeometry(len: number, halfW: number, lift: number) {
  const g = new THREE.PlaneGeometry(len, 2, 1, 28);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i); // -1..1 across
    const z = -t * halfW;
    p.setXYZ(i, p.getX(i), arc((z / halfW) * 1.64) + lift, z);
  }
  g.computeVertexNormals();
  return g;
}

export class CoachModel {
  group = new THREE.Group();
  private near = new THREE.Group();
  private roof = new THREE.Group();
  private fading: THREE.MeshStandardMaterial[] = [];
  private endMats: THREE.Material[] = [];
  private glass: THREE.Mesh[] = [];
  private inners = new THREE.Group();
  private nearInner: THREE.Mesh;
  glassDark: THREE.MeshStandardMaterial;
  private glassClear: THREE.MeshStandardMaterial;
  private interior: THREE.Object3D | null = null;
  openness = 0;
  hit: THREE.Mesh;

  constructor(
    public def: CoachDef,
    index: number,
    mats: TrainMaterials,
    wheels: Wheels,
  ) {
    const { cls, id } = def;
    const x0 = coachX(index);
    this.group.position.x = x0;

    const tex = coachSideTexture(cls, id, CLASSES[cls].name, index + 1);
    tex.repeat.set(1 / COACH_LENGTH, 1 / COACH_WALL_H);
    tex.offset.set(0.5, -COACH_Y0 / COACH_WALL_H);
    const paint = () => std({ map: tex, metalness: 0.25, roughness: 0.58 });
    const nearMat = paint();
    const farMat = paint();
    const roofMat = std({ map: roofTexture(50 + index), roughness: 0.85, metalness: 0.3, side: THREE.DoubleSide });
    const barMat = std({ color: "#6d6259", metalness: 0.6, roughness: 0.5 });
    this.glassDark = std({
      color: "#1b2c36",
      metalness: 0.75,
      roughness: 0.14,
      transparent: true,
      opacity: cls === "SL" ? 0.82 : 0.92,
      emissive: "#ffffff",
      emissiveMap: mats.glassGlow,
      emissiveIntensity: 0,
    });
    this.glassClear = std({ color: "#9fc3cc", metalness: 0.2, roughness: 0.05, transparent: true, opacity: cls === "SL" ? 0.04 : 0.12, depthWrite: false });
    this.fading.push(nearMat, roofMat);

    // walls, glass and window bars
    const outer = new THREE.ShapeGeometry(wallShape(cls, false));
    this.near.add(mesh(outer.clone().translate(0, 0, 1.62), nearMat));
    this.group.add(mesh(outer.rotateY(Math.PI).translate(0, 0, -1.62), farMat));
    const windows = [...windowsFor(cls), [-DOOR_X, 0.42, 2.45, 2.95], [DOOR_X, 0.42, 2.45, 2.95]];
    for (const side of [1, -1]) {
      const panes: THREE.BufferGeometry[] = [];
      const bars: THREE.BufferGeometry[] = [];
      for (const [cx, w, y0, y1] of windows) {
        const pane = new THREE.PlaneGeometry(w, y1 - y0);
        if (side < 0) pane.rotateY(Math.PI);
        panes.push(pane.translate(cx, (y0 + y1) / 2, side * 1.59));
        if (cls === "SL") {
          for (let y = y0 + 0.11; y < y1 - 0.04; y += 0.13) bars.push(box(w, 0.018, 0.018, cx, y, side * 1.615));
        }
        bars.push(box(w + 0.1, 0.04, 0.08, cx, y0, side * 1.62), box(w + 0.14, 0.035, 0.1, cx, y1 + 0.04, side * 1.63));
      }
      const gm = new THREE.Mesh(merge(panes), this.glassDark);
      const bm = mesh(merge(bars), barMat, false);
      this.glass.push(gm);
      (side > 0 ? this.near : this.group).add(gm, bm);
    }
    this.fading.push(barMat);

    // inside faces of the walls
    const innerMat = mats.inner;
    const nearInnerMat = innerMat.clone();
    this.fading.push(nearInnerMat);
    const innerGeo = new THREE.ShapeGeometry(wallShape(cls, true));
    this.inners.add(mesh(innerGeo.clone().translate(0, 0, -1.565), innerMat));
    this.nearInner = mesh(innerGeo.rotateY(Math.PI).translate(0, 0, 1.565), nearInnerMat);
    this.near.add(this.nearInner);
    this.nearInner.visible = false;
    this.inners.visible = false;
    this.group.add(this.inners);

    // hinge the near wall at its foot
    this.near.children.forEach((c) => c.position.set(0, -COACH_Y0, -1.62));
    this.near.position.set(0, COACH_Y0, 1.62);
    this.group.add(this.near);

    // roof with vents
    this.roof.add(mesh(roofGeometry(COACH_LENGTH, 1.66, 0), roofMat));
    const ventMat = std({ color: "#857d6e", roughness: 0.9 });
    const vents: THREE.BufferGeometry[] = [];
    for (let x = -9; x <= 9.1; x += 3) {
      if (cls === "SL") vents.push(cyl(0.16, 0.24, 0.16, x, arc(0) + 0.05, 0), cyl(0.12, 0.12, 0.16, x + 1.5, arc(0.7) + 0.03, 0.7));
      else vents.push(box(2.1, 0.16, 1.5, x, arc(0.5) + 0.04, 0));
    }
    vents.push(box(COACH_LENGTH - 1, 0.05, 0.06, 0, arc(1.1) + 0.02, 1.1), box(COACH_LENGTH - 1, 0.05, 0.06, 0, arc(1.1) + 0.02, -1.1));
    this.roof.add(mesh(merge(vents), ventMat));
    this.fading.push(ventMat);
    this.group.add(this.roof);

    // ends, gangway bellows
    const endShape = new THREE.Shape();
    endShape.moveTo(-1.64, COACH_Y0);
    endShape.lineTo(1.64, COACH_Y0);
    for (let i = 0; i <= 24; i++) {
      const z = 1.64 - (i / 24) * 3.28;
      endShape.lineTo(z, arc(z));
    }
    endShape.closePath();
    const endMat = std({ color: "#24466e", map: fabricTexture("#d8d8d8", null, 4), roughness: 0.65, side: THREE.DoubleSide, transparent: true });
    this.endMats.push(endMat);
    for (const s of [-1, 1]) {
      this.group.add(mesh(new THREE.ShapeGeometry(endShape).rotateY(Math.PI / 2).translate(s * (COACH_LENGTH / 2), 0, 0), endMat));
      const bellows: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 4; k++) bellows.push(box(0.09, k % 2 ? 2.2 : 2.36, k % 2 ? 1.24 : 1.4, s * (COACH_LENGTH / 2 + 0.07 + k * 0.12), 2.35, 0));
      this.group.add(mesh(merge(bellows), mats.black));
    }

    // underframe, tanks, battery boxes, buffers
    const under: THREE.BufferGeometry[] = [box(COACH_LENGTH - 0.1, 0.22, 3.16, 0, 1.13, 0)];
    under.push(box(2.6, 0.5, 2.5, -1.8, 0.77, 0), box(1.6, 0.42, 2.3, 1.2, 0.8, 0));
    under.push(cyl(0.34, 0.34, 2.6, 0, 0, 0).rotateZ(Math.PI / 2).translate(3.7, 0.72, 0.7));
    under.push(cyl(0.34, 0.34, 2.6, 0, 0, 0).rotateZ(Math.PI / 2).translate(3.7, 0.72, -0.7));
    for (const s of [-1, 1]) under.push(box(0.55, 0.16, 0.24, s * (COACH_LENGTH / 2 + 0.3), 1.0, 0));
    this.group.add(mesh(merge(under), mats.dark));
    this.group.add(bogie(-7.6, [-1.28, 1.28], mats, wheels, x0));
    this.group.add(bogie(7.6, [-1.28, 1.28], mats, wheels, x0));

    this.hit = new THREE.Mesh(new THREE.BoxGeometry(COACH_LENGTH, 3.4, 3.4).translate(0, 2.6, 0), new THREE.MeshBasicMaterial());
    this.hit.visible = false;
    this.hit.userData.coach = id;
    this.group.add(this.hit);
  }

  setInterior(obj: THREE.Object3D | null) {
    if (this.interior) this.group.remove(this.interior);
    this.interior = obj;
    if (obj) this.group.add(obj);
    this.inners.visible = !!obj;
    this.nearInner.visible = !!obj;
    for (const g of this.glass) g.material = obj ? this.glassClear : this.glassDark;
  }

  setOpen(v: number) {
    this.openness = v;
    const e = v * v * (3 - 2 * v);
    this.near.rotation.x = e * 1.9;
    this.near.position.y = COACH_Y0 - e * 0.25;
    this.roof.position.y = e * 3.4;
    this.roof.position.z = -e * 1.2;
    const gone = v > 0.96;
    this.near.visible = !gone;
    this.roof.visible = !gone;
    for (const m of this.fading) {
      const transparent = v > 0.001;
      if (m.transparent !== transparent) {
        m.transparent = transparent;
        m.needsUpdate = true;
      }
      m.opacity = 1 - Math.max(0, (e - 0.25) / 0.75);
    }
    for (const m of this.endMats) m.opacity = 1 - 0.8 * e;
  }
}
