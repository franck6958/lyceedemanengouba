"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Field, Panel, Select } from "@/components/lesson-book/ui";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useAttempt } from "@/components/use-attempt";
import type { SettingsValues } from "@/lib/validation/lesson-book";
import {
  inviteInspector,
  saveSequenceDates,
  saveSettings,
  setInspectorEnd,
  setLead,
} from "../manage-actions";

/** Runs an action and says how it went. */
function useSave() {
  const t = useTranslations("lessonBook");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();
  const save = (
    action: () => Promise<{ ok: true } | { error: string }>,
    then?: () => void
  ) =>
    startTransition(async () => {
      const result = await attempt(action());
      if (result === null) return;
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      toast.success(t("settings.saved"));
      then?.();
    });
  return [isPending, save] as const;
}

export function RulesPanel({ values }: { values: SettingsValues }) {
  const t = useTranslations("lessonBook");
  const [isPending, save] = useSave();
  return (
    <Panel title={t("settings.rules")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const period = String(data.get("periodMinutes"));
          save(() =>
            saveSettings({
              trackedFrom: String(data.get("trackedFrom")),
              signatureDelayHours: Number(data.get("signatureDelayHours")),
              lateLessonThreshold: Number(data.get("lateLessonThreshold")),
              periodMinutes: period ? Number(period) : null,
            })
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("settings.trackedFrom")}
            hint={t("settings.trackedFromHint")}
          >
            <Input
              name="trackedFrom"
              type="date"
              required
              defaultValue={values.trackedFrom}
            />
          </Field>
          <Field
            label={t("settings.signatureDelayHours")}
            hint={t("settings.signatureDelayHoursHint")}
          >
            <Input
              name="signatureDelayHours"
              type="number"
              min={0}
              max={720}
              required
              defaultValue={values.signatureDelayHours}
            />
          </Field>
          <Field
            label={t("settings.lateLessonThreshold")}
            hint={t("settings.lateLessonThresholdHint")}
          >
            <Input
              name="lateLessonThreshold"
              type="number"
              min={1}
              max={50}
              required
              defaultValue={values.lateLessonThreshold}
            />
          </Field>
          <Field
            label={t("settings.periodMinutes")}
            hint={t("settings.periodMinutesHint")}
          >
            <Input
              name="periodMinutes"
              type="number"
              min={30}
              max={120}
              defaultValue={values.periodMinutes ?? ""}
            />
          </Field>
        </div>
        <Button type="submit" disabled={isPending} className="sm:self-start">
          {t("settings.save")}
        </Button>
      </form>
    </Panel>
  );
}

type SequenceRow = {
  sequenceId: string;
  label: string;
  startsOn: string;
  endsOn: string;
};
export function SequencesPanel({ rows }: { rows: SequenceRow[] }) {
  const t = useTranslations("lessonBook");
  const [isPending, save] = useSave();
  const [values, setValues] = useState(rows);
  const change = (id: string, patch: Partial<SequenceRow>) =>
    setValues(
      values.map((r) => (r.sequenceId === id ? { ...r, ...patch } : r))
    );
  return (
    <Panel title={t("settings.sequences")}>
      <p className="mb-4">{t("settings.sequencesHint")}</p>
      <div className="flex flex-col gap-4">
        {values.map((r) => (
          <fieldset
            key={r.sequenceId}
            className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]"
          >
            <legend className="contents">
              <span className="self-center font-semibold">{r.label}</span>
            </legend>
            <Field label={t("settings.from")}>
              <Input
                type="date"
                value={r.startsOn}
                onChange={(e) =>
                  change(r.sequenceId, { startsOn: e.target.value })
                }
              />
            </Field>
            <Field label={t("settings.to")}>
              <Input
                type="date"
                value={r.endsOn}
                min={r.startsOn}
                onChange={(e) =>
                  change(r.sequenceId, { endsOn: e.target.value })
                }
              />
            </Field>
          </fieldset>
        ))}
        <Button
          disabled={isPending}
          className="sm:self-start"
          onClick={() =>
            save(() =>
              saveSequenceDates(
                values.map(({ sequenceId, startsOn, endsOn }) => ({
                  sequenceId,
                  startsOn,
                  endsOn,
                }))
              )
            )
          }
        >
          {t("settings.save")}
        </Button>
      </div>
    </Panel>
  );
}

