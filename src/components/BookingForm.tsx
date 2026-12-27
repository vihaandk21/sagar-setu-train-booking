"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  CLASSES,
  COACHES,
  FROM,
  TO,
  TYPE_NAME,
  fareFor,
  isHighBerth,
  isLowBerth,
  layoutFor,
  niceDate,
  unitName,
  type Availability,
  type Booking,
  type TimeKey,
  type TrainService,
} from "@/lib/train";

interface Props {
  service: TrainService;
  date: string;
  coach: string;
  berth: number;
  availability: Availability;
  onTake(coach: string, berth: number): void;
  onClose(): void;
  onBooked(b: Booking): void;
  onStale(): void;
}

type Field = "name" | "age" | "gender" | "mobile";

export default function BookingForm({ service, date, coach, berth, availability, onTake, onClose, onBooked, onStale }: Props) {
  const [v, setV] = useState({ name: "", age: "", gender: "", mobile: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const def = COACHES.find((c) => c.id === coach)!;
  const b = layoutFor(def.cls).find((x) => x.no === berth)!;
  const fare = fareFor(def.cls);

  // an older passenger on a high berth is offered a lower one, in this coach first
  let offer: { coach: string; no: number; type: string } | null = null;
  if (Number(v.age) >= 60 && isHighBerth(b.type)) {
    for (const c of [def, ...COACHES.filter((x) => x.cls === def.cls && x.id !== def.id)]) {
      const taken = new Set(availability[c.id]);
      const low = layoutFor(c.cls)
        .filter((x) => isLowBerth(x.type) && !taken.has(x.no))
        .sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
      if (low) {
        offer = { coach: c.id, no: low.no, type: TYPE_NAME[low.type].toLowerCase() };
        break;
      }
    }
  }

  const set = (k: Field, value: string) => {
    setV((o) => ({ ...o, [k]: value }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const bad: Partial<Record<Field, string>> = {};
    const age = Number(v.age);
    if (v.name.trim().length < 2) bad.name = "Please tell us the passenger's name.";
    if (!v.age) bad.age = "Age, please.";
    else if (!Number.isInteger(age) || age < 5 || age > 110) bad.age = "5 to 110.";
    if (!v.gender) bad.gender = "Please pick one.";
    if (!v.mobile) bad.mobile = "We need one mobile number.";
    else if (!/^[6-9]\d{9}$/.test(v.mobile)) bad.mobile = "Ten digits, starting with 6 to 9, please.";
    setErrors(bad);
    setProblem("");
    const first = Object.keys(bad)[0];
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ train: service.id as TimeKey, date, coach, berth, ...v, age }),
      });
      const data = (await res.json()) as { booking?: Booking; error?: string };
      if (data.booking) onBooked(data.booking);
      else {
        setProblem(data.error ?? "Something went wrong. Please try again.");
        if (res.status === 409) onStale();
      }
    } catch {
      setProblem("We could not reach the booking desk. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const row = (k: Field, label: string, input: ReactNode) => (
    <div className="field">
      <label htmlFor={`f-${k}`}>{label}</label>
      {input}
      <p className="field-error" role="alert">
        {errors[k]}
      </p>
    </div>
  );

  return (
    <form className="paper form" onSubmit={submit} noValidate>
      <div className="form-head">
        <h2>Reservation slip</h2>
        <button type="button" className="btn btn-plain" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="sample">A sample only. Nothing is paid and no real berth is held.</p>

      <div className="slip">
        <span>
          {service.number} {service.name}
        </span>
        <span>
          {FROM.name} → {TO.name} · {niceDate(date)} · {service.departs}
        </span>
        <strong>
          Coach {coach} · {unitName(def.cls)} {berth} · {TYPE_NAME[b.type]}
        </strong>
        <span>{CLASSES[def.cls].name}</span>
      </div>

      {row("name", "Passenger name", <input id="f-name" value={v.name} maxLength={40} autoComplete="name" onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />)}
      <div className="two">
        {row("age", "Age", <input id="f-age" value={v.age} inputMode="numeric" maxLength={3} onChange={(e) => set("age", e.target.value.replace(/\D/g, ""))} aria-invalid={!!errors.age} />)}
        {row(
          "gender",
          "Gender",
          <div className="seg" role="radiogroup" id="f-gender" tabIndex={-1}>
            {["Female", "Male", "Other"].map((g) => (
              <button type="button" role="radio" aria-checked={v.gender === g} key={g} onClick={() => set("gender", g)}>
                {g}
              </button>
            ))}
          </div>,
        )}
      </div>

      {offer && (
        <div className="offer" role="status">
          <p>
            An upper berth can be a hard climb. {offer.type[0].toUpperCase() + offer.type.slice(1)} {offer.no} in coach {offer.coach} is free.
          </p>
          <button type="button" className="btn" onClick={() => onTake(offer.coach, offer.no)}>
            Take berth {offer.no}
          </button>
        </div>
      )}

      {row("mobile", "Mobile number", <input id="f-mobile" value={v.mobile} inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="10 digits" onChange={(e) => set("mobile", e.target.value.replace(/\D/g, ""))} aria-invalid={!!errors.mobile} />)}

      <dl className="fare">
        {fare.lines.map((l) => (
          <div key={l.label}>
            <dt>{l.label}</dt>
            <dd>₹{l.amount}</dd>
          </div>
        ))}
        <div className="total">
          <dt>Total</dt>
          <dd>₹{fare.total}</dd>
        </div>
      </dl>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <button className="btn btn-accent wide" disabled={busy}>
        {busy ? "Printing your ticket…" : `Get my ticket · ₹${fare.total}`}
      </button>
    </form>
  );
}
