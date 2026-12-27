"use client";

import { CLASSES, CLASS_ORDER, COACHES, SOLD_OUT, layoutFor, type Availability, type ClassKey, type TimeKey } from "@/lib/train";

export const freeIn = (a: Availability, id: string) => {
  const c = COACHES.find((x) => x.id === id)!;
  return Math.max(0, layoutFor(c.cls).length - (a[id]?.length ?? 0));
};
export const statusWords = (s: string) => (s.startsWith("RAC") ? "Reservation against cancellation" : "Waiting list");

interface Props {
  train: TimeKey;
  availability: Availability;
  cls: ClassKey;
  coach: string;
  vertical: boolean;
  onClass(c: ClassKey): void;
  onCoach(id: string): void;
  onOpen(): void;
}

export default function ExplorePanel({ train, availability, cls, coach, vertical, onClass, onCoach, onOpen }: Props) {
  const list = vertical ? COACHES : [...COACHES].reverse();
  const engine = (
    <div className="tv-engine" aria-label="Engine">
      <span className="tv-engine-body" />
      <small>Engine</small>
    </div>
  );
  return (
    <div className="panel">
      <div className="tv" role="group" aria-label="The train seen from above">
        {vertical && engine}
        {list.map((c) => {
          const full = SOLD_OUT[train][c.cls];
          const free = freeIn(availability, c.id);
          return (
            <button key={c.id} className="tv-coach" aria-pressed={coach === c.id} onClick={() => onCoach(c.id)}>
              <span className="tv-roof">
                <b>{c.id}</b>
              </span>
              <span className={`tv-free ${full || !free ? "tv-full" : ""}`}>
                {full ?? (free ? `${free} free` : "Full")}
                {vertical && <em> · {CLASSES[c.cls].name}</em>}
              </span>
            </button>
          );
        })}
        {!vertical && engine}
      </div>

      <div className="classes">
        {CLASS_ORDER.map((k) => {
          const info = CLASSES[k];
          const coaches = COACHES.filter((c) => c.cls === k);
          const free = coaches.reduce((s, c) => s + freeIn(availability, c.id), 0);
          const full = SOLD_OUT[train][k];
          return (
            <button key={k} className="class-card" aria-pressed={cls === k} onClick={() => onClass(k)}>
              <span className="class-name">{info.name}</span>
              <span className="class-fare">₹{info.fare}</span>
              {full || !free ? (
                <span className="class-left class-wait">
                  <b>{full ?? "Full"}</b> {full ? statusWords(full) : ""}
                </span>
              ) : (
                <span className="class-left">
                  <b>{free}</b> {k === "CC" ? "seats" : "berths"} left
                </span>
              )}
              <span className="class-note">{info.note}</span>
            </button>
          );
        })}
        <button className="btn btn-accent open-btn" onClick={onOpen}>
          Open coach {coach}
        </button>
      </div>
    </div>
  );
}
