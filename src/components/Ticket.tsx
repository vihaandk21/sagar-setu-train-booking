"use client";

import { useEffect, useRef, useState } from "react";
import { CLASSES, COACHES, FROM, LINE_NAME, TO, TRAINS, TYPE_NAME, layoutFor, niceDate, unitName, type Booking } from "@/lib/train";

interface Props {
  booking: Booking;
  photos: boolean;
  onWindow(c: HTMLCanvasElement | null): void;
  onAgain(): void;
}

function details(b: Booking) {
  const service = TRAINS.find((t) => t.id === b.train)!;
  const coach = COACHES.find((c) => c.id === b.coach)!;
  const berth = layoutFor(coach.cls).find((x) => x.no === b.berth)!;
  return { service, cls: CLASSES[coach.cls], type: TYPE_NAME[berth.type], unit: unitName(coach.cls) };
}

/** draw the whole ticket as a picture, stub and all */
function savePicture(b: Booking, win: HTMLCanvasElement) {
  const { service, cls, type, unit } = details(b);
  const c = document.createElement("canvas");
  c.width = 1600;
  c.height = 820;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f2e8cf";
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(120,90,40,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  const text = (t: string, x: number, y: number, size: number, color = "#22303a", font = "Mukta", weight = 400, max?: number) => {
    g.fillStyle = color;
    g.font = `${weight} ${size}px ${font}, sans-serif`;
    g.fillText(t, x, y, max);
  };
  const label = (t: string, x: number, y: number) => text(t, x, y, 22, "#8a6f4a");
  g.strokeStyle = "#7c5a34";
  g.lineWidth = 3;
  g.strokeRect(26, 26, 1548, 768);
  text(LINE_NAME, 56, 94, 54, "#7a2418", "Marcellus");
  text("Sample reservation ticket · not valid for travel", 640, 88, 26, "#8a6f4a", "Mukta", 400, 560);

  g.save();
  g.beginPath();
  g.roundRect(56, 122, 1140, 270, 26);
  g.clip();
  const s = Math.max(1140 / win.width, 270 / win.height);
  g.drawImage(win, 56 + (1140 - win.width * s) / 2, 122 + (270 - win.height * s) / 2, win.width * s, win.height * s);
  g.restore();
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(56, 122, 1140, 270, 26);
  g.stroke();

  text(FROM.code, 56, 484, 84, "#22303a", "Marcellus");
  text(`${FROM.name} · ${service.departs}`, 58, 520, 26);
  text("→", 340, 478, 60, "#7a2418");
  text(TO.code, 456, 484, 84, "#22303a", "Marcellus");
  text(`${TO.name} · ${service.arrives}`, 458, 520, 26);
  label("TRAIN", 800, 446);
  text(`${service.number} ${service.name}`, 800, 486, 34, "#22303a", "Mukta", 700, 390);
  label("DATE", 800, 526);
  text(niceDate(b.date), 800, 562, 32, "#22303a", "Mukta", 700);

  const cols: Array<[string, string, number]> = [
    ["COACH", b.coach, 56],
    [unit.toUpperCase(), String(b.berth), 260],
    ["TYPE", type, 460],
    ["CLASS", cls.name, 800],
  ];
  for (const [l, val, x] of cols) {
    label(l, x, 604);
    text(val, x, 660, x < 400 ? 58 : 36, "#22303a", "Mukta", 700, 380);
  }
  label("PASSENGER", 56, 710);
  text(`${b.name}  ·  ${b.age}  ·  ${b.gender}`, 56, 756, 40, "#22303a", "Mukta", 700, 720);
  label("FARE (sample)", 800, 710);
  text(`₹${b.fare}`, 800, 756, 40, "#22303a", "Mukta", 700);

  g.setLineDash([10, 12]);
  g.beginPath();
  g.moveTo(1232, 30);
  g.lineTo(1232, 790);
  g.stroke();
  g.setLineDash([]);
  label("PNR", 1266, 100);
  text(b.pnr, 1266, 144, 40, "#22303a", "Mukta", 700);
  label(`COACH / ${unit.toUpperCase()}`, 1266, 220);
  text(`${b.coach} / ${b.berth}`, 1266, 290, 64, "#7a2418", "Mukta", 700, 290);
  label("ROUTE", 1266, 370);
  text(`${FROM.code} → ${TO.code}`, 1266, 414, 38, "#22303a", "Mukta", 700);
  label("DATE", 1266, 480);
  text(niceDate(b.date), 1266, 520, 30, "#22303a", "Mukta", 700, 290);
  for (let x = 1266, i = 0; x < 1540; i++) {
    const w = 2 + ((Number(b.pnr[i % 10]) * 7 + i) % 7);
    g.fillStyle = "#22303a";
    g.fillRect(x, 640, w, 100);
    x += w + 4;
  }

  c.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ticket-${b.pnr}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, "image/png");
}

