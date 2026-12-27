export type TimeKey = "morning" | "sunset" | "blue" | "night";
export type ClassKey = "SL" | "3A" | "2A" | "1A" | "CC";
export type BerthType = "LB" | "MB" | "UB" | "SL" | "SU" | "WS" | "MS" | "AS";

export const LINE_NAME = "Sagar Setu Line";
export const FROM = { code: "MRK", name: "Marina Road" };
export const TO = { code: "DPK", name: "Dweep Town" };

export interface TrainService {
  id: TimeKey;
  number: string;
  name: string;
  label: string;
  departs: string;
  arrives: string;
}

export const TRAINS: TrainService[] = [
  { id: "morning", number: "16101", name: "Prabhat Express", label: "Morning", departs: "06:10", arrives: "07:45" },
  { id: "sunset", number: "16103", name: "Sandhya Express", label: "Sunset", departs: "17:35", arrives: "19:10" },
  { id: "blue", number: "16105", name: "Neel Sagar Express", label: "Blue hour", departs: "18:50", arrives: "20:25" },
  { id: "night", number: "16107", name: "Chandra Mail", label: "Night", departs: "22:20", arrives: "23:55" },
];

export const CLASSES: Record<ClassKey, { name: string; short: string; fare: number; reservation: number; gst: boolean; note: string }> = {
  SL: { name: "Sleeper", short: "SL", fare: 235, reservation: 20, gst: false, note: "Open windows, sea breeze" },
  "3A": { name: "AC three tier", short: "3A", fare: 610, reservation: 40, gst: true, note: "Cool, six to a bay" },
  "2A": { name: "AC two tier", short: "2A", fare: 875, reservation: 50, gst: true, note: "Curtained, four to a bay" },
  "1A": { name: "AC first class", short: "1A", fare: 1480, reservation: 60, gst: true, note: "Cabins with a door" },
  CC: { name: "AC chair car", short: "CC", fare: 465, reservation: 40, gst: true, note: "Reclining day seats" },
};
export const CLASS_ORDER: ClassKey[] = ["SL", "3A", "2A", "1A", "CC"];
export const BRIDGE_SURCHARGE = 30;

export interface CoachDef {
  id: string;
  cls: ClassKey;
}
/** Order from the engine backwards. */
export const COACHES: CoachDef[] = [
  { id: "H1", cls: "1A" },
  { id: "A1", cls: "2A" },
  { id: "B1", cls: "3A" },
  { id: "B2", cls: "3A" },
  { id: "S1", cls: "SL" },
  { id: "S2", cls: "SL" },
  { id: "C1", cls: "CC" },
];

/* ---------- Coach layout (metres, coach-local). x runs along the coach, +x to the engine.
   z runs across: main bays on the +z half, aisle, side berths on the -z wall. ---------- */
export const COACH_LENGTH = 23;
export const COACH_WIDTH = 3.2;

export interface Berth {
  no: number;
  type: BerthType;
  bay: number;
  /** centre of the berth */
  x: number;
  z: number;
  /** size along x and along z */
  w: number;
  d: number;
  tier: 0 | 1 | 2;
  /** which face of the bay it belongs to: -1 rear partition, 1 front partition */
  face: -1 | 0 | 1;
}

const BAY0 = -9.2;

function sleeperLike(cls: ClassKey): Berth[] {
  const out: Berth[] = [];
  const three = cls !== "2A";
  const bays = cls === "SL" ? 9 : 8;
  const bayW = 18.4 / bays;
  let no = 1;
  for (let b = 0; b < bays; b++) {
    const start = BAY0 + b * bayW;
    const xA = start + 0.34;
    const xB = start + bayW - 0.34;
    const main = (x: number, face: -1 | 1, tier: 0 | 1 | 2, type: BerthType) =>
      out.push({ no: no++, type, bay: b, x, z: 0.63, w: 0.6, d: 1.84, tier, face });
    const side = (tier: 0 | 2, type: BerthType) =>
      out.push({ no: no++, type, bay: b, x: start + bayW / 2, z: -1.22, w: Math.min(1.9, bayW - 0.12), d: 0.62, tier, face: 0 });
    if (three) {
      main(xA, -1, 0, "LB");
      main(xA, -1, 1, "MB");
      main(xA, -1, 2, "UB");
      main(xB, 1, 0, "LB");
      main(xB, 1, 1, "MB");
      main(xB, 1, 2, "UB");
    } else {
      main(xA, -1, 0, "LB");
      main(xA, -1, 2, "UB");
      main(xB, 1, 0, "LB");
      main(xB, 1, 2, "UB");
    }
    // the last 2A bay has no side berths, giving the real count of 46
    if (!(cls === "2A" && b === bays - 1)) {
      side(0, "SL");
      side(2, "SU");
    }
  }
  return out;
}

