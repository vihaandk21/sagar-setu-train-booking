import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { isoDate, localAvailability, TRAINS, type TimeKey } from "@/lib/train";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const train = url.searchParams.get("train") as TimeKey;
  const date = url.searchParams.get("date") ?? isoDate(1);
  if (!TRAINS.some((t) => t.id === train) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: "Unknown train or date" }, { status: 400 });
  }
  const availability = localAvailability(train, date);
  if (!db) return Response.json({ availability });
  try {
    const rows = await db
      .select({ coach: bookings.coach, berth: bookings.berth })
      .from(bookings)
      .where(and(eq(bookings.train, train), eq(bookings.date, date)));
    for (const r of rows) {
      const list = availability[r.coach];
      if (list && !list.includes(r.berth)) list.push(r.berth);
    }
  } catch (err) {
    console.error("availability", err);
    return Response.json({ error: "Could not read bookings" }, { status: 500 });
  }
  return Response.json({ availability });
}
