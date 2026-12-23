import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole, ADMIN_ROLES } from "@/lib/auth/session";
import { ImportWizard } from "./import-wizard";

export default async function ImportPage() {
  await requireRole(...ADMIN_ROLES);
  const t = await getTranslations("import");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <Card>
        <CardContent className="pt-6">
          <ImportWizard />
        </CardContent>
      </Card>
    </div>
  );
}
