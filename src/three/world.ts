import * as THREE from "three";
import { box, cyl, merge, mesh, std, strut } from "./util";
import { canvasTexture, rustTexture, seeded, stoneTexture, woodTexture } from "./textures";
import { PIER_SPACING } from "./sky";
import { RAIL_Y } from "./train";

const SPANS = 92;
const FIRST = -74;

/** A long, low bridge. It is one span, repeated, and slid along as the train rolls. */
export function makeBridge() {
  const group = new THREE.Group();
  const lamps = new THREE.Group();
  const L = PIER_SPACING;
  const stone = stoneTexture();
  stone.repeat.set(2, 1);
  const stoneMat = std({ map: stone, roughness: 0.95, metalness: 0 });
  const rust = rustTexture();
  rust.repeat.set(3, 1);
  const iron = std({ map: rust, color: "#d8c8bc", metalness: 0.4, roughness: 0.78 });
  const rail = std({ color: "#8d7b6e", metalness: 0.75, roughness: 0.38 });
  const wood = std({ map: woodTexture(), roughness: 0.95 });

  const pier: THREE.BufferGeometry[] = [];
  const shaft = cyl(1, 1.2, 5.2, 0, 1.4, 0, 20);
  shaft.scale(1.15, 1, 1);
  pier.push(box(2.1, 5.2, 4.2, 0, 1.4, 0).toNonIndexed());
  for (const s of [-1, 1]) pier.push(cyl(1.05, 1.22, 5.2, 0, 1.4, s * 2.1, 18));
  shaft.dispose();
  pier.push(box(2.7, 0.4, 5.0, 0, 4.15, 0), box(2.5, 0.3, 4.6, 0, 3.9, 0));
  for (const s of [-1, 1]) pier.push(cyl(1.3, 1.3, 0.4, 0, 4.15, s * 2.4, 18));

  const steel: THREE.BufferGeometry[] = [];
  for (const z of [-1.45, 1.45]) {
    steel.push(box(L - 0.12, 0.86, 0.06, L / 2, 4.77, z));
    steel.push(box(L - 0.12, 0.09, 0.34, L / 2, 5.2, z), box(L - 0.12, 0.09, 0.34, L / 2, 4.36, z));
    for (let x = 0.3; x < L; x += 1.4) steel.push(box(0.09, 0.8, 0.2, x, 4.77, z));
  }
  for (let x = 1; x < L; x += 2.8) {
    steel.push(strut([x, 4.45, -1.45], [x + 2.8 > L ? L - 0.3 : x + 2.8, 4.45, 1.45], 0.05, 4));
    steel.push(box(0.14, 0.18, 2.9, x, 4.95, 0));
  }
  // walkway and iron railing on both sides
  for (const z of [-2.15, 2.15]) {
    steel.push(box(L, 0.06, 0.55, L / 2, 5.14, z * 0.9));
    steel.push(strut([0, 6.2, z], [L, 6.2, z], 0.04, 5), strut([0, 5.72, z], [L, 5.72, z], 0.025, 5));
    for (let x = 0.5; x < L; x += 2) steel.push(box(0.07, 1.1, 0.07, x, 5.66, z), strut([x, 4.55, z * 0.68], [x, 5.14, z], 0.04, 4));
  }

  const sleepers: THREE.BufferGeometry[] = [];
  for (let x = 0.2; x < L; x += 0.64) sleepers.push(box(0.27, 0.17, 2.75, x, 5.25, 0));
  const rails: THREE.BufferGeometry[] = [];
  for (const z of [-0.84, 0.84]) {
    rails.push(box(L, 0.05, 0.075, L / 2, RAIL_Y - 0.025, z), box(L, 0.1, 0.03, L / 2, RAIL_Y - 0.09, z), box(L, 0.03, 0.14, L / 2, RAIL_Y - 0.15, z));
  }

  const parts: Array<[THREE.BufferGeometry, THREE.Material]> = [
    [merge(pier), stoneMat],
    [merge(steel), iron],
    [merge(sleepers), wood],
    [merge(rails), rail],
  ];
  const m = new THREE.Matrix4();
  for (const [geo, mat] of parts) {
    const inst = new THREE.InstancedMesh(geo, mat, SPANS);
    for (let i = 0; i < SPANS; i++) inst.setMatrixAt(i, m.makeTranslation((FIRST + i) * L, 0, 0));
    inst.receiveShadow = true;
    inst.castShadow = true;
    inst.frustumCulled = false;
    group.add(inst);
  }

  const post = merge([cyl(0.07, 0.11, 4.2, 0, 7.2, -2.45, 8), strut([0, 9.25, -2.45], [0, 9.3, -1.9], 0.05), box(0.42, 0.14, 0.34, 0, 9.3, -1.8)]);
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffcf85" });
  const bulb = new THREE.BoxGeometry(0.34, 0.08, 0.26).translate(0, 9.2, -1.8);
  const haloTex = canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,214,150,1)");
    gr.addColorStop(0.25, "rgba(255,190,110,.35)");
    gr.addColorStop(1, "rgba(255,180,90,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
  const halo = new THREE.PointsMaterial({ map: haloTex, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const haloPts: number[] = [];
  const posts = new THREE.InstancedMesh(post, iron, 44);
  const bulbs = new THREE.InstancedMesh(bulb, bulbMat, 44);
  for (let i = 0; i < 44; i++) {
    const x = (i - 30) * L * 1.5;
    m.makeTranslation(x, 0, 0);
    posts.setMatrixAt(i, m);
    bulbs.setMatrixAt(i, m);
    haloPts.push(x, 9.15, -1.8);
  }
  posts.frustumCulled = bulbs.frustumCulled = false;
  const pts = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(haloPts, 3)), halo);
  pts.frustumCulled = false;
  lamps.add(posts, bulbs, pts);

  return {
    group,
    lamps,
    roll(dist: number) {
      group.position.x = -(dist % L);
      lamps.position.x = -(dist % (L * 1.5));
    },
    setLamps(v: number) {
      bulbMat.color.setRGB(0.25 + v * 2.2, 0.22 + v * 1.6, 0.18 + v * 0.8);
      halo.opacity = v * 0.9;
    },
  };
}

