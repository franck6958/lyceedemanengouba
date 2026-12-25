import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { CircleCheck, CircleX, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { readCardToken } from "@/lib/card-token";
import { prisma } from "@/lib/prisma";
import { SCHOOL } from "@/lib/school";
import { BLANK, type SchoolCard } from "@/lib/school-card";
import { getStudentCards } from "@/lib/school-cards";
import { TEST_PHOTO_DATA } from "@/lib/test-photos";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cardCheck");
  return {
    title: t("title"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

type Check =
  | { status: "valid"; card: SchoolCard; photo: string | null }
  | { status: "expired"; year: string }
  | { status: "left" | "unknown" };

/** Nothing is said about a student unless the code was signed by the school. */
async function checkCard(token: string): Promise<Check> {
  const code = readCardToken(token);
  if (!code) return { status: "unknown" };
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: code.studentId },
    select: {
      schoolYear: { select: { id: true, label: true, isCurrent: true } },
    },
  });
  const year = enrollments.find((e) => code.isFor(e.schoolYear.id))?.schoolYear;
  if (!year) return { status: "unknown" };
  if (!year.isCurrent) return { status: "expired", year: year.label };

  const [[card], photo] = await Promise.all([
    getStudentCards([code.studentId]),
    prisma.studentPhoto.findUnique({
      where: { studentId: code.studentId },
      select: { data: true },
    }),
  ]);
  // Transferred or withdrawn since the card was printed.
  if (!card) return { status: "left" };
  const image = photo
    ? Buffer.from(photo.data).toString("base64")
    : card.testPhoto && card.gender
      ? TEST_PHOTO_DATA[card.gender]
      : null;
  return {
    status: "valid",
    card,
    // In the page itself: the photo has no public address.
    photo: image && `data:image/jpeg;base64,${image}`,
  };
}

/** What anyone sees after scanning the QR code of a school card. */
export default async function CardCheckPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  // Never kept: a student may have left since the last scan.
  await connection();
  const { token } = await params;
  const [t, tStudents, check] = await Promise.all([
    getTranslations("cardCheck"),
    getTranslations("students"),
    checkCard(token),
  ]);
  const valid = check.status === "valid";
  const Icon = valid ? CircleCheck : CircleX;

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-4 py-6">
      <header className="flex items-center gap-3">
        <BrandMark className="h-12" />
        <div className="min-w-0">
          <p className="font-bold tracking-tight">{t("school")}</p>
          <p className="text-sm text-muted-foreground">{t("title")}</p>
        </div>
      </header>

      <section
        role="status"
        className={cn(
          "flex items-start gap-3 rounded-2xl p-5 text-white shadow-sm",
          valid ? "bg-[#0b7a5c]" : "bg-[#b91c1c]"
        )}
      >
        <Icon aria-hidden className="mt-0.5 size-7 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">
            {t(`${check.status}.title`)}
          </h1>
          <p className="mt-1 text-sm">
            {check.status === "expired"
              ? t("expired.text", { year: check.year })
              : check.status === "valid"
                ? t("valid.text", { year: check.card.year })
                : t(`${check.status}.text`)}
          </p>
        </div>
      </section>

      {check.status === "valid" && (
        <Identity
          card={check.card}
          photo={check.photo}
          labels={{
            testPhoto: t("testPhoto"),
            rows: [
              [tStudents("matricule"), check.card.matricule],
              [
                tStudents("gender"),
                check.card.gender && tStudents(`gender${check.card.gender}`),
              ],
              [tStudents("dob"), check.card.dob],
              [tStudents("pob"), check.card.pob],
              [tStudents("fatherName"), check.card.father],
              [tStudents("motherName"), check.card.mother],
              [tStudents("class"), check.card.className],
              ...(check.card.series
                ? [[t("series"), check.card.series] as const]
                : []),
            ],
          }}
        />
      )}

      <p className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        {valid ? t("compare") : t("ask", { phone: SCHOOL.phone })}
      </p>
    </main>
  );
}

function Identity({
  card,
  photo,
  labels,
}: {
  card: SchoolCard;
  photo: string | null;
  labels: {
    testPhoto: string;
    rows: (readonly [string, string | null])[];
  };
}) {
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex items-center gap-4 border-b bg-grad-soft p-5">
        {photo && (
          <div className="w-28 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt=""
              className="aspect-3/4 w-full rounded-xl border-2 border-card object-cover shadow-sm"
            />
            {card.testPhoto && (
              <p className="mt-1.5 text-center text-xs font-semibold text-warning">
                {labels.testPhoto}
              </p>
            )}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-xl font-extrabold tracking-tight wrap-break-word uppercase">
            {card.lastName}
          </p>
          <p className="text-lg font-semibold wrap-break-word">
            {card.firstName}
          </p>
        </div>
      </div>
      <dl className="divide-y px-5 text-sm">
        {labels.rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-semibold wrap-break-word">
              {value ?? BLANK}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
