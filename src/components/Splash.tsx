"use client";

import { LINE_NAME } from "@/lib/train";

/** A white page, the name on a thin line, mirrored like still water. It opens along the line. */
export default function Splash({ progress, open }: { progress: number; open: boolean }) {
  return (
    <div className={`splash ${open ? "splash-open" : ""}`} aria-hidden={open}>
      <div className="splash-half splash-top">
        <h1 className="splash-name">{LINE_NAME}</h1>
      </div>
      <div className="splash-half splash-bottom">
        <div className="splash-name splash-mirror" aria-hidden>
          {LINE_NAME}
        </div>
      </div>
      <div
        className="splash-line"
        role="progressbar"
        aria-label="Loading"
        aria-valuenow={Math.round(progress * 100)}
        style={{ transform: `translate(-50%, -50%) scaleX(${0.06 + progress * 0.94})` }}
      />
    </div>
  );
}
