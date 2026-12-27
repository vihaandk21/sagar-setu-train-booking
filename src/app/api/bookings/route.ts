import { randomInt } from "node:crypto";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { baseTaken, COACHES, fareFor, isoDate, layoutFor, TRAINS, type TimeKey } from "@/lib/train";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("The form did not arrive. Please try once more.");

  const train = String(body.train) as TimeKey;
  const date = String(body.date);
  const coach = COACHES.find((c) => c.id === body.coach);
  const berth = Number(body.berth);
  const name = String(body.name ?? "").trim();
  const age = Number(body.age);
  const gender = String(body.gender ?? "");
  const mobile = String(body.mobile ?? "");

  if (!TRAINS.some((t) => t.id === train) || !coach) return bad("Please choose a train and coach again.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < isoDate(0) || date > isoDate(60))
    return bad("Please choose a date within the next 60 days.");
  if (!layoutFor(coach.cls).some((b) => b.no === berth)) return bad("Please choose a berth again.");
  if (name.length < 2 || name.length > 40) return bad("Please tell us the passenger's name.");
  if (!Number.isInteger(age) || age < 5 || age > 110) return bad("Age should be between 5 and 110.");
  if (!["Female", "Male", "Other"].includes(gender)) return bad("Please pick a gender.");
  if (!/^[6-9]\d{9}$/.test(mobile)) return bad("The mobile number should have ten digits.");
  if (baseTaken(train, date, coach).includes(berth)) return bad("That berth is already taken.", 409);

  const record = {
    pnr: String(randomInt(2_000_000_000, 9_999_999_999)),
    train,
    date,
    coach: coach.id,
    berth,
    name,
    age,
    gender,
    fare: fareFor(coach.cls).total,
  };
  if (!db) return Response.json({ booking: record, demo: true });
  try {
    const inserted = await db
      .insert(bookings)
      .values({ ...record, mobileTail: mobile.slice(-4) })
      .onConflictDoNothing()
      .returning({ id: bookings.id });
    if (!inserted.length) return bad("Someone just took that berth. Please pick another.", 409);
  } catch (err) {
    console.error("booking", err);
    return bad("We could not save the booking just now. Please try again.", 500);
  }
  return Response.json({ booking: record });
}
