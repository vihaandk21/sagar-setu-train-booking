import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COACH_LENGTH, FIRST_CABINS, layoutFor, type Berth, type CoachDef } from "@/lib/train";
import { box, cyl, merge, mesh, std, strut } from "./util";
import { fabricTexture, floorTexture, laminateTexture, seeded, type Rand } from "./textures";

export const ACCENT = "#ff8a1f";
export const FLOOR = 1.25;
const CEIL = 3.62;
const SHUT = [0.42, 1.12, 1.82];
const OPEN = [0.42, 1.22, 2.04];

export interface Interior {
  group: THREE.Group;
  hits: THREE.Object3D[];
  anchor(no: number, out: THREE.Vector3): THREE.Vector3;
  eye(no: number): { pos: THREE.Vector3; yaw: number; pitch: number };
  setSelected(no: number | null): void;
  setOpenness(v: number): void;
  update(time: number): void;
  dispose(): void;
}

let shared: ReturnType<typeof makeShared> | null = null;
function makeShared() {
  const cloth = (c: string, s: string | null, seed: number) => std({ map: fabricTexture(c, s, seed), roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const floor = floorTexture();
  floor.repeat.set(14, 2);
  const lam = laminateTexture();
  lam.repeat.set(1, 1);
  return {
    rexine: std({ map: fabricTexture("#2e5679", null, 61), roughness: 0.55 }),
    seat: std({ map: fabricTexture("#8c3b3b", "rgba(230,200,150,.35)", 62), roughness: 0.9 }),
    accent: std({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.12, roughness: 0.6 }),
    accentFlat: new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }),
    sheets: [
      cloth("#e9e6dc", null, 63),
      cloth("#d9d2bd", "rgba(90,110,140,.35)", 64),
      cloth("#8c2f39", "rgba(235,200,120,.4)", 65),
      cloth("#4b6b57", null, 66),
      cloth("#b98232", "rgba(90,30,20,.35)", 67),
      cloth("#c9c6d4", null, 68),
    ],
    white: cloth("#eeebe2", null, 69),
    blanket: cloth("#6e4a35", null, 70),
    curtain: cloth("#9b4a3c", "rgba(240,215,160,.35)", 71),
    skin: ["#a86f4c", "#8d5a3b", "#c08a62", "#724730"].map((c) => std({ color: c, roughness: 0.7, metalness: 0 })),
    hair: std({ color: "#15100e", roughness: 0.6 }),
    greyHair: std({ color: "#8f8b86", roughness: 0.7 }),
    laminate: std({ map: lam, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }),
    ceiling: std({ color: "#d9dbd2", roughness: 0.9, side: THREE.DoubleSide, emissive: "#d9dbd2", emissiveIntensity: 0.06 }),
    floor: std({ map: floor, roughness: 0.9, metalness: 0 }),
    steel: std({ color: "#9aa0a3", metalness: 0.75, roughness: 0.4 }),
    wood: std({ color: "#7a5a3c", roughness: 0.6 }),
    tube: new THREE.MeshBasicMaterial({ color: "#fff6df" }),
    water: std({ color: "#bfe3f2", transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.3 }),
    cap: std({ color: "#1d5fb0" }),
    bags: ["#2b2b30", "#5b2f24", "#27405e", "#6a5a2e", "#4a4a4a"].map((c) => std({ color: c, roughness: 0.65 })),
    slipper: ["#2c5f8a", "#7a2e2e", "#2d2d2d"].map((c) => std({ color: c, roughness: 0.85 })),
    hit: new THREE.MeshBasicMaterial({ visible: false }),
  };
}

