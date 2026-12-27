import * as THREE from "three";
import { COACHES, TYPE_NAME, layoutFor, type Availability, type TimeKey } from "@/lib/train";
import { atmosphere, blendAtmosphere, makeSea, makeSharedUniforms, makeSky, type Atmosphere } from "./sky";
import { makeBridge, makeCoast, makeGulls } from "./world";
import { RAIL_Y, TRAIN_REAR, CoachModel, Wheels, buildEngine, coachX, trainMaterials, type EngineModel } from "./train";
import { buildInterior, type Interior } from "./interior";
import { canvasTexture } from "./textures";
import { box, mesh, std } from "./util";

export type Mode = "intro" | "orbit" | "coach" | "inside" | "ticket";
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface ViewState {
  mode: Mode;
  coach: string;
  insets: Insets;
  portrait: boolean;
}
export interface EngineEvents {
  onBerth(no: number): void;
  onCoach(id: string): void;
  onScroll(s: number): void;
  onIntroEnd(): void;
  onFail(): void;
}

const SPEED = 9;
const pause = () => new Promise<void>((res) => setTimeout(res, 40));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Pose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  up: THREE.Vector3;
  fov: number;
}
const newPose = (): Pose => ({ pos: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 36 });
const copyPose = (a: Pose, b: Pose) => {
  a.pos.copy(b.pos);
  a.target.copy(b.target);
  a.up.copy(b.up);
  a.fov = b.fov;
};

