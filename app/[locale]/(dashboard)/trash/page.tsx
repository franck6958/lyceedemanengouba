import { getTranslations } from "next-intl/server";
import { ADMIN_ROLES, INTERNAL_ROLES, requireRole } from "@/lib/auth/session";
import { listTrash, TRASH_DAYS } from "@/lib/trash";
import { TrashList } from "./trash-list";

export default async function TrashPage() {
  const profile = await requireRole(...INTERNAL_ROLES);
  const [t, items] = await Promise.all([
    getTranslations("trash"),
    listTrash(profile),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-grad-soft p-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {t("subtitle", { days: TRASH_DAYS })}
        </p>
      </section>
      <TrashList items={items} canErase={ADMIN_ROLES.includes(profile.role)} />
    </div>
  );
}