export function buildInterior(def: CoachDef, takenList: number[]): Interior {
  const S = (shared ??= makeShared());
  const layout = layoutFor(def.cls);
  const taken = new Set(takenList);
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const keep = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = group, shadow = true) => {
    const o = mesh(keep(g), m, shadow);
    o.castShadow = false;
    parent.add(o);
    return o;
  };
  const r = seeded(def.id.charCodeAt(0) * 31 + def.id.charCodeAt(1));
  const pick = <T,>(a: T[], rr: Rand = r) => a[Math.floor(rr() * a.length)];

  add(box(COACH_LENGTH - 0.14, 0.04, 3.14, 0, FLOOR - 0.02, 0), S.floor);
  const ceiling = new THREE.Group();
  group.add(ceiling);
  add(box(COACH_LENGTH - 0.14, 0.03, 3.16, 0, CEIL + 0.02, 0), S.ceiling, ceiling, false);
  for (let x = -9; x <= 9.1; x += 2.04) {
    add(box(0.9, 0.03, 0.09, x, CEIL - 0.02, -0.55), S.tube, ceiling, false);
    if (def.cls === "SL" || def.cls === "CC") {
      add(new THREE.TorusGeometry(0.2, 0.012, 6, 24).rotateX(Math.PI / 2).translate(x + 1, CEIL - 0.14, 0.3), S.steel, ceiling, false);
      add(merge([box(0.36, 0.012, 0.07), box(0.07, 0.012, 0.36), cyl(0.04, 0.04, 0.14, 0, 0.07, 0, 8)]).translate(x + 1, CEIL - 0.14, 0.3), S.steel, ceiling, false);
    }
  }
  // vestibule doors at both ends
  for (const s of [-1, 1]) {
    add(box(0.06, 2.3, 1.05, s * 10.0, FLOOR + 1.16, 1.02), S.laminate);
    add(box(0.06, 2.3, 1.05, s * 10.0, FLOOR + 1.16, -1.02), S.laminate);
    add(box(0.04, 0.5, 0.45, s * 9.96, FLOOR + 1.55, 1.02), S.water);
    add(box(0.55, 0.9, 0.45, s * 10.7, FLOOR + 0.45, 1.3), S.steel);
  }

  /* ---- partitions, cabin walls ---- */
  const partitions = new THREE.Group();
  partitions.position.y = FLOOR;
  group.add(partitions);
  const H = CEIL - FLOOR;
  if (def.cls === "1A") {
    let x = -9.2;
    for (const n of [...FIRST_CABINS, 0]) {
      add(box(0.06, H, 2.25, x, H / 2, 0.45), S.laminate, partitions);
      const len = n === 4 ? 2.96 : 1.8;
      if (n) {
        // corridor wall with a sliding door left open
        add(box(len * 0.3, H, 0.05, x + len * 0.15, H / 2, -0.66), S.laminate, partitions);
        add(box(len * 0.3, H, 0.05, x + len * 0.85, H / 2, -0.66), S.laminate, partitions);
        add(box(len * 0.42, 0.05, 0.05, x + len / 2, 2.05, -0.66), S.wood, partitions);
      }
      x += len;
    }
  } else if (def.cls !== "CC") {
    const bays = def.cls === "SL" ? 9 : 8;
    for (let b = 0; b <= bays; b++) {
      const x = -9.2 + b * (18.4 / bays);
      add(box(0.05, H, 1.9, x, H / 2, 0.62), S.laminate, partitions);
      add(box(0.05, H, 0.62, x, H / 2, -1.25), S.laminate, partitions);
    }
  } else {
    for (const z of [-1.3, 1.3]) {
      add(box(18.6, 0.03, 0.46, 0, FLOOR + 1.95, z), S.laminate);
      for (let x = -9; x < 9; x += 1.23) add(box(0.55, 0.24, 0.34, x + r() * 0.3, FLOOR + 2.1, z), pick(S.bags));
    }
  }

  /* ---- curtains, tables, things of a journey ---- */
  const bottle = (x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    add(cyl(0.042, 0.042, 0.19, x, y + 0.095, z, 12), S.water, parent, false);
    add(cyl(0.018, 0.042, 0.05, x, y + 0.215, z, 12), S.water, parent, false);
    add(cyl(0.02, 0.02, 0.025, x, y + 0.25, z, 10), S.cap, parent, false);
    add(cyl(0.044, 0.044, 0.06, x, y + 0.09, z, 12), S.cap, parent, false);
  };
  const slippers = (x: number, z: number, m: THREE.Material, turn: number, parent: THREE.Object3D = group) => {
    const pair = new THREE.Group();
    pair.position.set(x, FLOOR + 0.02, z);
    pair.rotation.y = turn;
    for (const s of [-0.08, 0.08]) {
      add(new THREE.CapsuleGeometry(0.052, 0.15, 3, 10).rotateZ(Math.PI / 2).scale(1, 0.3, 1).translate(s * 0.3, 0, s), m, pair);
      add(new THREE.TorusGeometry(0.048, 0.011, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(s * 0.3 + 0.03, 0.012, s), S.hair, pair);
    }
    parent.add(pair);
  };
  const curtain = (cx: number, z: number) => {
    const g = new THREE.PlaneGeometry(0.22, 1.05, 16, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 75) * 0.025 * (1 - p.getY(i) * 0.3));
    g.computeVertexNormals();
    add(g.translate(cx, 2.42, z), S.curtain);
  };
  if (def.cls !== "CC") {
    const bays = def.cls === "1A" ? 0 : def.cls === "SL" ? 9 : 8;
    for (let b = 0; b < bays; b++) {
      const bw = 18.4 / bays;
      const x = -9.2 + (b + 0.5) * bw;
      curtain(x - (def.cls === "SL" ? bw / 2 - 0.1 : 0.82), 1.5);
      curtain(x + (def.cls === "SL" ? bw / 2 - 0.1 : 0.82), 1.5);
      curtain(x - 0.8, -1.5);
      add(box(0.44, 0.035, 0.34, x, FLOOR + 0.72, 1.38), S.wood);
      if (r() < 0.65) bottle(x - 0.1 + r() * 0.1, FLOOR + 0.74, 1.36);
      if (r() < 0.4) add(cyl(0.035, 0.028, 0.08, x + 0.12, FLOOR + 0.78, 1.4), S.white);
      if (r() < 0.35) add(box(0.24, 0.015, 0.18, x + 0.04, FLOOR + 0.75, 1.3), S.sheets[1]);
      if (r() < 0.75) slippers(x + (r() - 0.5) * 0.5, -0.12 + r() * 0.4, pick(S.slipper), Math.PI / 2 + (r() - 0.5));
      for (const s of [-1, 1]) {
        if (r() < 0.6) {
          const bx = x + s * (bw / 2 - 0.34);
          add(new RoundedBoxGeometry(0.42, 0.26, 0.6, 2, 0.05).translate(bx, FLOOR + 0.14, 0.5 + r() * 0.5), pick(S.bags));
        }
        // ladder to the upper berths
        const lx = x + s * (bw / 2 - 0.07);
        add(merge([strut([lx, FLOOR + 0.5, -0.3], [lx, FLOOR + 1.95, -0.3], 0.016), strut([lx, FLOOR + 0.5, -0.12], [lx, FLOOR + 1.95, -0.12], 0.016), ...[0.7, 1.0, 1.3, 1.6].map((h) => strut([lx, FLOOR + h, -0.3], [lx, FLOOR + h, -0.12], 0.014))]), S.steel);
      }
    }
    if (def.cls === "1A") {
      let x = -9.2;
      for (const n of FIRST_CABINS) {
        const len = n === 4 ? 2.96 : 1.8;
        curtain(x + 0.2, 1.5);
        curtain(x + len - 0.2, 1.5);
        add(box(len * 0.9, 0.012, 1.9, x + len / 2, FLOOR + 0.006, 0.55), S.sheets[2]);
        add(box(0.5, 0.04, 0.36, x + len / 2, FLOOR + 0.72, 1.36), S.wood);
        bottle(x + len / 2, FLOOR + 0.74, 1.34);
        slippers(x + len / 2, 0.3, pick(S.slipper), Math.PI / 2);
        x += len;
      }
    }
  } else {
    for (let x = -9.4; x < 9.5; x += 1.6) {
      curtain(x, 1.5);
      curtain(x, -1.5);
    }
  }

  /* ---- berths ---- */
  const hits: THREE.Object3D[] = [];
  const nodes = new Map<number, { b: Berth; node: THREE.Group; mattress: THREE.Mesh; base: THREE.Material; frame: THREE.Group }>();
  const chair = def.cls === "CC";

  const sleeperSheet = (len: number, variant: number) => {
    const g = new THREE.PlaneGeometry(len - 0.42, 0.6, 46, 18).rotateX(-Math.PI / 2).translate(-0.2, 0, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    const bump = (u: number, c: number, w: number, h: number) => h * Math.exp(-((u - c) * (u - c)) / (w * w));
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) + len / 2) / len; // 0 feet, 1 head
      const v = p.getZ(i);
      const centre = variant === 1 ? bump(u, 0.33, 0.14, 0.07) : variant === 2 ? -0.04 : 0;
      const body = bump(u, 0.08, 0.05, 0.1) + bump(u, 0.27, 0.16, 0.11) + bump(u, 0.48, 0.1, 0.17) + bump(u, 0.68, 0.1, 0.2) + (variant === 1 ? bump(u, 0.33, 0.07, 0.1) : 0);
      const half = 0.1 + bump(u, 0.68, 0.14, 0.11) + bump(u, 0.47, 0.12, 0.09) + 0.03;
      const k = Math.max(0, 1 - Math.pow(Math.abs(v - centre) / half, 2));
      const fold = 0.008 * Math.sin(u * 37 + v * 22 + variant * 2) + 0.006 * Math.sin(u * 13 - v * 41);
      p.setY(i, 0.012 + body * Math.sqrt(k) + fold);
    }
    g.computeVertexNormals();
    return keep(g);
  };
  const sheetCache = new Map<string, THREE.BufferGeometry>();
  const sheetFor = (len: number, v: number) => {
    const k = `${len}-${v}`;
    let g = sheetCache.get(k);
    if (!g) sheetCache.set(k, (g = sleeperSheet(len, v)));
    return g;
  };
  const headGeo = keep(new THREE.SphereGeometry(0.105, 18, 14));
  const hairGeo = keep(new THREE.SphereGeometry(0.114, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const pillowGeo = keep(new RoundedBoxGeometry(0.3, 0.09, 0.46, 3, 0.04));
  const stackGeo = keep(new RoundedBoxGeometry(0.42, 0.035, 0.46, 2, 0.015));
  const hitMain = new Map<string, THREE.BufferGeometry>();

  for (const b of layout) {
    const node = new THREE.Group();
    node.position.set(b.x, FLOOR + SHUT[b.tier], b.z);
    group.add(node);
    const frame = new THREE.Group();
    frame.visible = false;
    node.add(frame);
    const rb = seeded(b.no * 977 + def.id.charCodeAt(1) * 13);
    let mattress: THREE.Mesh;

    if (!chair) {
      const along = b.face === 0; // side berths run along the coach
      const len = along ? b.w : b.d;
      const wid = along ? b.d : b.w;
      const body = new THREE.Group();
      body.rotation.y = along ? Math.PI : -Math.PI / 2; // +u is the head end
      node.add(body);
      mattress = add(new RoundedBoxGeometry(len, 0.12, wid, 2, 0.04).translate(0, -0.06, 0), S.rexine, body);
      add(box(len + 0.02, 0.035, wid + 0.02, 0, -0.135, 0), S.steel, body);
      for (const s of [-1, 1]) {
        frame.add(mesh(keep(box(along ? len : 0.045, 0.045, along ? 0.045 : len, along ? 0 : s * (wid / 2), 0.012, along ? s * (wid / 2) : 0)), S.accentFlat, false));
        frame.add(mesh(keep(box(along ? 0.045 : wid, 0.045, along ? wid : 0.045, along ? s * (len / 2) : 0, 0.012, along ? 0 : s * (len / 2))), S.accentFlat, false));
      }
      if (b.tier > 0) {
        // chains holding the berth
        for (const u of [-len / 2 + 0.2, len / 2 - 0.2]) add(strut([u, -0.05, wid / 2], [u, 0.62, wid / 2 - 0.04], 0.008, 4), S.steel, body, false);
      }
      if (taken.has(b.no)) {
        const variant = Math.floor(rb() * 3);
        add(sheetFor(len, variant), pick(S.sheets, rb), body);
        add(pillowGeo, S.white, body).position.set(len / 2 - 0.2, 0.045, 0);
        const head = add(headGeo, pick(S.skin, rb), body);
        head.position.set(len / 2 - 0.27, 0.17, (rb() - 0.5) * 0.08);
        head.scale.set(1.1, 0.95, 0.92);
        const hair = add(hairGeo, rb() < 0.18 ? S.greyHair : S.hair, body);
        hair.position.copy(head.position);
        hair.rotation.set((rb() - 0.5) * 0.3, 0, -0.95);
        // closed eyes, nose, lips and an ear
        const { x, y, z } = head.position;
        for (const s of [-0.033, 0.033]) {
          add(box(0.006, 0.004, 0.028, x + 0.012, y + 0.098, z + s), S.hair, body);
          add(new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1.3, 0.5).translate(x, y - 0.01, z + s * 2.9), S.skin[0], body);
        }
        add(new THREE.ConeGeometry(0.015, 0.05, 6).rotateZ(1.3).translate(x - 0.025, y + 0.102, z), S.skin[1], body);
        add(box(0.008, 0.004, 0.032, x - 0.062, y + 0.082, z), S.skin[3], body);
        if (rb() < 0.35) add(new THREE.CapsuleGeometry(0.038, 0.34, 4, 8).rotateZ(Math.PI / 2).translate(0.12, 0.2, 0.1), pick(S.skin, rb), body);
      } else {
        const fx = len / 2 - 0.66;
        for (let k = 0; k < 2; k++) add(stackGeo, S.white, body).position.set(fx, 0.02 + k * 0.036, (rb() - 0.5) * 0.03);
        const bl = add(stackGeo, S.blanket, body);
        bl.position.set(fx, 0.105, 0);
        bl.scale.set(0.86, 1.5, 0.9);
        add(pillowGeo, S.white, body).position.set(len / 2 - 0.2, 0.045, 0);
      }
    } else {
      // reclining chair, facing the engine
      const g = node;
      mattress = add(new RoundedBoxGeometry(0.52, 0.14, 0.46, 2, 0.05).translate(0.04, 0.03, 0), S.seat, g);
      const back = add(new RoundedBoxGeometry(0.13, 0.8, 0.46, 2, 0.05), S.seat, g);
      back.position.set(-0.27, 0.45, 0);
      back.rotation.z = 0.16;
      add(box(0.11, 0.1, 0.4, -0.29, 0.84, 0), S.white, g).rotation.z = 0;
      add(box(0.46, 0.05, 0.05, 0, 0.22, 0.245), S.steel, g);
      add(box(0.46, 0.05, 0.05, 0, 0.22, -0.245), S.steel, g);
      add(box(0.09, 0.4, 0.09, 0, -0.22, 0), S.steel, g);
      for (const s of [-1, 1]) {
        frame.add(mesh(keep(box(0.6, 0.035, 0.035, 0, 0.12, s * 0.25)), S.accentFlat, false));
      }
      if (taken.has(b.no)) {
        const top = pick(S.sheets, rb);
        const torso = add(new THREE.CapsuleGeometry(0.155, 0.34, 4, 12).scale(0.8, 1, 1.15), top, g);
        torso.position.set(-0.12, 0.43, 0);
        torso.rotation.z = 0.16;
        const head = add(headGeo, pick(S.skin, rb), g);
        head.position.set(-0.17, 0.85, (rb() - 0.5) * 0.1);
        head.rotation.x = (rb() - 0.5) * 0.6;
        const hair = add(hairGeo, rb() < 0.18 ? S.greyHair : S.hair, g);
        hair.position.copy(head.position);
        hair.rotation.z = 0.5;
        for (const s of [-0.1, 0.1]) {
          add(new THREE.CapsuleGeometry(0.075, 0.28, 3, 8).rotateZ(Math.PI / 2).translate(0.1, 0.15, s), S.bags[s > 0 ? 0 : 2], g);
          add(new THREE.CapsuleGeometry(0.06, 0.34, 3, 8).translate(0.3, -0.12, s), S.bags[s > 0 ? 0 : 2], g);
          add(new THREE.CapsuleGeometry(0.045, 0.34, 3, 8).rotateZ(1.2).translate(-0.04, 0.34, s * 2), top, g);
        }
      } else {
        add(box(0.2, 0.03, 0.24, 0.02, 0.115, 0), S.white, g);
      }
    }

    const hk = chair ? "c" : `${b.w}-${b.d}`;
    let hg = hitMain.get(hk);
    if (!hg) hitMain.set(hk, (hg = keep(chair ? box(0.62, 0.9, 0.48, -0.05, 0.35, 0) : box(b.w, 0.34, b.d, 0, 0.04, 0))));
    const hit = new THREE.Mesh(hg, S.hit);
    hit.userData.berth = b.no;
    node.add(hit);
    hits.push(hit);
    nodes.set(b.no, { b, node, mattress, base: mattress.material as THREE.Material, frame });
  }

  /* ---- the passenger's own corner ---- */
  const kit = new THREE.Group();
  group.add(kit);
  const marker = new THREE.Group();
  add(new THREE.ConeGeometry(0.16, 0.34, 4).rotateX(Math.PI), S.accentFlat, marker, false);
  group.add(marker);
  let selected: number | null = null;
  let openness = 0;
  const kitBottle = new THREE.Group();
  bottle(0, 0, 0, kitBottle);
  const kitSlippers = new THREE.Group();
  slippers(0, 0, S.slipper[0], 0, kitSlippers);
  kit.add(kitBottle, kitSlippers);

  const tierY = (t: number) => FLOOR + SHUT[t] + (OPEN[t] - SHUT[t]) * openness;
  const place = () => {
    const n = selected === null ? null : nodes.get(selected);
    kit.visible = marker.visible = !!n;
    if (!n) return;
    const { b } = n;
    const y = chair ? FLOOR + 0.5 : tierY(b.tier);
    if (chair) {
      kitBottle.position.set(b.x + 0.38, FLOOR, b.z + 0.14);
      kitSlippers.position.set(b.x + 0.42, 0, b.z - 0.08);
    } else if (b.face === 0) {
      kitBottle.position.set(b.x + 0.1, y, b.z - 0.23);
      kitSlippers.position.set(b.x - 0.2, 0, -0.75);
    } else {
      kitBottle.position.set(b.x - b.face * 0.23, y, b.z + 0.18);
      kitSlippers.position.set(b.x - b.face * 0.5, 0, 0.42);
      kitSlippers.rotation.y = 0;
    }
    marker.position.set(b.x, y + (chair ? 1.25 : 0.55), b.z + (b.face === 0 ? 0 : 0.35));
  };

  /* ---- join static pieces that share a material, to keep drawing light ---- */
  const flatten = (container: THREE.Object3D, roots: THREE.Object3D[], skip: THREE.Object3D[]) => {
    group.updateMatrixWorld(true);
    const inv = container.matrixWorld.clone().invert();
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const found: THREE.Mesh[] = [];
    for (const root of roots)
      root.traverse((o) => {
        if (o instanceof THREE.Mesh && !skip.includes(o) && o.material !== S.hit) found.push(o);
      });
    for (const o of found) {
      const m = o.material as THREE.Material;
      const list = byMat.get(m) ?? [];
      list.push(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));
      byMat.set(m, list);
      o.removeFromParent();
    }
    for (const [m, list] of byMat) add(merge(list), m, container);
  };
  for (const n of nodes.values()) {
    const frameParts = [...n.frame.children];
    flatten(n.node, [n.node], [n.mattress, ...frameParts]);
  }
  flatten(
    group,
    group.children.filter((c) => c !== ceiling && c !== partitions && c !== kit && c !== marker && !hits.some((h) => h.parent === c)),
    [],
  );
  flatten(ceiling, [ceiling], []);
  flatten(partitions, [partitions], []);

  return {
    group,
    hits,
    anchor(no, out) {
      const n = nodes.get(no)!;
      const { b, node } = n;
      return out.set(b.x, node.position.y + (chair ? 0.95 : 0.1), b.face === 0 || chair ? b.z : b.z + 0.68);
    },
    eye(no) {
      const { b } = nodes.get(no)!;
      const base = FLOOR + (chair ? 0 : SHUT[b.tier]);
      if (chair) {
        const side = b.z > 0 ? 1 : -1;
        return { pos: new THREE.Vector3(b.x - 0.05, base + 1.5, b.z - side * 0.42), yaw: side > 0 ? 0.92 : 2.22, pitch: -0.27 };
      }
      if (b.face === 0) return { pos: new THREE.Vector3(b.x - b.w / 2 + 0.3, base + 0.52, b.z + 0.05), yaw: 2.05, pitch: -0.24 };
      return { pos: new THREE.Vector3(b.x - b.face * 0.08, base + (b.tier === 2 ? 0.42 : 0.52), b.z - 0.66), yaw: b.face * -0.6, pitch: -0.34 };
    },
    setSelected(no) {
      selected = no;
      for (const [k, n] of nodes) {
        const on = k === no;
        n.mattress.material = on ? S.accent : n.base;
        n.frame.visible = on;
      }
      place();
    },
    setOpenness(v) {
      openness = v;
      for (const n of nodes.values()) if (!chair) n.node.position.y = tierY(n.b.tier);
      for (const n of nodes.values()) if (chair) n.node.position.y = FLOOR + 0.45;
      ceiling.visible = v < 0.03;
      partitions.scale.y = 1 - 0.58 * v;
      place();
      marker.visible = selected !== null && v > 0.5;
    },
    update(time) {
      marker.rotation.y = time * 1.6;
      marker.children[0].position.y = Math.sin(time * 3) * 0.05;
    },
    dispose() {
      for (const g of geos) g.dispose();
    },
  };
}
