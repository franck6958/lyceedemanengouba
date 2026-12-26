import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSessionProfile } from "@/lib/auth/session";
import { isJpeg } from "@/lib/jpeg";
import { deliver } from "@/lib/teacher-attendance/outbox";
import { FOLLOWERS } from "@/lib/teacher-attendance/rules";
import { announce, explain, type Proof } from "@/lib/teacher-attendance/service";
import {
  givenSchema,
  periodSchema,
  PROOF_MAX_BYTES,
} from "@/lib/validation/teacher-attendance";

const isPdf = (b: Uint8Array) =>
  b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

/** Known by what it contains, not by its name. */
async function readProof(form: FormData): Promise<Proof | null | "bad"> {
  const file = form.get("proof");
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > PROOF_MAX_BYTES) return "bad";
  const data = new Uint8Array(await file.arrayBuffer());
  if (isJpeg(data)) return { data, type: "image/jpeg" };
  return isPdf(data) ? { data, type: "application/pdf" } : "bad";
}

/**
 * A teacher explains lessons missed ("lessons"), or announces an absence
 * ("startsAt" and "endsAt"). A route rather than an action, which could not
 * take a scanned PDF.
 */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (![...FOLLOWERS, "enseignant"].includes(profile.role)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const form = await request.formData().catch(() => null);
  const given = givenSchema.safeParse({
    reason: form?.get("reason"),
    comment: form?.get("comment") ?? undefined,
  });
  if (!form || !given.success) return Response.json({ error: "invalid" });
  const proof = await readProof(form);
  if (proof === "bad") return Response.json({ error: "proof" });

  let result;
  if (form.has("startsAt")) {
    const period = periodSchema.safeParse({
      startsAt: form.get("startsAt"),
      endsAt: form.get("endsAt"),
    });
    if (!period.success) return Response.json({ error: "period" });
    // Typed at the school: UTC+1 all year round.
    const at = (local: string) => new Date(`${local.slice(0, 16)}:00+01:00`);
    result = await announce(
      profile,
      { startsAt: at(period.data.startsAt), endsAt: at(period.data.endsAt) },
      { ...given.data, proof }
    );
  } else {
    const ids = form.getAll("lessons").map(String);
    if (ids.length > 60) return Response.json({ error: "invalid" });
    result = await explain(profile, ids, { ...given.data, proof });
  }
  const { answer, messages } = result;
  after(() => deliver(messages));
  revalidatePath("/", "layout");
  return Response.json(answer);
}
