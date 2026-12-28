"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Mail, MailWarning, MessageCircle, Phone, X } from "lucide-react";
import { NOTIFICATIONS_READ_EVENT } from "@/components/notification-bell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttempt } from "@/components/use-attempt";
import type { PendingRequest } from "@/lib/account-requests";
import type { DecisionNotice } from "@/lib/auth/request-decision";
import { NEW_STAFF as NEW_RECORD } from "@/lib/validation/users";
import { acceptAccountRequest, refuseAccountRequest } from "./request-actions";

const ERROR_CODES = [
  "email_taken",
  "staff_linked",
  "guardian_linked",
  "forbidden",
  "request_gone",
  "no_child",
  "invalid",
] as const;

type Decision = DecisionNotice & {
  id: string;
  name: string;
  phone: string;
  accepted: boolean;
};

function RequestCard({
  request,
  isSuperAdmin,
  onDecided,
}: {
  request: PendingRequest;
  isSuperAdmin: boolean;
  onDecided: (decision: Decision) => void;
}) {
  const t = useTranslations("settings.users");
  const tRoles = useTranslations("roles");
  const tSignup = useTranslations("auth.signup");
  const format = useFormatter();
  const confirm = useConfirm();
  const [linkId, setLinkId] = useState(
    request.options.find((o) => o.suggested)?.id ?? NEW_RECORD
  );
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const linkedChildren =
    request.options.find((o) => o.id === linkId)?.children ?? [];
  const isParent = request.role === "parent";
  const forbidden = request.role === "direction" && !isSuperAdmin;
  const noChild = isParent && !request.children.some((c) => c.status === "verified");
  const name = `${request.lastName} ${request.firstName}`;

  const showError = (code: string) => {
    const known = ERROR_CODES.find((c) => c === code) ?? "unknown";
    toast.error(t(`errors.${known}`));
  };

  const decide = (accepted: boolean) =>
    startTransition(async () => {
      const result = accepted
        ? await attempt(acceptAccountRequest(request.id, linkId))
        : await attempt(refuseAccountRequest(request.id));
      if (result === null) return;
      if (!result.notice) return showError(result.error);
      onDecided({
        id: request.id,
        name,
        phone: request.phone,
        accepted,
        ...result.notice,
      });
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
      toast.success(t(accepted ? "requests.accepted" : "requests.refused", { name }));
    });

  const refuse = async () => {
    const confirmed = await confirm({
      title: t("requests.refuseTitle", { name }),
      description: t("requests.refuseText"),
      confirmLabel: t("requests.refuse"),
    });
    if (confirmed) decide(false);
  };

  return (
    <li className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold">{name}</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              <Mail aria-hidden className="size-3.5 shrink-0" />
              <span className="break-all">{request.email}</span>
            </span>
            <a href={`tel:${request.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 hover:text-brand-ink">
              <Phone aria-hidden className="size-3.5" />
              <bdi dir="ltr">{request.phone}</bdi>
            </a>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge>{tRoles(request.role)}</Badge>
          <span className="text-xs text-muted-foreground">
            {format.dateTime(new Date(request.sentAt), { dateStyle: "medium" })}
          </span>
        </div>
      </div>

      {request.subject && (
        <p className="text-sm">
          <span className="text-muted-foreground">{t("requests.subject")} </span>
          {request.subject}
        </p>
      )}

      {isParent && (
        <ul className="flex flex-col gap-2">
          {request.children.map((child, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant={child.status === "verified" ? "default" : "destructive"}>
                {t(`requests.child.${child.status}`)}
              </Badge>
              <span>
                {child.name
                  ? [child.name, child.className].filter(Boolean).join(" · ")
                  : child.matricule}
              </span>
              {request.relationship && child.status === "verified" && (
                <span className="text-muted-foreground">
                  ({tSignup(`relationships.${request.relationship as "mother"}`)})
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {forbidden || noChild ? (
        <p className="text-sm text-muted-foreground">
          {t(forbidden ? "requests.superAdminOnly" : "requests.noChild")}
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label>{t(isParent ? "linkedGuardian" : "linkedStaff")}</Label>
          <Select value={linkId} onValueChange={setLinkId}>
            <SelectTrigger className="w-full sm:max-w-md">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NEW_RECORD}>{t("newStaff")}</SelectItem>
              {[...request.options]
                .sort((a, b) => Number(b.suggested) - Number(a.suggested))
                .map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.suggested ? t("requests.suggested", { name: o.label }) : o.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {linkedChildren.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("requests.recordChildren", { names: linkedChildren.join(", ") })}
            </p>
          )}
        </div>
      )}

      {!forbidden && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => decide(true)} disabled={isPending || noChild}>
            <Check />
            {t("requests.accept")}
          </Button>
          <Button variant="outline" onClick={refuse} disabled={isPending}>
            <X />
            {t("requests.refuse")}
          </Button>
        </div>
      )}
    </li>
  );
}

/** What was just decided: was the person told, and WhatsApp to tell them too. */
function DecisionRow({ decision }: { decision: Decision }) {
  const t = useTranslations("settings.users.requests");
  const { name, accepted, emailed, phone, whatsapp } = decision;
  const MailIcon = emailed ? Mail : MailWarning;
  return (
    <li className="flex flex-col gap-3 rounded-2xl border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-semibold">
          {t(accepted ? "accepted" : "refused", { name })}
        </p>
        <p
          className={
            emailed
              ? "mt-1 flex items-start gap-1.5 text-sm text-muted-foreground"
              : "mt-1 flex items-start gap-1.5 text-sm text-destructive"
          }
        >
          <MailIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {emailed ? t("emailed") : t("notEmailed", { phone })}
        </p>
      </div>
      {whatsapp && (
        <Button asChild variant="outline" className="shrink-0">
          <a href={whatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle />
            {t("whatsapp")}
          </a>
        </Button>
      )}
    </li>
  );
}

export function AccountRequests({
  requests,
  isSuperAdmin,
}: {
  requests: PendingRequest[];
  isSuperAdmin: boolean;
}) {
  const t = useTranslations("settings.users.requests");
  // Handled requests leave the list at once; their answer stays until the page
  // is left.
  const [decisions, setDecisions] = useState<Decision[]>([]);
  if (requests.length === 0 && decisions.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title", { count: requests.length })}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {decisions.length > 0 && (
          <ul className="flex flex-col gap-3">
            {decisions.map((d) => (
              <DecisionRow key={d.id} decision={d} />
            ))}
          </ul>
        )}
        {requests.length > 0 && (
          <>
            <p className="text-sm text-muted-foreground">{t("hint")}</p>
            <ul className="grid items-start gap-4 xl:grid-cols-2">
              {requests.map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  isSuperAdmin={isSuperAdmin}
                  onDecided={(d) => setDecisions((all) => [d, ...all])}
                />
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
