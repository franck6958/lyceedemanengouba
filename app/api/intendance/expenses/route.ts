import { revalidatePath } from "next/cache";
import { MAX_ATTACHMENT_BYTES } from "@/lib/attachments";
import { CASHIER_ROLES, getSessionProfile } from "@/lib/auth/session";
import { recordExpense } from "@/lib/finance/expenses";
import { checkProof } from "@/lib/finance/proof";
import { expenseRequestSchema } from "@/lib/validation/finance";

/** Room for the other fields of the form. */
const MAX_BODY = MAX_ATTACHMENT_BYTES + 100_000;

const refuse = (error: string, status: number) =>
  Response.json({ error }, { status });

/** An expense and its proof, together: a server action takes 1 MB at most. */
export async function POST(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) return refuse("signed_out", 401);
  if (!CASHIER_ROLES.includes(profile.role)) return refuse("forbidden", 403);
  if (Number(request.headers.get("content-length")) > MAX_BODY) {
    return refuse("file_size", 413);
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("proof");
  let values: unknown = null;
  try {
    values = JSON.parse(String(form?.get("expense")));
  } catch {}
  const parsed = expenseRequestSchema.safeParse(values);
  if (!parsed.success) return refuse("invalid", 400);
  if (!(file instanceof File)) return refuse("no_proof", 400);
  const checked = checkProof(file.name, new Uint8Array(await file.arrayBuffer()));
  if ("error" in checked) return refuse(checked.error, 415);

  const result = await recordExpense(profile, parsed.data, checked.proof);
  if ("error" in result) return Response.json(result, { status: 409 });
  revalidatePath("/", "layout");
  return Response.json(result);
}
