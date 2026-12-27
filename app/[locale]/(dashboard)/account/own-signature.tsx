"use client";

import { useTranslations } from "next-intl";
import { StampField } from "@/components/stamp-field";
import { SIGNATURE_MAX_SIDE } from "@/lib/png";
import { removeOwnSignature, saveOwnSignature } from "./signature-actions";

/** The signature and the stamp of the person signed in. */
export function OwnSignature({
  images,
}: {
  images: Record<"signature" | "seal", string | null>;
}) {
  const t = useTranslations("signatures");
  return (
    <div className="flex flex-col gap-4">
      {(["signature", "seal"] as const).map((kind) => (
        <StampField
          key={kind}
          kind={kind}
          title={t(kind === "signature" ? "mySignature" : "myStamp")}
          image={images[kind]}
          maxSide={SIGNATURE_MAX_SIDE}
          save={saveOwnSignature}
          remove={removeOwnSignature}
        />
      ))}
    </div>
  );
}