export function makeCoast() {
  const group = new THREE.Group();
  const r = seeded(99);
  const sand = std({ color: "#b59b72", roughness: 1, metalness: 0 });
  const green = std({ color: "#3d5537", roughness: 1, metalness: 0 });

  const land = (cx: number, cz: number, len: number, depth: number, h: number, mat: THREE.Material, y = 0) => {
    const g = new THREE.SphereGeometry(1, 72, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const n = 1 + 0.22 * Math.sin(x * 23 + z * 7) + 0.14 * Math.sin(x * 51 - z * 19);
      p.setXYZ(i, x * len, p.getY(i) * h * n, z * depth);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.set(cx, y, cz);
    group.add(m);
  };
  land(-260, -640, 620, 90, 5, sand, -0.3);
  land(-420, -670, 380, 70, 19, green);
  land(20, -660, 250, 60, 13, green);
  land(-900, -560, 260, 60, 24, green);
  land(620, -720, 300, 60, 12, green);

  // palms
  const trunkGeo = (() => {
    const g = new THREE.CylinderGeometry(0.28, 0.5, 12, 6, 8).translate(0, 6, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.pow(p.getY(i) / 12, 2) * 2.4);
    return g;
  })();
  const fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.PlaneGeometry(6, 1.7, 8, 1).translate(3, 0, 0).rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k) / 6;
      p.setY(k, x * 2.2 - x * x * 4.2);
    }
    g.computeVertexNormals();
    fronds.push(g.rotateY((i / 9) * Math.PI * 2 + i).translate(2.4, 12, 0));
  }
  const frondTex = canvasTexture(256, 80, (g) => {
    g.clearRect(0, 0, 256, 80);
    g.strokeStyle = "#41592c";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 40);
    g.lineTo(250, 40);
    g.stroke();
    g.lineWidth = 4;
    for (let x = 6; x < 240; x += 7) {
      const s = 38 * Math.sin((x / 256) * Math.PI) + 4;
      g.beginPath();
      g.moveTo(x + 16, 40 - s);
      g.lineTo(x, 40);
      g.lineTo(x + 16, 40 + s);
      g.stroke();
    }
  });
  const N = 190;
  const trunks = new THREE.InstancedMesh(trunkGeo, std({ color: "#6b5640", roughness: 1 }), N);
  const crowns = new THREE.InstancedMesh(merge(fronds), std({ map: frondTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 }), N);
  const o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const x = -860 + r() * 1140 + (i % 9 === 0 ? 600 : 0);
    o.position.set(x, 1 + r() * 3, -590 - r() * 55);
    o.rotation.set(0, r() * 6.28, (r() - 0.5) * 0.25);
    o.scale.setScalar(0.8 + r() * 0.9);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    crowns.setMatrixAt(i, o.matrix);
  }
  group.add(trunks, crowns);

  // village
  const wall = std({ color: "#ded3bd", roughness: 1 });
  const tile = std({ color: "#9a4f36", roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const x = -340 + r() * 320;
    const z = -585 - r() * 30;
    const w = 7 + r() * 8;
    const house = new THREE.Mesh(box(w, 5, 6, x, 3.5, z), wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, 3.4, 4).rotateY(Math.PI / 4).translate(x, 7.6, z), tile);
    group.add(house, roof);
  }

  // lighthouse on its rock
  const LX = -150;
  const LZ = -520;
  const rock = std({ color: "#5c554c", roughness: 1, flatShading: true });
  group.add(new THREE.Mesh(new THREE.DodecahedronGeometry(26, 1).scale(1.6, 0.32, 1).translate(LX, 0, LZ), rock));
  const white = std({ color: "#e8e2d4", roughness: 0.8 });
  const red = std({ color: "#a23a2c", roughness: 0.8 });
  for (let i = 0; i < 5; i++) {
    const r0 = 5.4 - i * 0.5;
    group.add(new THREE.Mesh(cyl(r0 - 0.5, r0, 8, LX, 11 + i * 8, LZ, 20), i % 2 ? red : white));
  }
  group.add(new THREE.Mesh(cyl(4.2, 4.2, 0.9, LX, 47.5, LZ, 20), red));
  const lampMat = new THREE.MeshBasicMaterial({ color: "#fff1c0" });
  group.add(new THREE.Mesh(cyl(2.2, 2.2, 4, LX, 50, LZ, 14), lampMat));
  group.add(new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.4, 20).translate(LX, 53.7, LZ), red));
  const fade = canvasTexture(8, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, "#fff");
    gr.addColorStop(1, "#000");
    g.fillStyle = gr;
    g.fillRect(0, 0, 8, 128);
  });
  const beamMat = new THREE.MeshBasicMaterial({ alphaMap: fade, color: "#ffedb8", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Group();
  for (const s of [0, Math.PI]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(13, 240, 20, 1, true).translate(0, -120, 0).rotateZ(Math.PI / 2), beamMat);
    c.rotation.y = s;
    beam.add(c);
  }
  beam.position.set(LX, 50, LZ);
  group.add(beam);

  return {
    group,
    update(time: number, lamps: number) {
      beam.rotation.y = time * 0.55;
      beamMat.opacity = Math.max(0, lamps - 0.2) * 0.16;
      lampMat.color.setRGB(0.5 + lamps * 2.5, 0.47 + lamps * 2.2, 0.35 + lamps * 1.2);
    },
  };
}

