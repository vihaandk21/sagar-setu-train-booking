"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Engine, Mode } from "@/three/engine";
import {
  CLASSES,
  COACHES,
  FROM,
  LINE_NAME,
  SOLD_OUT,
  TO,
  TRAINS,
  TYPE_NAME,
  fareFor,
  isoDate,
  layoutFor,
  localAvailability,
  suggestBerth,
  unitName,
  type Availability,
  type Booking,
  type ClassKey,
  type TimeKey,
} from "@/lib/train";
import Splash from "./Splash";
import ExplorePanel, { freeIn, statusWords } from "./ExplorePanel";
import BerthPlan from "./BerthPlan";
import BookingForm from "./BookingForm";
import Ticket from "./Ticket";

type Screen = "explore" | "coach" | "inside" | "book" | "ticket";
const COACH_ROW = [...COACHES].reverse();

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chipRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const planRef = useRef<HTMLDivElement>(null);

  const [ready, setReady] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [progress, setProgress] = useState(0);
  const [opened, setOpened] = useState(false);
  const [splashGone, setSplashGone] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [size, setSize] = useState({ w: 1280, h: 800 });

  const [screen, setScreen] = useState<Screen>("explore");
  const [train, setTrain] = useState<TimeKey>("morning");
  const [date, setDate] = useState(() => isoDate(1));
  const [coach, setCoach] = useState("S1");
  const [pick, setPick] = useState<{ coach: string; no: number } | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [remote, setRemote] = useState<{ key: string; data: Availability } | null>(null);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState("");
  const [headerEl, setHeaderEl] = useState<HTMLElement | null>(null);
  const [dockEl, setDockEl] = useState<HTMLElement | null>(null);
  const [measured, setMeasured] = useState({ header: 0, dock: 0, dockW: 0 });

  // a phone held sideways: upright coach on the left, plan on the right
  const short = size.h < 520 && size.w > size.h;
  const small = short || size.w / size.h < 0.95 || size.w < 640;
  const stacked = small || size.h < 620;

  const key = `${train}|${date}`;
  const local = useMemo(() => localAvailability(train, date), [train, date]);
  const availability = remote?.key === key ? remote.data : local;

  const def = COACHES.find((c) => c.id === coach)!;
  const cls: ClassKey = def.cls;
  const taken = useMemo(() => new Set(availability[coach]), [availability, coach]);
  const berth = pick && pick.coach === coach && !taken.has(pick.no) ? pick.no : suggestBerth(cls, taken);
  const berthInfo = berth === null ? null : layoutFor(cls).find((b) => b.no === berth)!;
  const service = TRAINS.find((t) => t.id === train)!;
  const soldOut = SOLD_OUT[train][cls];
  const fare = fareFor(cls);
  const free = freeIn(availability, coach);

  /* ---------- availability ---------- */
  useEffect(() => {
    const ctl = new AbortController();
    fetch(`/api/availability?train=${train}&date=${date}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { availability: Availability }) => setRemote({ key: `${train}|${date}`, data: d.availability }))
      .catch(() => {});
    return () => ctl.abort();
  }, [train, date, tick]);

  /* ---------- boot ---------- */
  const berthHandler = useRef<(no: number) => void>(() => {});
  const coachHandler = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    const onSize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    onSize();
    window.addEventListener("resize", onSize);
    return () => window.removeEventListener("resize", onSize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const started = performance.now();
    let current: Engine | null = null;

    const finish = () => {
      // let the line be seen reaching the far side before the page opens
      const wait = Math.max(500, 2200 - (performance.now() - started));
      setTimeout(() => {
        if (cancelled) return;
        setOpened(true);
        setTimeout(() => {
          current?.go();
          setSplashGone(true);
        }, 900);
      }, wait);
    };

    const showPhotos = () => {
      current?.dispose();
      current = null;
      engine.current = null;
      if (cancelled) return;
      setPhotos(true);
      setReady(false);
      setIntroDone(true);
      const img = new Image();
      img.onload = img.onerror = () => {
        setProgress(1);
        finish();
      };
      img.src = "/photos/morning.jpg";
    };

    (async () => {
      try {
        if (new URLSearchParams(location.search).has("photos")) throw new Error("photos asked for");
        if (!document.createElement("canvas").getContext("webgl2")) throw new Error("no WebGL");
        const { Engine } = await import("@/three/engine");
        if (cancelled) return;
        setProgress(0.06);
        current = new Engine(canvasRef.current!, chipRef.current!, "morning", {
          onBerth: (no) => berthHandler.current(no),
          onCoach: (id) => coachHandler.current(id),
          onScroll: (s) => {
            const el = planRef.current;
            if (el) el.scrollTop = s * (el.scrollHeight - el.clientHeight);
          },
          onIntroEnd: () => setIntroDone(true),
          onFail: showPhotos,
        });
        // never leave anyone waiting on a white page: after a long while, show photographs
        let watchdog = 0;
        await Promise.race([
          current.init((p) => !cancelled && setProgress(p)),
          new Promise((_, reject) => (watchdog = window.setTimeout(() => reject(new Error("3D took too long")), 45000))),
        ]);
        window.clearTimeout(watchdog);
        if (cancelled) return;
        engine.current = current;
        setReady(true);
        finish();
      } catch (err) {
        console.warn("Showing photographs instead of 3D:", err);
        showPhotos();
      }
    })();

    return () => {
      cancelled = true;
      current?.dispose();
      engine.current = null;
    };
  }, []);

  /* ---------- measure what covers the view ---------- */
  useEffect(() => {
    const read = () => setMeasured({ header: headerEl?.getBoundingClientRect().height ?? 0, dock: dockEl?.offsetHeight ?? 0, dockW: dockEl?.offsetWidth ?? 0 });
    read();
    const ro = new ResizeObserver(read);
    if (headerEl) ro.observe(headerEl);
    if (dockEl) ro.observe(dockEl);
    return () => ro.disconnect();
  }, [headerEl, dockEl]);

  /* ---------- tell the 3D view what to show ---------- */
  useEffect(() => {
    if (ready) engine.current?.setTrain(train);
  }, [ready, train]);
  useEffect(() => {
    if (ready) engine.current?.setAvailability(availability);
  }, [ready, availability]);
  useEffect(() => {
    if (!ready) return;
    const mode: Mode = screen === "explore" ? (introDone ? "orbit" : "intro") : screen === "book" ? "coach" : screen;
    const insets = { top: 0, right: 0, bottom: 0, left: 0 };
    if (screen === "explore" && introDone) {
      insets.top = measured.header;
      insets.bottom = stacked ? size.h * 0.4 : measured.dock;
    } else if (screen === "coach" || screen === "book") {
      insets.top = measured.header;
      if (short) insets.right = measured.dockW;
      else insets.bottom = measured.dock;
      if (screen === "book" && !small) {
        insets.right = Math.min(430, size.w * 0.45);
      }
    }
    engine.current?.setView({ mode, coach, insets, portrait: small });
  }, [ready, screen, coach, small, short, stacked, size, measured, introDone]);
  useEffect(() => {
    if (ready) engine.current?.setSelected(berth);
  }, [ready, berth]);

  /* upright screens: keep the chosen berth in the plan, and so the coach, in view */
  const inCoach = screen === "coach" || screen === "book";
  useEffect(() => {
    const box = planRef.current;
    if (!inCoach || !small || !box || berth === null) return;
    const id = setTimeout(() => {
      const el = box.querySelector<HTMLElement>(`[data-berth="${berth}"]`);
      if (!el) return;
      const max = box.scrollHeight - box.clientHeight;
      const delta = el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + el.offsetHeight / 2;
      const top = Math.max(0, Math.min(max, box.scrollTop + delta));
      box.scrollTo({ top, behavior: "smooth" });
      engine.current?.setScroll(max > 0 ? top / max : 0);
    }, 60);
    return () => clearTimeout(id);
  }, [inCoach, screen, small, coach, berth, ready]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  /* ---------- actions ---------- */
  const chooseBerth = (no: number) => {
    if (taken.has(no)) setToast(`${unitName(cls)} ${no} is already taken.`);
    else setPick({ coach, no });
  };
  const showCoach = (id: string) => {
    setCoach(id);
    if (screen === "explore") engine.current?.focusCoach(id);
  };
  const chooseClass = (k: ClassKey) => {
    const best = COACHES.filter((c) => c.cls === k).sort((a, b) => freeIn(availability, b.id) - freeIn(availability, a.id))[0];
    showCoach(best.id);
    // on a phone, come back up to watch the view travel to that coach
    document.querySelector(".explore-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    berthHandler.current = chooseBerth;
    coachHandler.current = showCoach;
  });

  const backToTrain = () => {
    setScreen("explore");
    engine.current?.focusCoach(coach);
  };
  const onWindow = useCallback((c: HTMLCanvasElement | null) => engine.current?.setTicketWindow(c), []);

  const showUI = splashGone && introDone;
  const photoSrc = screen === "inside" ? "interior" : train;

  const berthLine = berthInfo ? (
    <>
      <b>{unitName(cls)} {berth}</b>
      <span>
        {TYPE_NAME[berthInfo.type]} · Coach {coach}
      </span>
    </>
  ) : (
    <>
      <b className="wait">{soldOut ?? "Full"}</b>
      <span>{soldOut ? statusWords(soldOut) : "No free berth"} · pick another coach or train</span>
    </>
  );

  return (
    <main className={`app ${small ? "is-small" : ""} ${stacked ? "is-stacked" : ""} ${screen === "book" ? "booking" : ""} ${short ? "is-short" : ""}`}>
      {photos ? (
        <div className="photos" aria-hidden>
          {["morning", "sunset", "blue", "night", "interior"].map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p} src={`/photos/${p}.jpg`} alt="" className={p === photoSrc ? "on" : ""} />
          ))}
        </div>
      ) : null}
      <canvas ref={canvasRef} className="stage" style={{ display: photos ? "none" : undefined }} aria-label="3D view of the train on its sea bridge" />

      {/* the part of the screen one can drag to look around */}
      {!(screen === "explore" && stacked) && screen !== "ticket" && <div className="surface" data-surface data-mode={screen} />}

      <div ref={chipRef} className="chips" data-surface="chips" />

      {showUI && screen === "explore" && (
        <>
          <header ref={setHeaderEl} className="header">
            <div className="brand">
              <strong>{LINE_NAME}</strong>
              <span>
                {FROM.name} → {TO.name}
              </span>
            </div>
            <div className="trains" role="group" aria-label="Choose a train">
              {TRAINS.map((t) => (
                <button key={t.id} aria-pressed={train === t.id} onClick={() => setTrain(t.id)}>
                  <b>{t.label}</b>
                  <span>{t.departs}</span>
                </button>
              ))}
            </div>
            <label className="date">
              <span>Journey date</span>
              <input type="date" value={date} min={isoDate(0)} max={isoDate(60)} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </label>
          </header>
          {stacked ? (
            <div className="explore-scroll">
              <div className="hero" data-surface>
                <p className="hint">
                  {service.number} {service.name} · swipe sideways to turn the train
                </p>
              </div>
              <ExplorePanel vertical train={train} availability={availability} cls={cls} coach={coach} onClass={chooseClass} onCoach={showCoach} onOpen={() => setScreen("coach")} />
              <div className="sticky-cta">
                <div>
                  <b>₹{fare.total}</b>
                  <span>
                    {CLASSES[cls].name} · {soldOut ?? `${free} free in ${coach}`}
                  </span>
                </div>
                <button className="btn btn-accent" onClick={() => setScreen("coach")}>
                  Open coach {coach}
                </button>
              </div>
            </div>
          ) : (
            <div ref={setDockEl} className="explore-dock">
              <p className="hint">
                {service.number} {service.name} · {photos ? "Photographs shown on this device" : "drag to turn round the train, scroll to come closer"}
              </p>
              <ExplorePanel vertical={false} train={train} availability={availability} cls={cls} coach={coach} onClass={chooseClass} onCoach={showCoach} onOpen={() => setScreen("coach")} />
            </div>
          )}
        </>
      )}

      {(screen === "coach" || (screen === "book" && !small)) && (
        <>
          <header ref={setHeaderEl} className="coach-head">
            <button className="btn back" onClick={backToTrain}>
              ← Whole train
            </button>
            <nav className="coach-row" aria-label="Coaches">
              {COACH_ROW.map((c) => (
                <button key={c.id} aria-pressed={coach === c.id} onClick={() => showCoach(c.id)}>
                  {c.id}
                </button>
              ))}
              <span className="eng" aria-hidden>
                🚆
              </span>
            </nav>
            <div className="coach-title">
              <b>
                {coach} · {CLASSES[cls].name}
              </b>
              <span>{soldOut ? `${soldOut} · ${statusWords(soldOut)}` : `${free} free · ${service.label} train`}</span>
            </div>
          </header>
          <div ref={setDockEl} className="dock" style={short ? { top: measured.header } : undefined}>
            <div
              className="plan-scroll"
              ref={planRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const max = el.scrollHeight - el.clientHeight;
                if (small && max > 0) engine.current?.setScroll(el.scrollTop / max);
              }}
            >
              <BerthPlan cls={cls} taken={taken} selected={berth} upright={small} onPick={chooseBerth} />
            </div>
            <div className="summary">
              <div className="legend">
                <span>
                  <i data-state="free" /> Free
                </span>
                <span>
                  <i data-state="taken" /> Taken
                </span>
                <span>
                  <i data-state="sel" /> Yours
                </span>
              </div>
              <div className="pick">
                <div className="pick-text">{berthLine}</div>
                <strong>₹{fare.total}</strong>
              </div>
              <div className="actions">
                <button className="btn" disabled={berth === null} onClick={() => setScreen("inside")}>
                  Go down into the coach
                </button>
                <button className="btn btn-accent" disabled={berth === null || screen === "book"} onClick={() => setScreen("book")}>
                  Book this {unitName(cls).toLowerCase()}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {screen === "inside" && berthInfo && (
        <>
          <div className="inside-card">
            <b>
              Coach {coach} · {unitName(cls)} {berth}
            </b>
            <span>
              {TYPE_NAME[berthInfo.type]} · {photos ? "a photograph of the coach" : "drag to look round"}
            </span>
          </div>
          <div className="inside-bar">
            <button className="btn" onClick={() => setScreen("coach")}>
              ↑ Back up
            </button>
            <strong>₹{fare.total}</strong>
            <button className="btn btn-accent" onClick={() => setScreen("book")}>
              Book this {unitName(cls).toLowerCase()}
            </button>
          </div>
        </>
      )}

      {screen === "book" && berth !== null && (
        <div className="drawer">
          <BookingForm
            service={service}
            date={date}
            coach={coach}
            berth={berth}
            availability={availability}
            onTake={(c, no) => {
              setCoach(c);
              setPick({ coach: c, no });
            }}
            onClose={() => setScreen("coach")}
            onStale={() => setTick((t) => t + 1)}
            onBooked={(b) => {
              setBooking(b);
              setScreen("ticket");
              setTick((t) => t + 1);
            }}
          />
        </div>
      )}

      {screen === "ticket" && booking && (
        <Ticket
          booking={booking}
          photos={photos}
          onWindow={onWindow}
          onAgain={() => {
            setBooking(null);
            setPick(null);
            backToTrain();
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {!splashGone && <Splash progress={progress} open={opened} />}
    </main>
  );
}
