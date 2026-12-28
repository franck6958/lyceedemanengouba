"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { StampField } from "@/components/stamp-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SIGNATURE_MAX_SIDE } from "@/lib/png";
import {
  MAX_PRINCIPAL_STAMPS,
  PRINCIPAL_STAMP_NAME_MAX,
} from "@/lib/principal-stamps";
import {
  removePrincipalStamp,
  savePrincipalStamp,
  setPrincipalStampUse,
} from "./stamp-actions";

export type PrincipalStampItem = {
  id: string;
  name: string;
  /** Data address. */
  image: string;
  onReportCards: boolean;
  onCertificates: boolean;
  onHonourRolls: boolean;
  onSchoolCards: boolean;
};

/** The principal's other stamps, and the place for the next one. */
export function PrincipalStamps({ stamps }: { stamps: PrincipalStampItem[] }) {
  const t = useTranslations("settings.stamps.others");
  return (
    <div className="flex flex-col gap-4 rounded-xl border p-4">
      <div>
        <h3 className="font-semibold">
          {t("title")} ({stamps.length}/{MAX_PRINCIPAL_STAMPS})
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{t("text")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stamps.map((stamp) => (
          <StampField
            key={stamp.id}
            kind="seal"
            title={stamp.name}
            image={stamp.image}
            maxSide={SIGNATURE_MAX_SIDE}
            save={(form) => {
              form.set("id", stamp.id);
              return savePrincipalStamp(form);
            }}
            remove={() => removePrincipalStamp(stamp.id)}
          >
            <StampUse stamp={stamp} />
          </StampField>
        ))}
        {stamps.length < MAX_PRINCIPAL_STAMPS && (
          // Empty again once the stamp is saved.
          <NewStamp key={stamps.length} />
        )}
      </div>
    </div>
  );
}

function StampUse({ stamp }: { stamp: PrincipalStampItem }) {
  const t = useTranslations("settings.stamps.others");
  const tSign = useTranslations("signatures");
  const [, startTransition] = useTransition();
  const [use, setUse] = useOptimistic({
    onReportCards: stamp.onReportCards,
    onCertificates: stamp.onCertificates,
    onHonourRolls: stamp.onHonourRolls,
    onSchoolCards: stamp.onSchoolCards,
  });
  return (
    <fieldset className="flex flex-col">
      <legend className="text-sm text-muted-foreground">{t("printedOn")}</legend>
      {(
        ["onReportCards", "onCertificates", "onHonourRolls", "onSchoolCards"] as const
      ).map((key) => (
        <label
          key={key}
          className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-medium"
        >
          <Checkbox
            checked={use[key]}
            onCheckedChange={(checked) =>
              startTransition(async () => {
                const next = { ...use, [key]: checked === true };
                setUse(next);
                try {
                  const result = await setPrincipalStampUse(stamp.id, next);
                  if ("error" in result) toast.error(tSign("error"));
                } catch {
                  toast.error(tSign("error"));
                }
              })
            }
          />
          {t(key)}
        </label>
      ))}
    </fieldset>
  );
}

function NewStamp() {
  const t = useTranslations("settings.stamps.others");
  const [name, setName] = useState("");
  return (
    <StampField
      kind="seal"
      title={t("add")}
      image={null}
      maxSide={SIGNATURE_MAX_SIDE}
      save={(form) => {
        form.set("name", name.trim() || t("defaultName"));
        return savePrincipalStamp(form);
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {t("name")}
        <Input
          value={name}
          maxLength={PRINCIPAL_STAMP_NAME_MAX}
          placeholder={t("defaultName")}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
    </StampField>
  );
}