export default function Ticket({ booking: b, photos, onWindow, onAgain }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [torn, setTorn] = useState(false);
  const { service, cls, type, unit } = details(b);

  useEffect(() => {
    const c = ref.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      c.width = Math.round(c.clientWidth * dpr);
      c.height = Math.round(c.clientHeight * dpr);
    };
    size();
    window.addEventListener("resize", size);
    let raf = 0;
    if (photos) {
      const img = new Image();
      img.src = `/photos/${b.train}.jpg`;
      const draw = (t: number) => {
        raf = requestAnimationFrame(draw);
        if (!img.complete || !img.width) return;
        const s = Math.max(c.width / img.width, c.height / img.height) * 1.3;
        const x = (Math.sin(t / 4000) * 0.5 - 0.5) * (img.width * s - c.width);
        c.getContext("2d")!.drawImage(img, x, (c.height - img.height * s) / 2, img.width * s, img.height * s);
      };
      raf = requestAnimationFrame(draw);
    } else onWindow(c);
    return () => {
      window.removeEventListener("resize", size);
      cancelAnimationFrame(raf);
      onWindow(null);
    };
  }, [photos, b.train, onWindow]);

  return (
    <div className="ticket-screen">
      <p className="ticket-lede">Your {unit.toLowerCase()} is booked. Have a good crossing.</p>
      <article className="ticket" aria-label="Your ticket">
        <div className="ticket-main">
          <header>
            <h2>{LINE_NAME}</h2>
            <span>Sample ticket · not valid for travel</span>
          </header>
          <canvas ref={ref} className="ticket-window" aria-label="The train rolling past" />
          <div className="ticket-route">
            <div>
              <b>{FROM.code}</b>
              <span>
                {FROM.name} · {service.departs}
              </span>
            </div>
            <i>→</i>
            <div>
              <b>{TO.code}</b>
              <span>
                {TO.name} · {service.arrives}
              </span>
            </div>
          </div>
          <dl className="ticket-grid">
            <div className="big">
              <dt>Coach</dt>
              <dd>{b.coach}</dd>
            </div>
            <div className="big">
              <dt>{unit}</dt>
              <dd>{b.berth}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{niceDate(b.date)}</dd>
            </div>
            <div>
              <dt>{unit} type</dt>
              <dd>{type}</dd>
            </div>
            <div className="wide2">
              <dt>Passenger</dt>
              <dd>
                {b.name} · {b.age} · {b.gender}
              </dd>
            </div>
            <div className="wide2">
              <dt>Train and class</dt>
              <dd>
                {service.number} {service.name} · {cls.name} · ₹{b.fare}
              </dd>
            </div>
          </dl>
        </div>
        <button className={`stub ${torn ? "stub-torn" : ""}`} onClick={() => setTorn((t) => !t)} aria-label={torn ? "Put the stub back" : "Tear off the stub"}>
          <span>PNR</span>
          <b>{b.pnr}</b>
          <span>Coach / {unit.toLowerCase()}</span>
          <strong>
            {b.coach}/{b.berth}
          </strong>
          <span>
            {FROM.code} → {TO.code}
          </span>
          <span>{niceDate(b.date)}</span>
          <i className="barcode" />
          <em>{torn ? "Put it back" : "Tear here"}</em>
        </button>
      </article>
      <div className="ticket-actions">
        <button className="btn btn-accent" onClick={() => ref.current && savePicture(b, ref.current)}>
          Save as picture
        </button>
        <button className="btn" onClick={onAgain}>
          Book another
        </button>
      </div>
    </div>
  );
}
