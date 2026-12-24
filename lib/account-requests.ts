import "server-only";
import type { AccountRequest, Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { childSchema, type ChildClaim } from "@/lib/validation/account-request";

type Db = Prisma.TransactionClient;

/** Last nine digits, so that +237 6… and 6… are the same number. */
const phoneKey = (phone: string | null) =>
  (phone ?? "").replace(/\D/g, "").slice(-9);
const nameKey = (...names: string[]) =>
  names
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .sort()
    .join(" ");

/** Does this record look like the person who sent the request? */
function isSamePerson(
  request: AccountRequest,
  record: {
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
  }
): boolean {
  const phone = phoneKey(request.phone);
  return (
    record.email?.toLowerCase() === request.email ||
    (phone.length === 9 && phoneKey(record.phone) === phone) ||
    nameKey(record.firstName, record.lastName) ===
      nameKey(request.firstName, request.lastName)
  );
}

export type ClaimedChild = ChildClaim & {
  /** Set only when both the matricule and the date of birth are right. */
  studentId: string | null;
  name: string | null;
  className: string | null;
  status: "verified" | "wrong_dob" | "unknown";
};

export type LinkOption = {
  id: string;
  label: string;
  children: string[];
  suggested: boolean;
};

export async function findClaimedChildren(
  request: AccountRequest,
  db: Db = prisma
): Promise<ClaimedChild[]> {
  const parsed = childSchema.array().safeParse(request.children);
  const claims = parsed.success ? parsed.data : [];
  return Promise.all(
    claims.map(async (claim): Promise<ClaimedChild> => {
      const student = await db.student.findFirst({
        where: {
          establishmentId: request.establishmentId,
          matricule: { equals: claim.matricule, mode: "insensitive" },
        },
        include: {
          enrollments: {
            orderBy: { enrolledAt: "desc" },
            take: 1,
            include: { class: { select: { name: true } } },
          },
        },
      });
      if (!student) {
        return { ...claim, studentId: null, name: null, className: null, status: "unknown" };
      }
      const verified = student.dob?.toISOString().slice(0, 10) === claim.dob;
      return {
        ...claim,
        studentId: verified ? student.id : null,
        name: `${student.lastName} ${student.firstName}`,
        className: student.enrollments[0]?.class.name ?? null,
        status: verified ? "verified" : "wrong_dob",
      };
    })
  );
}

/** Existing records without an account that the new account may be linked to:
 *  guardians of the verified children for a parent, staff for anyone else. */
export async function findLinkOptions(
  request: AccountRequest,
  children: ClaimedChild[],
  db: Db = prisma
): Promise<LinkOption[]> {
  const scope = { establishmentId: request.establishmentId, userLink: null };
  const orderBy = [{ lastName: "asc" as const }, { firstName: "asc" as const }];
  if (request.role !== "parent") {
    const staff = await db.staff.findMany({ where: scope, orderBy });
    return staff.map((s) => toOption(request, s));
  }
  const guardians = await db.guardian.findMany({
    where: {
      ...scope,
      students: {
        some: { studentId: { in: children.flatMap((c) => c.studentId ?? []) } },
      },
    },
    orderBy,
    include: {
      students: {
        include: { student: { select: { firstName: true, lastName: true } } },
      },
    },
  });
  // The account will see every child of the record, so name them all.
  return guardians.map((g) =>
    toOption(
      request,
      g,
      g.students.map(({ student }) => `${student.lastName} ${student.firstName}`)
    )
  );
}

function toOption(
  request: AccountRequest,
  record: Parameters<typeof isSamePerson>[1] & { id: string },
  children: string[] = []
): LinkOption {
  return {
    id: record.id,
    label: [`${record.lastName} ${record.firstName}`, record.phone]
      .filter(Boolean)
      .join(" · "),
    children,
    suggested: isSamePerson(request, record),
  };
}

export type PendingRequest = Pick<
  AccountRequest,
  "id" | "role" | "firstName" | "lastName" | "email" | "phone" | "subject" | "relationship"
> & { sentAt: string; children: ClaimedChild[]; options: LinkOption[] };

export async function getPendingRequests(
  establishmentId: string
): Promise<PendingRequest[]> {
  const requests = await prisma.accountRequest.findMany({
    where: { establishmentId },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  // Never hand the whole row to the page: it holds the password hash.
  return Promise.all(
    requests.map(async (r) => {
      const children = await findClaimedChildren(r);
      return {
        id: r.id,
        role: r.role,
        firstName: r.firstName,
        lastName: r.lastName,
        email: r.email,
        phone: r.phone,
        subject: r.subject,
        relationship: r.relationship,
        sentAt: r.createdAt.toISOString(),
        children,
        options: await findLinkOptions(r, children),
      };
    })
  );
}
