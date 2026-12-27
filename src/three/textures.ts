import * as THREE from "three";
import { COACH_LENGTH, type ClassKey } from "@/lib/train";

export type Rand = () => number;
export function seeded(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

export function canvasTexture(w: number, h: number, draw: (g: Ctx, r: Rand) => void, seed = 1, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g, seeded(seed));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** fine grain, so no surface is perfectly flat */
function grain(g: Ctx, r: Rand, n: number, alpha: number, size = 2) {
  const { width: w, height: h } = g.canvas;
  for (let i = 0; i < n; i++) {
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${r() * alpha})`;
    g.fillRect(r() * w, r() * h, size, size);
  }
}
function blotches(g: Ctx, r: Rand, n: number, color: string, minR: number, maxR: number, alpha: number) {
  const { width: w, height: h } = g.canvas;
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = minR + r() * (maxR - minR);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${color},${alpha * (0.4 + r() * 0.6)})`);
    gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
function streaks(g: Ctx, r: Rand, n: number, color: string, top: number, len: number, alpha: number) {
  const w = g.canvas.width;
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = top + r() * 10;
    const l = len * (0.2 + r() * 0.8);
    const gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, `rgba(${color},${alpha * r()})`);
    gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr;
    g.fillRect(x, y, 1 + r() * 4, l);
  }
}

export const rustTexture = () =>
  canvasTexture(
    512,
    512,
    (g, r) => {
      g.fillStyle = "#4b4440";
      g.fillRect(0, 0, 512, 512);
      blotches(g, r, 260, "122,62,32", 6, 60, 0.85);
      blotches(g, r, 160, "168,92,40", 3, 26, 0.7);
      blotches(g, r, 90, "38,30,28", 6, 40, 0.7);
      streaks(g, r, 160, "110,54,24", 0, 512, 0.7);
      grain(g, r, 9000, 0.22);
    },
    3,
    true,
  );

export const stoneTexture = () =>
  canvasTexture(
    512,
    512,
    (g, r) => {
      g.fillStyle = "#4d473f";
      g.fillRect(0, 0, 512, 512);
      const rows = 9;
      const rh = 512 / rows;
      for (let i = 0; i < rows; i++) {
        let x = -r() * 80;
        while (x < 512) {
          const bw = 70 + r() * 70;
          const tone = 112 + r() * 46;
          g.fillStyle = `rgb(${tone + 10},${tone},${tone - 16})`;
          g.fillRect(x + 3, i * rh + 3, bw - 6, rh - 6);
          x += bw;
        }
      }
      blotches(g, r, 130, "54,62,40", 8, 40, 0.4);
      blotches(g, r, 90, "200,190,170", 4, 22, 0.35);
      streaks(g, r, 90, "60,40,24", 0, 300, 0.45);
      // tide line: dark weed where the sea reaches
      const tide = g.createLinearGradient(0, 390, 0, 512);
      tide.addColorStop(0, "rgba(30,48,32,0)");
      tide.addColorStop(0.55, "rgba(24,44,30,0.8)");
      tide.addColorStop(1, "rgba(12,26,20,0.95)");
      g.fillStyle = tide;
      g.fillRect(0, 390, 512, 122);
      grain(g, r, 12000, 0.2);
    },
    7,
    true,
  );