/** First class: cabins across the coach with a corridor along one wall. */
export const FIRST_CABINS = [4, 4, 2, 4, 4, 2, 4];
function firstClass(): Berth[] {
  const out: Berth[] = [];
  let start = BAY0;
  let no = 1;
  FIRST_CABINS.forEach((n, b) => {
    const len = n === 4 ? 2.96 : 1.8;
    const faces: Array<-1 | 1> = n === 4 ? [-1, 1] : [-1];
    for (const face of faces) {
      const x = face === -1 ? start + 0.42 : start + len - 0.42;
      for (const tier of [0, 2] as const) {
        out.push({ no: no++, type: tier === 0 ? "LB" : "UB", bay: b, x, z: 0.55, w: 0.72, d: 1.9, tier, face });
      }
    }
    start += len;
  });
  return out;
}

function chairCar(): Berth[] {
  const out: Berth[] = [];
  let no = 1;
  const seats: Array<[number, BerthType]> = [
    [1.28, "WS"],
    [0.78, "MS"],
    [0.28, "AS"],
    [-0.68, "AS"],
    [-1.2, "WS"],
  ];
  for (let r = 0; r < 15; r++) {
    for (const [z, type] of seats) {
      out.push({ no: no++, type, bay: r, x: BAY0 + 0.5 + r * 1.23, z, w: 0.6, d: 0.48, tier: 0, face: 0 });
    }
  }
  return out;
}

const cache = new Map<ClassKey, Berth[]>();
export function layoutFor(cls: ClassKey): Berth[] {
  let v = cache.get(cls);
  if (!v) {
    v = cls === "CC" ? chairCar() : cls === "1A" ? firstClass() : sleeperLike(cls);
    cache.set(cls, v);
  }
  return v;
}

export const TYPE_NAME: Record<BerthType, string> = {
  LB: "Lower berth",
  MB: "Middle berth",
  UB: "Upper berth",
  SL: "Side lower",
  SU: "Side upper",
  WS: "Window seat",
  MS: "Middle seat",
  AS: "Aisle seat",
};
export const unitName = (cls: ClassKey) => (cls === "CC" ? "Seat" : "Berth");
export const isHighBerth = (t: BerthType) => t === "UB" || t === "MB" || t === "SU";
export const isLowBerth = (t: BerthType) => t === "LB" || t === "SL";

/* ---------- Sample availability: the same train and date always look the same ---------- */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Classes that are sold out on a given train, with the status people know. */
export const SOLD_OUT: Record<TimeKey, Partial<Record<ClassKey, string>>> = {
  morning: { "2A": "WL 4" },
  sunset: { SL: "RAC 6" },
  blue: { "1A": "WL 2" },
  night: { SL: "WL 14", "3A": "RAC 9" },
};

export function baseTaken(train: TimeKey, date: string, coach: CoachDef): number[] {
  const layout = layoutFor(coach.cls);
  if (SOLD_OUT[train][coach.cls]) return layout.map((b) => b.no);
  const r = rng(`${train}|${date}|${coach.id}`);
  const fill = 0.42 + r() * 0.36;
  return layout.filter((b) => r() < (isLowBerth(b.type) ? fill + 0.06 : fill - 0.04)).map((b) => b.no);
}

export type Availability = Record<string, number[]>;

export function localAvailability(train: TimeKey, date: string): Availability {
  return Object.fromEntries(COACHES.map((c) => [c.id, baseTaken(train, date, c)]));
}

/** A good berth: free, low, by the middle of the coach, away from the doors. */
export function suggestBerth(cls: ClassKey, taken: Set<number>): number | null {
  const free = layoutFor(cls).filter((b) => !taken.has(b.no));
  if (!free.length) return null;
  const score = (b: Berth) =>
    ({ LB: 0, WS: 0, SL: 3, AS: 3, UB: 6, MB: 7, SU: 8, MS: 9 })[b.type] + Math.abs(b.x) * 0.35;
  return free.reduce((a, b) => (score(b) < score(a) ? b : a)).no;
}

export interface FareLine {
  label: string;
  amount: number;
}
export function fareFor(cls: ClassKey): { lines: FareLine[]; total: number } {
  const c = CLASSES[cls];
  const lines: FareLine[] = [
    { label: "Base fare", amount: c.fare },
    { label: "Reservation charge", amount: c.reservation },
    { label: "Sea bridge surcharge", amount: BRIDGE_SURCHARGE },
  ];
  if (c.gst) lines.push({ label: "GST 5%", amount: Math.round((c.fare + c.reservation + BRIDGE_SURCHARGE) * 0.05) });
  return { lines, total: lines.reduce((s, l) => s + l.amount, 0) };
}

export interface Booking {
  pnr: string;
  train: TimeKey;
  date: string;
  coach: string;
  berth: number;
  name: string;
  age: number;
  gender: string;
  fare: number;
}

export function isoDate(offsetDays: number): string {
  // Indian Standard Time, so server and browser agree on "today"
  return new Date(Date.now() + 5.5 * 3600_000 + offsetDays * 86400_000).toISOString().slice(0, 10);
}
export function niceDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
