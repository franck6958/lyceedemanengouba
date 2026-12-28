"use client";

import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAttempt } from "@/components/use-attempt";
import {
  establishmentSchema,
  type EstablishmentValues,
} from "@/lib/validation/settings";
import { updateEstablishment } from "./actions";

export function EstablishmentForm({
  defaultValues,
}: {
  defaultValues: EstablishmentValues;
}) {
  const t = useTranslations("settings.establishment");
  const tCommon = useTranslations("common");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EstablishmentValues>({
    resolver: zodResolver(establishmentSchema),
    defaultValues,
  });

  const onSubmit = (values: EstablishmentValues) => {
    startTransition(async () => {
      const result = await attempt(updateEstablishment(values));
      if (result === null) return;
      if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
      }
    });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="grid gap-4 sm:grid-cols-2"
    >
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor="name">{t("name")}</Label>
        <Input id="name" {...register("name")} />
        {errors.name && (
          <p className="text-sm text-destructive">{tCommon("requiredField")}</p>
        )}
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor="address">{t("address")}</Label>
        <Input id="address" {...register("address")} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="phone">{t("phone")}</Label>
        <Input id="phone" type="tel" {...register("phone")} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" type="email" {...register("email")} />
      </div>
      <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2">
        {t("publicHint")}
      </p>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor="bulletinHeader">{t("bulletinHeader")}</Label>
        <Textarea
          id="bulletinHeader"
          rows={2}
          {...register("bulletinHeader")}
        />
        <p className="text-xs text-muted-foreground">{t("bulletinHint")}</p>
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor="bulletinFooter">{t("bulletinFooter")}</Label>
        <Textarea
          id="bulletinFooter"
          rows={2}
          {...register("bulletinFooter")}
        />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isPending}>
          {tCommon("save")}
        </Button>
      </div>
    </form>
  );
}