export class Engine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.5, 8000);
  private u = makeSharedUniforms();
  private atm: Atmosphere;
  private atmTo: Atmosphere;
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private cabinLights: THREE.PointLight[] = [];
  private pmrem!: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envAge = 9;
  private envDirty = true;

  private bridge!: ReturnType<typeof makeBridge>;
  private coast!: ReturnType<typeof makeCoast>;
  private gulls!: ReturnType<typeof makeGulls>;
  private engineModel!: EngineModel;
  private wheels = new Wheels();
  private coaches: CoachModel[] = [];
  private interiors = new Map<string, Interior>();
  private smoke: THREE.Sprite[] = [];

  private view: ViewState = { mode: "intro", coach: "S1", insets: { top: 0, right: 0, bottom: 0, left: 0 }, portrait: false };
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private pose = newPose();
  private from = newPose();
  private want = newPose();
  private blend = 1;
  private blendDur = 1.6;
  private introT = 0;
  private going = false;

  private orbit = { az: 0.6, el: 0.11, dist: 32, x: 1 };
  private orbitTo = { az: 0.6, el: 0.11, dist: 32, x: 1 };
  private look = { yaw: 0, pitch: -0.25 };
  private scroll = 0;
  private scrollTo = 0;
  private selected: number | null = null;
  private availability: Availability = {};

  private W = 1;
  private H = 1;
  private travel = 0;
  private time = 0;
  private last = 0;
  private raf = 0;
  private frames = 0;
  private slow = 0;
  private ratio = 1;
  private ticketCanvas: HTMLCanvasElement | null = null;
  private chips = new Map<number, HTMLButtonElement>();
  private chipCoach = "";
  private cleanup: Array<() => void> = [];
  private dead = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private chipLayer: HTMLElement,
    train: TimeKey,
    private events: EngineEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.atm = atmosphere(train);
    this.atmTo = atmosphere(train);
  }

  async init(onProgress: (p: number) => void) {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const R = this.renderer;
    this.ratio = Math.min(window.devicePixelRatio || 1, small ? 1.6 : 1.75);
    R.setPixelRatio(this.ratio);
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFSoftShadowMap;
    this.resize();
    await document.fonts?.ready;
    onProgress(0.12);
    await pause();

    this.scene.add(makeSky(this.u), makeSea(this.u));
    this.envScene.add(makeSky(this.u));
    this.pmrem = new THREE.PMREMGenerator(R);
    this.scene.fog = new THREE.Fog(0xffffff, 180, 2100);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    Object.assign(sh.camera, { left: -38, right: 38, top: 30, bottom: -24, near: 10, far: 200 });
    sh.bias = -0.0004;
    sh.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight("#ffe9c4", 0, 13, 1.7);
      this.cabinLights.push(l);
      this.scene.add(l);
    }
    onProgress(0.22);
    await pause();

    this.bridge = makeBridge();
    this.scene.add(this.bridge.group, this.bridge.lamps);
    onProgress(0.38);
    await pause();

    this.coast = makeCoast();
    this.gulls = makeGulls();
    this.scene.add(this.coast.group, this.gulls.group);
    onProgress(0.5);
    await pause();

    const mats = trainMaterials();
    this.engineModel = buildEngine(mats, this.wheels);
    this.engineModel.group.position.y = RAIL_Y;
    this.scene.add(this.engineModel.group);
    onProgress(0.6);
    await pause();

    for (let i = 0; i < COACHES.length; i++) {
      const c = new CoachModel(COACHES[i], i, mats, this.wheels);
      c.group.position.y = RAIL_Y;
      this.coaches.push(c);
      this.scene.add(c.group);
      onProgress(0.6 + (0.28 * (i + 1)) / COACHES.length);
      await pause();
      if (this.dead) return;
    }
    const wheelMesh = this.wheels.build();
    wheelMesh.position.y = RAIL_Y;
    this.scene.add(wheelMesh);
    const tail = mesh(box(0.1, 0.22, 0.22, TRAIN_REAR - 0.1, RAIL_Y + 2.9, 0.9), new THREE.MeshBasicMaterial({ color: "#ff3b22" }), false);
    this.scene.add(tail, mesh(box(0.06, 0.4, 0.4, TRAIN_REAR - 0.05, RAIL_Y + 2.9, 0.9), std({ color: "#222" }), false));

    const puff = canvasTexture(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(90,88,86,.9)");
      gr.addColorStop(1, "rgba(120,118,116,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    });
    for (let i = 0; i < 22; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }));
      this.smoke.push(s);
      this.scene.add(s);
    }

    this.applyAtmosphere();
    this.updateEnv();
    this.introPose(0, this.pose);
    this.placeCamera();
    await R.compileAsync(this.scene, this.camera);
    R.render(this.scene, this.camera);
    onProgress(1);
    this.bindInput();
    const onResize = () => this.resize();
    window.addEventListener("resize", onResize);
    const onLost = (e: Event) => {
      e.preventDefault();
      this.events.onFail();
    };
    this.canvas.addEventListener("webglcontextlost", onLost);
    this.cleanup.push(
      () => window.removeEventListener("resize", onResize),
      () => this.canvas.removeEventListener("webglcontextlost", onLost),
    );
    this.last = performance.now();
    this.loop(this.last);
  }

  /* ---------- commands from the page ---------- */
  /** the page has opened: begin the glide over the water */
  go() {
    this.going = true;
  }
  setTrain(t: TimeKey) {
    this.atmTo = atmosphere(t);
  }
  setAvailability(a: Availability) {
    this.availability = a;
    for (const [id, it] of this.interiors) {
      const coach = this.coaches.find((c) => c.def.id === id)!;
      it.dispose();
      const next = this.makeInterior(coach, a);
      coach.setInterior(next.group);
    }
    this.chipCoach = "";
  }
  setSelected(no: number | null) {
    const changed = no !== this.selected;
    this.selected = no;
    this.interiors.get(this.view.coach)?.setSelected(no);
    this.paintChips();
    if (changed && this.view.mode === "inside" && no !== null) {
      this.startBlend(1.1);
      this.aimEye();
    }
  }
  setView(v: ViewState) {
    const prev = this.view;
    this.view = v;
    if (prev.mode === v.mode && prev.coach === v.coach && prev.portrait === v.portrait) return;
    if (v.mode === "ticket") return;
    if (prev.mode === "intro" && v.mode === "intro") return;
    this.startBlend(v.mode === "inside" || prev.mode === "inside" ? 2.2 : 1.8);
    if (prev.coach !== v.coach) {
      this.scroll = this.scrollTo = 0;
    }
    if (v.mode === "orbit" && prev.mode === "intro") this.blend = 1;
    if (v.mode === "inside") {
      this.interiors.get(v.coach)?.setSelected(this.selected);
      this.aimEye();
    }
  }
  /** move the outside view along the train to a coach (or back to the engine) */
  focusCoach(id: string | null) {
    const i = COACHES.findIndex((c) => c.id === id);
    const o = this.orbitTo;
    o.x = i < 0 ? 1 : coachX(i);
    o.az = i < 0 ? 0.6 : 0.34;
    o.el = i < 0 ? 0.11 : 0.2;
    o.dist = i < 0 ? 32 : 36;
  }
  setScroll(s: number) {
    this.scrollTo = THREE.MathUtils.clamp(s, 0, 1);
  }
  setTicketWindow(c: HTMLCanvasElement | null) {
    this.ticketCanvas = c;
  }
  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.chipLayer.textContent = "";
    this.envRT?.dispose();
    this.pmrem?.dispose();
    this.renderer.dispose();
  }

  /* ---------- internals ---------- */
  private makeInterior(coach: CoachModel, a: Availability) {
    const it = buildInterior(coach.def, a[coach.def.id] ?? []);
    it.setOpenness(coach.openness);
    if (coach.def.id === this.view.coach) it.setSelected(this.selected);
    this.interiors.set(coach.def.id, it);
    return it;
  }
  private startBlend(dur: number) {
    copyPose(this.from, this.pose);
    this.blend = 0;
    this.blendDur = dur;
  }
  private aimEye() {
    const coach = this.coaches.find((c) => c.def.id === this.view.coach);
    if (!coach || this.selected === null) return;
    const it = this.interiors.get(coach.def.id) ?? this.attach(coach);
    const e = it.eye(this.selected);
    this.look.yaw = e.yaw;
    this.look.pitch = e.pitch;
  }
  private attach(coach: CoachModel) {
    const it = this.makeInterior(coach, this.availability);
    coach.setInterior(it.group);
    return it;
  }
  private resize() {
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.renderer.setSize(this.W, this.H, false);
  }

  private orbitPose(out: Pose) {
    const o = this.orbit;
    const freeW = this.W - this.insets.left - this.insets.right;
    const freeH = this.H - this.insets.top - this.insets.bottom;
    const aspect = freeW / Math.max(120, freeH);
    const d = o.dist * Math.max(1, Math.min(1.5, 1.5 / aspect)) * Math.max(1, Math.min(1.5, (this.H / Math.max(120, freeH)) * 0.75));
    out.target.set(o.x, RAIL_Y + 1.6, 0);
    out.pos.set(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(d).add(out.target);
    out.pos.y = Math.max(1.6, out.pos.y);
    out.up.set(0, 1, 0);
    out.fov = 36;
  }
  private introPose(t: number, out: Pose) {
    this.orbitPose(out);
    const k = 1 - Math.pow(1 - t, 3);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(230, 16, 210), new THREE.Vector3(120, 4, 70), out.pos.clone());
    out.pos.copy(curve.getPoint(k));
    out.target.lerpVectors(new THREE.Vector3(-30, 8, -40), out.target.clone(), Math.min(1, k * 1.15));
  }
  private coachFit() {
    const freeW = Math.max(160, this.W - this.insets.left - this.insets.right);
    const freeH = Math.max(140, this.H - this.insets.top - this.insets.bottom);
    if (this.view.portrait) {
      const pxm = Math.max(Math.min(freeW / 4.5, 100), freeH / 24.4);
      const visible = freeH / pxm;
      return { pxm, range: Math.max(0, 20.6 - visible), freeW, freeH };
    }
    const pxm = Math.min(freeW / 24.4, freeH / 5.4);
    return { pxm, range: 0, freeW, freeH };
  }
  private desired(out: Pose) {
    const v = this.view;
    if (v.mode === "coach") {
      const i = COACHES.findIndex((c) => c.id === v.coach);
      const fit = this.coachFit();
      const fov = v.portrait ? 24 : 17;
      const d = this.H / (2 * fit.pxm * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
      const el = THREE.MathUtils.degToRad(v.portrait ? 57 : 49);
      // on an upright screen the coach's first berth is at the top
      const x = coachX(i) + (v.portrait ? -fit.range / 2 + this.scroll * fit.range : 0);
      out.target.set(x, RAIL_Y + (v.portrait ? 2.3 : 2.1), v.portrait ? 0.05 : 0);
      out.pos.set(0, Math.sin(el), Math.cos(el)).multiplyScalar(d).add(out.target);
      if (v.portrait) out.up.set(-1, 0, 0);
      else out.up.set(0, 1, 0);
      out.fov = fov;
    } else if (v.mode === "inside") {
      const i = COACHES.findIndex((c) => c.id === v.coach);
      const it = this.interiors.get(v.coach);
      if (!it || this.selected === null) return;
      const e = it.eye(this.selected);
      out.pos.set(coachX(i), RAIL_Y, 0).add(e.pos);
      out.pos.y += Math.sin(this.time * 7.3) * 0.004;
      out.pos.z += Math.sin(this.time * 2.1) * 0.008;
      const { yaw, pitch } = this.look;
      out.target.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(out.pos);
      out.up.set(0, 1, 0);
      out.fov = v.portrait ? 86 : 70;
    } else this.orbitPose(out);
  }

  private placeCamera() {
    const c = this.camera;
    const p = this.pose;
    c.position.copy(p.pos);
    c.up.copy(p.up).normalize();
    c.lookAt(p.target);
    c.fov = p.fov;
    c.aspect = this.W / this.H;
    c.near = this.view.mode === "inside" ? 0.05 : 0.6;
    const ix = (this.insets.left - this.insets.right) / 2;
    const iy = (this.insets.top - this.insets.bottom) / 2;
    const k = this.view.mode === "inside" ? 0.4 : 1;
    c.setViewOffset(this.W, this.H, -ix * k, -iy * k, this.W, this.H);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  private applyAtmosphere() {
    const a = this.atm;
    const u = this.u;
    const n = a.numbers;
    u.uTop.value.copy(a.top);
    u.uHorizon.value.copy(a.horizon);
    u.uSun.value.copy(a.sun);
    u.uSunDir.value.copy(a.sunDir);
    u.uCloud.value.copy(a.cloud);
    u.uDeep.value.copy(a.deep);
    u.uShallow.value.copy(a.shallow);
    u.uStars.value = n.stars;
    u.uDisc.value = n.disc;
    this.sun.color.copy(a.sun);
    this.sun.intensity = n.sunI;
    this.hemi.color.copy(a.skyFill);
    this.hemi.groundColor.copy(a.groundFill);
    this.hemi.intensity = n.hemiI;
    (this.scene.fog as THREE.Fog).color.copy(a.horizon);
    this.renderer.toneMappingExposure = n.exposure;
    for (const c of this.coaches) c.glassDark.emissiveIntensity = n.glow * 1.5;
    const e = this.engineModel;
    e.cabGlass.emissiveIntensity = n.glow * 0.35;
    e.lampMat.color.setRGB(0.55 + n.lamps * 5, 0.53 + n.lamps * 4.4, 0.45 + n.lamps * 3);
    e.beams.forEach((b, i) => (b.opacity = Math.max(0, n.lamps - 0.2) * (i ? 0.34 : 0.2)));
    e.spot.intensity = n.lamps * 500;
    this.bridge.setLamps(n.lamps);
  }
  private updateEnv() {
    const next = this.pmrem.fromScene(this.envScene, 0, 1, 5000);
    this.scene.environment = next.texture;
    this.scene.environmentIntensity = 0.55;
    this.envRT?.dispose();
    this.envRT = next;
    this.envAge = 0;
    this.envDirty = false;
  }

  private loop = (now: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = (now - this.last) / 1000;
    const dt = Math.min(0.25, raw);
    this.last = now;
    this.time += dt;
    this.travel += dt * SPEED;
    const damp = (k: number) => 1 - Math.exp(-dt * k);

    // lower the resolution if the device struggles
    if (++this.frames > 60 && raw < 0.5) {
      this.slow += raw;
      if (this.frames >= 150) {
        if (this.slow / 90 > 1 / 30 && this.ratio > 0.9) {
          this.ratio -= 0.25;
          this.renderer.setPixelRatio(this.ratio);
          this.resize();
        }
        this.frames = 60;
        this.slow = 0;
      }
    }

    // time of day changes softly
    this.envAge += dt;
    if (blendAtmosphere(this.atm, this.atmTo, damp(0.85)) > 0.02) {
      this.applyAtmosphere();
      this.envDirty = true;
    }
    if (this.envDirty && this.envAge > 0.3) this.updateEnv();

    this.u.uTime.value = this.time;
    this.u.uTravel.value = this.travel;
    this.bridge.roll(this.travel);
    this.wheels.roll(this.travel);
    this.coast.update(this.time, this.atm.numbers.lamps);
    this.gulls.update(this.time);
    this.smoke.forEach((s, i) => {
      const age = (this.time * 0.28 + i / this.smoke.length) % 1;
      s.position.copy(this.engineModel.exhaust);
      s.position.x -= age * 22;
      s.position.y += Math.sqrt(age) * 2.6 + Math.sin(i * 3 + this.time) * 0.2 * age;
      s.position.z += Math.sin(i * 1.7) * age * 1.6;
      s.scale.setScalar(0.6 + age * 4);
      s.material.opacity = 0.26 * (1 - age) * Math.min(1, age * 8) * (1 - this.atm.numbers.stars * 0.7);
    });

    const v = this.view;
    for (const key of ["top", "right", "bottom", "left"] as const) this.insets[key] += (v.insets[key] - this.insets[key]) * damp(5);

    // coaches open and close
    if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / this.blendDur);
    const othersOpen = this.coaches.some((c) => c.def.id !== v.coach && c.openness > 0.45);
    for (const c of this.coaches) {
      const active = c.def.id === v.coach && (v.mode === "coach" || v.mode === "inside");
      let to = active && v.mode === "coach" ? 1 : 0;
      if (to && othersOpen && c.openness < 0.05) to = 0;
      // going down: close the roof only once we are nearly inside
      if (active && v.mode === "inside" && this.blend < 0.62) to = c.openness;
      if (active && !this.interiors.has(c.def.id)) this.attach(c);
      if (c.openness !== to) {
        const o = c.openness + THREE.MathUtils.clamp(to - c.openness, -dt / 0.9, dt / 0.9);
        c.setOpen(o);
        this.interiors.get(c.def.id)?.setOpenness(o);
      }
      const it = this.interiors.get(c.def.id);
      if (it && !active && c.openness === 0) {
        c.setInterior(null);
        it.dispose();
        this.interiors.delete(c.def.id);
      }
      it?.update(this.time);
    }

    const cabinOn = v.mode === "coach" || v.mode === "inside";
    const ci = COACHES.findIndex((c) => c.id === v.coach);
    this.cabinLights.forEach((l, i) => {
      l.position.set(coachX(ci) + (i - 1) * 7, RAIL_Y + (v.mode === "inside" ? 3.35 : 4.6), -0.4);
      const goal = cabinOn ? (v.mode === "inside" ? 3.5 : 6) + this.atm.numbers.lamps * 11 : 0;
      l.intensity += (goal - l.intensity) * damp(3);
    });

    if (v.mode === "ticket") {
      this.renderTicket();
      return;
    }

    const o = this.orbit;
    const t = this.orbitTo;
    const k = damp(3.2);
    o.az += (t.az - o.az) * k;
    o.el += (t.el - o.el) * k;
    o.dist += (t.dist - o.dist) * k;
    o.x += (t.x - o.x) * damp(2.2);
    this.scroll += (this.scrollTo - this.scroll) * damp(12);

    if (v.mode === "intro") {
      if (this.going) this.introT = Math.min(1, this.introT + dt / 7);
      this.introPose(this.introT, this.pose);
      if (this.introT >= 1) {
        this.view = { ...v, mode: "orbit" };
        this.events.onIntroEnd();
      }
    } else {
      this.desired(this.want);
      if (this.blend < 1) {
        const e = ease(this.blend);
        this.pose.pos.lerpVectors(this.from.pos, this.want.pos, e);
        this.pose.target.lerpVectors(this.from.target, this.want.target, e);
        this.pose.up.lerpVectors(this.from.up, this.want.up, e).normalize();
        this.pose.fov = THREE.MathUtils.lerp(this.from.fov, this.want.fov, e);
        // arc over the wall on the way in and out of the coach
        if (v.mode === "inside" || this.from.fov > 60) this.pose.pos.y += Math.sin(e * Math.PI) * 2.5;
      } else copyPose(this.pose, this.want);
    }
    this.placeCamera();

    const s = this.pose.target;
    this.sun.target.position.set(s.x, RAIL_Y, 0);
    this.sun.position.copy(this.atm.sunDir).multiplyScalar(90).add(this.sun.target.position);
    this.renderer.render(this.scene, this.camera);
    this.updateChips();
  };

  private renderTicket() {
    const tc = this.ticketCanvas;
    if (!tc || !tc.width) return;
    const c = this.camera;
    const span = 36 - TRAIN_REAR;
    const x = 22 - ((this.time * 11) % span);
    c.clearViewOffset();
    c.up.set(0, 1, 0);
    c.position.set(x + 9, RAIL_Y + 3.6, 27);
    c.lookAt(x - 2, RAIL_Y + 0.9, 0);
    c.fov = 24;
    c.near = 1;
    c.aspect = tc.width / tc.height;
    c.updateProjectionMatrix();
    this.sun.target.position.set(x, RAIL_Y, 0);
    this.sun.position.copy(this.atm.sunDir).multiplyScalar(90).add(this.sun.target.position);
    this.renderer.render(this.scene, c);
    tc.getContext("2d")!.drawImage(this.renderer.domElement, 0, 0, tc.width, tc.height);
    this.updateChips();
  }

  /* ---------- number tags on the berths ---------- */
  private paintChips() {
    const taken = new Set(this.availability[this.chipCoach] ?? []);
    for (const [no, el] of this.chips) {
      const state = no === this.selected ? "sel" : taken.has(no) ? "taken" : "free";
      el.dataset.state = state;
      el.setAttribute("aria-pressed", String(state === "sel"));
    }
  }
  private updateChips() {
    const v = this.view;
    const coach = this.coaches.find((c) => c.def.id === v.coach);
    const it = this.interiors.get(v.coach);
    const show = v.mode === "coach" && !!coach && !!it && coach.openness > 0.85 && this.blend > 0.85;
    this.chipLayer.style.opacity = show ? "1" : "0";
    this.chipLayer.style.visibility = show ? "visible" : "hidden";
    if (!show) return;
    if (this.chipCoach !== v.coach) {
      this.chipLayer.textContent = "";
      this.chips.clear();
      this.chipCoach = v.coach;
      for (const b of layoutFor(coach.def.cls)) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "chip";
        el.textContent = String(b.no);
        el.setAttribute("aria-label", `Berth ${b.no}, ${TYPE_NAME[b.type]}`);
        el.onclick = () => this.events.onBerth(b.no);
        this.chipLayer.appendChild(el);
        this.chips.set(b.no, el);
      }
      this.paintChips();
    }
    const fit = this.coachFit();
    this.chipLayer.dataset.size = fit.pxm > 70 ? "l" : fit.pxm > 42 ? "m" : "s";
    const p = new THREE.Vector3();
    const top = this.insets.top;
    const bottom = this.H - this.insets.bottom;
    for (const [no, el] of this.chips) {
      it.anchor(no, p).add(coach.group.position).project(this.camera);
      const x = ((p.x + 1) / 2) * this.W;
      const y = ((1 - p.y) / 2) * this.H;
      const inside = y > top + 6 && y < bottom - 6 && x > 0 && x < this.W - this.insets.right;
      el.style.display = inside ? "" : "none";
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }

  /* ---------- touch and mouse ---------- */
  private pickAt(x: number, y: number) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1), this.camera);
    if (this.view.mode === "coach") {
      const coach = this.coaches.find((c) => c.def.id === this.view.coach)!;
      const it = this.interiors.get(this.view.coach);
      if (!it) return;
      coach.group.updateMatrixWorld(true);
      const hit = ray.intersectObjects(it.hits, false)[0];
      if (hit) this.events.onBerth(hit.object.userData.berth as number);
    } else if (this.view.mode === "orbit") {
      const hit = ray.intersectObjects(
        this.coaches.map((c) => c.hit),
        false,
      )[0];
      if (hit) this.events.onCoach(hit.object.userData.coach as string);
    }
  }

  private bindInput() {
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    const onSurface = (e: Event) => e.target instanceof Element && !!e.target.closest("[data-surface]");
    const zoom = (f: number) => {
      if (this.view.mode === "orbit" || this.view.mode === "intro") this.orbitTo.dist = THREE.MathUtils.clamp(this.orbitTo.dist * f, 16, 140);
    };
    const skipIntro = () => {
      if (this.view.mode !== "intro") return;
      this.startBlend(1.2);
      this.view = { ...this.view, mode: "orbit" };
      this.events.onIntroEnd();
    };
    const down = (e: PointerEvent) => {
      if (!onSurface(e)) return;
      skipIntro();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      pinch = 0;
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoom(pinch / d);
        pinch = d;
        return;
      }
      const v = this.view;
      if (v.mode === "orbit") {
        this.orbitTo.az -= dx * 0.0065;
        if (e.pointerType === "mouse") this.orbitTo.el = THREE.MathUtils.clamp(this.orbitTo.el + dy * 0.004, -0.02, 1.35);
      } else if (v.mode === "inside") {
        this.look.yaw += dx * 0.0052;
        this.look.pitch = THREE.MathUtils.clamp(this.look.pitch + dy * 0.0042, -1.25, 1.1);
      } else if (v.mode === "coach" && v.portrait) {
        const fit = this.coachFit();
        if (fit.range > 0) {
          this.scrollTo = THREE.MathUtils.clamp(this.scrollTo - dy / (fit.range * fit.pxm), 0, 1);
          this.events.onScroll(this.scrollTo);
        }
      }
    };
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      const onChip = e.target instanceof Element && !!e.target.closest(".chip");
      if (e.type === "pointerup" && moved < 8 && !onChip) this.pickAt(e.clientX, e.clientY);
    };
    const wheel = (e: WheelEvent) => {
      if (!onSurface(e)) return;
      skipIntro();
      if (this.view.mode === "coach" && this.view.portrait) {
        this.scrollTo = THREE.MathUtils.clamp(this.scrollTo + e.deltaY / 1500, 0, 1);
        this.events.onScroll(this.scrollTo);
      } else if (window.innerWidth >= 900 && !(e.target as Element).closest(".explore-scroll")) {
        e.preventDefault();
        zoom(Math.exp(e.deltaY * 0.001));
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (!d) return;
      if (this.view.mode === "orbit") this.orbitTo.az += d * 0.25;
      if (this.view.mode === "inside") this.look.yaw -= d * 0.25;
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    this.cleanup.push(() => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
    });
  }
}
