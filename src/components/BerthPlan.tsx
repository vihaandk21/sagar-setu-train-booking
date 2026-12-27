"use client";

import { FIRST_CABINS, TYPE_NAME, layoutFor, type Berth, type ClassKey } from "@/lib/train";

interface Props {
  cls: ClassKey;
  taken: Set<number>;
  selected: number | null;
  upright: boolean;
  onPick(no: number): void;
}

export default function BerthPlan({ cls, taken, selected, upright, onPick }: Props) {
  const layout = layoutFor(cls);
  const cell = (b: Berth | undefined, key: string | number) => {
    if (!b) return <span key={key} className="cell cell-none" />;
    const state = b.no === selected ? "sel" : taken.has(b.no) ? "taken" : "free";
    return (
      <button
        key={b.no}
        className="cell"
        data-state={state}
        data-berth={b.no}
        disabled={state === "taken"}
        aria-pressed={state === "sel"}
        aria-label={`Berth ${b.no}, ${TYPE_NAME[b.type]}, ${state === "sel" ? "chosen" : state}`}
        onClick={() => onPick(b.no)}
      >
        {b.no}
      </button>
    );
  };

  const groups = [...new Set(layout.map((b) => b.bay))].map((bay) => layout.filter((b) => b.bay === bay));

  if (cls === "CC") {
    // across the coach: window, middle, aisle | aisle, window
    return (
      <div className={`plan ${upright ? "plan-up" : "plan-flat"}`}>
        {!upright && <Labels rows={["Window", "Aisle", "", "Aisle", "Middle", "Window"]} />}
        {groups.map((seats, i) => {
          const [w1, m, a1, a2, w2] = seats;
          return (
            <div key={i} className="bay">
              {upright ? [w1, m, a1, null, a2, w2].map((s, k) => (s ? cell(s, k) : <span key="g" className="gang" />)) : [w2, a2, null, a1, m, w1].map((s, k) => (s ? cell(s, k) : <span key="g" className="gang" />))}
            </div>
          );
        })}
      </div>
    );
  }

  const two = cls === "2A" || cls === "1A";
  const tiers: Array<0 | 1 | 2> = two ? [0, 2] : [0, 1, 2];
  const hasSide = cls !== "1A";
  const rowNames = [...(hasSide ? ["Side upper", "Side lower"] : ["Corridor", " "]), "", ...[...tiers].reverse().map((t) => ["Lower", "Middle", "Upper"][t])];

  return (
    <div className={`plan ${upright ? "plan-up" : "plan-flat"}`}>
      {upright ? (
        <div className="up-head" style={{ gridTemplateColumns: `repeat(${tiers.length}, var(--cw)) 14px repeat(2, var(--cw))` }}>
          {tiers.map((t) => (
            <span key={t}>{["Lower", "Middle", "Upper"][t]}</span>
          ))}
          <span />
          {hasSide && (
            <span style={{ gridColumn: "span 2" }}>
              Side <small>low · up</small>
            </span>
          )}
        </div>
      ) : (
        <Labels rows={rowNames} />
      )}
      {groups.map((g, i) => {
        const faces = cls === "1A" && FIRST_CABINS[i] === 2 ? [-1] : [-1, 1];
        const at = (face: number, tier: number) => g.find((b) => b.face === face && b.tier === tier);
        const sl = g.find((b) => b.type === "SL");
        const su = g.find((b) => b.type === "SU");
        const name = cls === "1A" ? `Cabin ${"ABCDEFG"[i]}` : `Bay ${i + 1}`;
        return upright ? (
          <div key={i} className="bay-up" aria-label={name}>
            <div className="bay-main" style={{ gridTemplateColumns: `repeat(${tiers.length}, var(--cw))` }}>
              {faces.flatMap((f) => tiers.map((t) => cell(at(f, t), `${f}${t}`)))}
            </div>
            <span className="gang" />
            <div className="bay-side">
              {hasSide && (
                <>
                  {cell(sl, "sl")}
                  {cell(su, "su")}
                </>
              )}
            </div>
          </div>
        ) : (
          <div key={i} className="bay" aria-label={name}>
            {hasSide ? (
              <div className="side-pair">
                {cell(su, "su")}
                {cell(sl, "sl")}
              </div>
            ) : (
              <span className="bay-title">{name}</span>
            )}
            <span className="gang" />
            <div className="bay-main" style={{ gridTemplateColumns: `repeat(${faces.length}, var(--cw))` }}>
              {[...tiers].reverse().flatMap((t) => faces.map((f) => cell(at(f, t), `${f}${t}`)))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Labels({ rows }: { rows: string[] }) {
  return (
    <div className="plan-labels" aria-hidden>
      {rows.map((r, i) => (r ? <span key={i}>{r}</span> : <span key={i} className="gang" />))}
    </div>
  );
}