export const woodTexture = () =>
  canvasTexture(
    256,
    64,
    (g, r) => {
      g.fillStyle = "#4a3a2c";
      g.fillRect(0, 0, 256, 64);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(${r() > 0.5 ? "20,14,8" : "130,108,84"},${r() * 0.6})`;
        g.fillRect(r() * 256, r() * 64, 20 + r() * 120, 1 + r() * 2);
      }
      grain(g, r, 1500, 0.2);
    },
    11,
    true,
  );

export const COACH_Y0 = 1.1;
export const COACH_WALL_H = 2.5;

/** Window openings per class: [centre x, width, bottom y, top y] in coach space */
export function windowsFor(cls: ClassKey): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  if (cls === "CC") {
    for (let i = 0; i < 12; i++) out.push([-8.8 + i * 1.6, 1.22, 2.05, 2.85]);
  } else if (cls === "SL") {
    for (let i = 0; i < 18; i++) out.push([-9.2 + (i + 0.5) * (18.4 / 18), 0.74, 2.0, 2.78]);
  } else {
    for (let i = 0; i < 8; i++) out.push([-9.2 + (i + 0.5) * 2.3, 1.45, 2.03, 2.78]);
  }
  return out;
}
export const DOOR_X = 10.55;

export function coachSideTexture(cls: ClassKey, id: string, label: string, seed: number) {
  const W = 2048;
  const H = 256;
  const X = (m: number) => ((m + COACH_LENGTH / 2) / COACH_LENGTH) * W;
  const Y = (m: number) => H - ((m - COACH_Y0) / COACH_WALL_H) * H;
  return canvasTexture(
    W,
    H,
    (g, r) => {
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, "#27507f");
      base.addColorStop(0.55, "#1f4574");
      base.addColorStop(1, "#193760");
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      // light blue window band
      g.fillStyle = "#86a9c6";
      g.fillRect(0, Y(2.92), W, Y(1.86) - Y(2.92));
      g.fillStyle = "#d8cfae";
      g.fillRect(0, Y(2.96), W, 3);
      g.fillRect(0, Y(1.84), W, 3);
      // panel seams and rivets
      for (let x = -11.5; x < 11.5; x += 1.15) {
        g.fillStyle = "rgba(10,20,35,.45)";
        g.fillRect(X(x), 0, 2, H);
        g.fillStyle = "rgba(220,230,240,.18)";
        g.fillRect(X(x) + 2, 0, 1, H);
        for (let y = 8; y < H; y += 14) {
          g.fillStyle = "rgba(10,20,30,.5)";
          g.fillRect(X(x) + 7, y, 2, 2);
        }
      }
      // window frames
      for (const [cx, w, y0, y1] of windowsFor(cls)) {
        g.strokeStyle = "#8f969b";
        g.lineWidth = 7;
        g.strokeRect(X(cx - w / 2), Y(y1), X(cx + w / 2) - X(cx - w / 2), Y(y0) - Y(y1));
      }
      // doors
      for (const s of [-1, 1]) {
        const x0 = X(s * DOOR_X - 0.45);
        const dw = X(0.9) - X(0);
        g.fillStyle = "#2c5686";
        g.fillRect(x0, Y(3.3), dw, H);
        g.strokeStyle = "rgba(8,14,24,.8)";
        g.lineWidth = 4;
        g.strokeRect(x0, Y(3.3), dw, H);
        g.fillStyle = "#c9c3b0";
        g.fillRect(x0 - 8, Y(2.6), 4, Y(1.2) - Y(2.6));
        g.fillRect(x0 + dw + 4, Y(2.6), 4, Y(1.2) - Y(2.6));
        g.fillStyle = "#e8c65a";
        g.font = "bold 40px sans-serif";
        g.textAlign = "center";
        g.fillText(id, x0 + dw / 2, Y(1.65));
      }
      g.textAlign = "center";
      g.fillStyle = "#eadfae";
      g.font = "bold 24px sans-serif";
      g.fillText("भारतीय रेल   ·   SAGAR SETU LINE", X(0), Y(1.55));
      g.font = "bold 17px sans-serif";
      g.fillText(label.toUpperCase(), X(-6.6), Y(1.55));
      g.fillText(`SS ${18000 + seed * 137} /C`, X(6.6), Y(1.55));
      g.fillStyle = "#e8c65a";
      g.fillRect(X(-9.4), Y(3.22), X(2) - X(0), 22);
      g.fillStyle = "#1c2733";
      g.fillText(`${id}  MRK–DPK`, X(-8.4), Y(3.22) + 17);
      // wear: faded paint, chips, rust, road grime and water stains
      blotches(g, r, 90, "176,196,214", 8, 60, 0.16);
      blotches(g, r, 70, "10,18,30", 10, 70, 0.14);
      streaks(g, r, 260, "30,26,20", 0, 170, 0.35);
      for (const [cx, w, y0] of windowsFor(cls)) {
        for (let k = 0; k < 4; k++) {
          const x = X(cx - w / 2 + r() * w);
          g.fillStyle = `rgba(120,66,30,${0.1 + r() * 0.3})`;
          g.fillRect(x, Y(y0) + 2, 1 + r() * 3, 8 + r() * 45);
        }
      }
      for (let i = 0; i < 240; i++) {
        const low = r() < 0.7;
        g.fillStyle = `rgba(${130 + r() * 40},${66 + r() * 20},30,${0.25 + r() * 0.5})`;
        g.fillRect(r() * W, low ? H - r() * r() * 46 : r() * H, 1 + r() * 5, 1 + r() * 3);
      }
      const mud = g.createLinearGradient(0, Y(1.65), 0, H);
      mud.addColorStop(0, "rgba(124,104,78,0)");
      mud.addColorStop(1, "rgba(124,104,78,0.75)");
      g.fillStyle = mud;
      g.fillRect(0, Y(1.65), W, H);
      grain(g, r, 14000, 0.14);
    },
    seed,
  );
}

export const roofTexture = (seed: number) =>
  canvasTexture(
    1024,
    256,
    (g, r) => {
      g.fillStyle = "#8d918f";
      g.fillRect(0, 0, 1024, 256);
      for (let x = 0; x < 1024; x += 40) {
        g.fillStyle = "rgba(40,40,40,.4)";
        g.fillRect(x, 0, 3, 256);
        g.fillStyle = "rgba(255,255,255,.22)";
        g.fillRect(x + 3, 0, 3, 256);
      }
      blotches(g, r, 190, "140,112,76", 14, 90, 0.55);
      blotches(g, r, 70, "58,50,42", 8, 44, 0.55);
      blotches(g, r, 50, "128,66,30", 3, 16, 0.7);
      streaks(g, r, 130, "60,46,32", 0, 150, 0.5);
      grain(g, r, 9000, 0.22);
    },
    seed,
  );

export const engineTexture = (kind: "hood" | "cab" | "plain") =>
  canvasTexture(
    1024,
    256,
    (g, r) => {
      g.fillStyle = "#2e5f43";
      g.fillRect(0, 0, 1024, 256);
      if (kind !== "plain") {
        g.fillStyle = "#d3a23a";
        g.fillRect(0, 186, 1024, 30);
        g.fillStyle = "#e8dfc0";
        g.fillRect(0, 180, 1024, 4);
      }
      if (kind === "hood") {
        for (let x = 12; x < 1000; x += 84) {
          g.strokeStyle = "rgba(5,20,10,.75)";
          g.lineWidth = 3;
          g.strokeRect(x, 14, 76, 162);
          g.fillStyle = "#b9bdb4";
          g.fillRect(x + 62, 92, 6, 20);
          if (x > 500) {
            for (let y = 26; y < 120; y += 9) {
              g.fillStyle = "rgba(4,16,8,.7)";
              g.fillRect(x + 8, y, 50, 4);
              g.fillStyle = "rgba(200,220,200,.2)";
              g.fillRect(x + 8, y + 4, 50, 2);
            }
          }
        }
        g.fillStyle = "#efe6c4";
        g.font = "bold 44px sans-serif";
        g.textAlign = "center";
        g.fillText("भारतीय रेल", 230, 150);
        g.font = "bold 30px sans-serif";
        g.fillText("WDP 4D · 40231", 250, 250);
      }
      if (kind === "cab") {
        g.fillStyle = "#efe6c4";
        g.font = "bold 62px sans-serif";
        g.textAlign = "center";
        g.fillText("40231", 512, 170);
      }
      blotches(g, r, 90, "190,205,180", 10, 60, 0.16);
      blotches(g, r, 70, "8,14,8", 10, 60, 0.3);
      streaks(g, r, 190, "20,16,10", 0, 220, 0.5);
      streaks(g, r, 40, "134,70,30", 30, 190, 0.6);
      for (let i = 0; i < 180; i++) {
        g.fillStyle = `rgba(140,72,32,${0.2 + r() * 0.6})`;
        g.fillRect(r() * 1024, 256 - r() * r() * 80, 1 + r() * 5, 1 + r() * 3);
      }
      grain(g, r, 8000, 0.16);
    },
    kind === "hood" ? 21 : kind === "cab" ? 22 : 23,
  );

/** what one sees through a lit window at dusk */
export const windowGlowTexture = () =>
  canvasTexture(
    128,
    96,
    (g, r) => {
      const gr = g.createLinearGradient(0, 0, 0, 96);
      gr.addColorStop(0, "#fff0c8");
      gr.addColorStop(1, "#b97c36");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 96);
      g.fillStyle = "rgba(120,50,30,.65)";
      g.fillRect(0, 0, 18, 96);
      g.fillRect(114, 0, 14, 96);
      g.fillStyle = "rgba(50,28,16,.5)";
      g.fillRect(0, 34, 128, 5);
      g.beginPath();
      g.arc(78, 64, 11, 0, 7);
      g.fill();
      g.fillRect(62, 74, 34, 22);
      grain(g, r, 400, 0.1);
    },
    5,
  );

export const fabricTexture = (color: string, stripe: string | null, seed: number) =>
  canvasTexture(
    128,
    128,
    (g, r) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 128, 128);
      if (stripe) {
        g.fillStyle = stripe;
        for (let i = 6; i < 128; i += 32) {
          g.fillRect(i, 0, 5, 128);
          g.fillRect(0, i, 128, 3);
        }
      }
      blotches(g, r, 14, "0,0,0", 10, 40, 0.14);
      grain(g, r, 2600, 0.13);
    },
    seed,
    true,
  );

export const laminateTexture = () =>
  canvasTexture(
    256,
    256,
    (g, r) => {
      g.fillStyle = "#cfd3c6";
      g.fillRect(0, 0, 256, 256);
      blotches(g, r, 40, "120,110,80", 8, 50, 0.14);
      streaks(g, r, 40, "90,70,40", 0, 200, 0.18);
      grain(g, r, 5000, 0.11);
    },
    31,
    true,
  );

export const floorTexture = () =>
  canvasTexture(
    256,
    256,
    (g, r) => {
      g.fillStyle = "#6c655a";
      g.fillRect(0, 0, 256, 256);
      blotches(g, r, 60, "40,30,20", 6, 40, 0.3);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = `rgba(${r() > 0.5 ? "210,200,180" : "30,26,22"},${r() * 0.6})`;
        g.fillRect(r() * 256, r() * 256, 2, 2);
      }
    },
    41,
    true,
  );
