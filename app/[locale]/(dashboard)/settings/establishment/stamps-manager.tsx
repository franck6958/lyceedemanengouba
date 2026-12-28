"use client";

import { useTranslations } from "next-intl";
import { StampField } from "@/components/stamp-field";
import { PrincipalStamps, type PrincipalStampItem } from "./principal-stamps";
import { SealGrants, type SealPerson } from "./seal-grants";
import { saveStamp } from "./stamp-actions";

/** The principal's signature and the school's seal, put on the school's
 *  documents, and who may use the seal. */
export function StampsManager({
  images,
  others,
  people,
}: {
  /** Data addresses; null when not given yet. */
  images: Record<"signature" | "seal", string | null>;
  others: PrincipalStampItem[];
  people: SealPerson[];
}) {
  const t = useTranslations("settings.stamps");
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("text")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["signature", "seal"] as const).map((kind) => (
          <StampField
            key={kind}
            kind={kind}
            title={t(kind)}
            image={images[kind]}
            save={saveStamp}
          />
        ))}
      </div>
      <PrincipalStamps stamps={others} />
      <SealGrants people={people} hasSeal={images.seal !== null} />
    </div>
  );
}