export function makeGulls() {
  const group = new THREE.Group();
  const white = std({ color: "#eef0ee", roughness: 0.8, side: THREE.DoubleSide });
  const grey = std({ color: "#8d959c", roughness: 0.8, side: THREE.DoubleSide });
  const beak = std({ color: "#d8962c" });
  const wing = (dir: 1 | -1) => {
    const inner = new THREE.Shape();
    inner.moveTo(0.14, 0);
    inner.quadraticCurveTo(0.12, 0.5, 0.02, 0.66);
    inner.lineTo(-0.2, 0.6);
    inner.lineTo(-0.16, 0);
    const outer = new THREE.Shape();
    outer.moveTo(0.02, 0);
    outer.quadraticCurveTo(-0.05, 0.4, -0.3, 0.68);
    outer.lineTo(-0.26, 0.3);
    outer.lineTo(-0.2, -0.06);
    const flat = (s: THREE.Shape) => new THREE.ShapeGeometry(s).rotateX((dir * Math.PI) / 2);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(flat(inner), white));
    const tip = new THREE.Group();
    tip.position.z = 0.62 * dir;
    tip.add(new THREE.Mesh(flat(outer), grey));
    root.add(tip);
    return { root, tip, dir };
  };
  const birds = Array.from({ length: 7 }, (_, i) => {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8).scale(2.3, 0.85, 0.85), white);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8).translate(0.38, 0.07, 0), white);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 6).rotateZ(-Math.PI / 2).translate(0.51, 0.06, 0), beak);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 3).rotateZ(Math.PI / 2).scale(1, 0.25, 1).translate(-0.45, 0, 0), grey);
    const wings = [wing(1), wing(-1)];
    bird.add(body, head, nose, tail, ...wings.map((w) => w.root));
    group.add(bird);
    const r = seeded(i + 5);
    return { bird, wings, p: r() * 6.28, x: 14 - i * 9 + r() * 6, y: 8.5 + r() * 5, z: (i % 3 === 2 ? -1 : 1) * (6 + r() * 9), s: 1 + r() * 0.4 };
  });
  return {
    group,
    update(t: number) {
      for (const b of birds) {
        b.bird.position.set(b.x + Math.sin(t * 0.23 + b.p) * 6, b.y + Math.sin(t * 0.61 + b.p * 2) * 1.1, b.z + Math.cos(t * 0.31 + b.p) * 2.6);
        b.bird.rotation.set(Math.sin(t * 0.31 + b.p) * 0.2, Math.sin(t * 0.23 + b.p) * 0.15, Math.cos(t * 0.61 + b.p * 2) * 0.1);
        b.bird.scale.setScalar(b.s);
        // flap for a while, then glide
        const flap = Math.max(0, Math.sin(t * 0.5 + b.p * 3));
        const beat = Math.sin(t * 8 + b.p) * 0.55 * flap + 0.12;
        for (const w of b.wings) {
          w.root.rotation.x = -beat * w.dir;
          w.tip.rotation.x = -(Math.sin(t * 8 + b.p - 0.9) * 0.5 * flap - 0.2) * w.dir;
        }
      }
    },
  };
}