type Choice = { id: string; name: string };
export function LeadsPanel({
  staff,
  subjects,
  leads,
}: {
  staff: Choice[];
  subjects: Choice[];
  leads: { staffId: string; subjectId: string; label: string }[];
}) {
  const t = useTranslations("lessonBook");
  const [isPending, save] = useSave();
  const [staffId, setStaffId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const list = (
    label: string,
    choices: Choice[],
    value: string,
    set: (v: string) => void
  ) => (
    <Field label={label}>
      <Select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{t("choose")}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
    </Field>
  );
  return (
    <Panel title={t("settings.leads")}>
      <p className="mb-4">{t("settings.leadsHint")}</p>
      {leads.length > 0 && (
        <ul className="mb-4 divide-y rounded-xl border">
          {leads.map((l) => (
            <li
              key={`${l.staffId}:${l.subjectId}`}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2"
            >
              <span className="font-semibold">{l.label}</span>
              <Button
                variant="ghost"
                disabled={isPending}
                onClick={() => save(() => setLead(l.staffId, l.subjectId, false))}
              >
                {t("settings.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
        {list(t("subject"), subjects, subjectId, setSubjectId)}
        {list(t("teacher"), staff, staffId, setStaffId)}
        <Button
          disabled={isPending || !staffId || !subjectId}
          onClick={() =>
            save(
              () => setLead(staffId, subjectId, true),
              () => {
                setStaffId("");
                setSubjectId("");
              }
            )
          }
        >
          {t("settings.add")}
        </Button>
      </div>
    </Panel>
  );
}

export function InspectorsPanel({
  today,
  inspectors,
}: {
  today: string;
  inspectors: {
    id: string;
    name: string;
    email: string;
    startsOn: string;
    /** Empty: no last day. */
    endsOn: string;
    /** False once the school has closed the access. */
    granted: boolean;
  }[];
}) {
  const t = useTranslations("lessonBook");
  const format = useFormatter();
  const confirm = useConfirm();
  const [isPending, save] = useSave();
  const day = (date: string) =>
    format.dateTime(new Date(date), { dateStyle: "medium", timeZone: "UTC" });
  return (
    <Panel title={t("settings.inspectors")}>
      <p className="mb-4">{t("settings.inspectorsHint")}</p>
      {inspectors.length > 0 && (
        <ul className="mb-5 divide-y rounded-xl border">
          {inspectors.map((i) => {
            const open = i.granted && (!i.endsOn || i.endsOn >= today);
            return (
              <li key={i.id} className="flex flex-wrap items-end gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-bold break-words">{i.name}</p>
                  <p className="text-sm break-words text-muted-foreground">
                    {i.email}
                  </p>
                  <p>
                    {open
                      ? i.endsOn
                        ? t("settings.access", {
                            from: day(i.startsOn),
                            to: day(i.endsOn),
                          })
                        : t("settings.accessOpen", { from: day(i.startsOn) })
                      : t("settings.closed")}
                  </p>
                </div>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const end = String(new FormData(e.currentTarget).get("end"));
                    save(() => setInspectorEnd(i.id, end));
                  }}
                >
                  <Field label={t("settings.lastDay")}>
                    <Input
                      key={i.endsOn}
                      name="end"
                      type="date"
                      min={today}
                      defaultValue={open ? i.endsOn : ""}
                    />
                  </Field>
                  <Button type="submit" variant="outline" disabled={isPending}>
                    {t(open ? "settings.extend" : "settings.reopen")}
                  </Button>
                </form>
                {open && (
                  <Button
                    variant="destructive"
                    disabled={isPending}
                    onClick={async () => {
                      const yes = await confirm({
                        title: t("settings.revokeTitle"),
                        description: t("settings.revokeText", { name: i.name }),
                        confirmLabel: t("settings.revoke"),
                        destructive: true,
                      });
                      if (yes) save(() => setInspectorEnd(i.id, null));
                    }}
                  >
                    {t("settings.revoke")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const text = (key: string) => String(data.get(key) ?? "");
          save(
            () =>
              inviteInspector({
                name: text("name"),
                email: text("email"),
                password: text("password"),
                startsOn: text("startsOn"),
                endsOn: text("endsOn"),
              }),
            () => form.reset()
          );
        }}
      >
        <h3 className="font-bold">{t("settings.newInspector")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("settings.name")}>
            <Input name="name" required minLength={2} maxLength={100} />
          </Field>
          <Field label={t("settings.email")}>
            <Input name="email" type="email" required autoComplete="off" />
          </Field>
          <Field
            label={t("settings.password")}
            hint={t("settings.passwordHint")}
          >
            <Input
              name="password"
              type="text"
              required
              minLength={8}
              autoComplete="off"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t("settings.from")}>
              <Input
                name="startsOn"
                type="date"
                required
                defaultValue={today}
              />
            </Field>
            <Field
              label={t("settings.lastDay")}
              hint={t("settings.lastDayHint")}
            >
              <Input name="endsOn" type="date" min={today} />
            </Field>
          </div>
        </div>
        <Button type="submit" disabled={isPending} className="sm:self-start">
          {t("settings.invite")}
        </Button>
      </form>
    </Panel>
  );
}
