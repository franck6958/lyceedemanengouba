import { NextResponse, type NextRequest } from "next/server";
import { sweepFiles } from "@/lib/briefcase/storage";
import { runFeeReminders } from "@/lib/fee-reminders";
import { eraseExpired } from "@/lib/trash";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called every morning by the host (see "crons" in vercel.json). */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 401 });
  }
  // The only daily call: it also empties the trash. A failure there must not
  // keep the reminders from leaving.
  await eraseExpired().catch(console.error);
  // After it: the files of the courses it has just erased.
  await sweepFiles().catch(console.error);

  // Nobody writes to parents at night, whoever calls this address.
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Africa/Douala",
    }).format(new Date())
  );
  if (hour < 8 || hour >= 19) return NextResponse.json({ ok: true });

  await runFeeReminders();
  return NextResponse.json({ ok: true });
}
