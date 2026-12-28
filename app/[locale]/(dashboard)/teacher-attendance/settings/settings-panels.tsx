"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, LocateFixed, Plus, Printer, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field, Panel, Select } from "@/components/lesson-book/ui";
import { SettingsHelp } from "@/components/teacher-attendance/settings-help";
import { useRun } from "@/components/teacher-attendance/use-run";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  settingsSchema,
  type SettingsValues,
} from "@/lib/validation/teacher-attendance";
import {
  addRooms,
  removeRoom,
  renewRoom,
  saveFollowed,
  savePlace,
  saveRules,
} from "../actions";

const DELAYS = [
  { key: "earlyMinutes", min: 0, max: 60 },
  { key: "lateMinutes", min: 0, max: 60 },
  { key: "alertMinutes", min: 1, max: 120 },
  { key: "autoConfirmMinutes", min: 1, max: 240 },
  { key: "reminderHours", min: 1, max: 240 },
  { key: "justifyHours", min: 2, max: 720 },
] as const;

export function RulesPanel({ values }: { values: SettingsValues }) {
  const t = useTranslations("teacherAttendance.settings");
  const [isPending, run] = useRun();
  return (
    <Panel title={t("rules")} action={<SettingsHelp topic="rules" />}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const next = {
            mode: String(data.get("mode")),
            ...Object.fromEntries(
              DELAYS.map(({ key }) => [key, Number(data.get(key))])
            ),
          } as SettingsValues;
          if (!settingsSchema.safeParse(next).success) {
            toast.error(t("invalid"));
            return;
          }
          run(() => saveRules(next), t("saved"));
        }}
      >
        <Field label={t("mode")} hint={t("modeHint")}>
          <Select key={values.mode} name="mode" defaultValue={values.mode}>
            {(["off", "trial", "live"] as const).map((m) => (
              <option key={m} value={m}>
                {t(`modes.${m}`)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          {DELAYS.map(({ key, min, max }) => (
            <Field key={key} label={t(key)}>
              <Input
                name={key}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                required
                defaultValue={values[key]}
              />
            </Field>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{t("hoursHint")}</p>
        <Button type="submit" disabled={isPending} className="sm:self-start">
          {t("save")}
        </Button>
      </form>
    </Panel>
  );
}

/** Everybody, or a few teachers to try it with. */
export function FollowedPanel({
  teachers,
  followed,
}: {
  teachers: { id: string; name: string }[];
  followed: string[];
}) {
  const t = useTranslations("teacherAttendance.settings");
  const [isPending, run] = useRun();
  const [some, setSome] = useState(followed.length > 0);
  const [chosen, setChosen] = useState(() => new Set(followed));
  const toggle = (id: string) =>
    setChosen((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <Panel title={t("followed")} action={<SettingsHelp topic="followed" />}>
      <p className="mb-4">{t("followedHint")}</p>
      <fieldset className="flex flex-col">
        <legend className="sr-only">{t("followed")}</legend>
        {[false, true].map((v) => (
          <label key={String(v)} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="followed"
              className="size-5 accent-[var(--primary)]"
              checked={some === v}
              onChange={() => setSome(v)}
            />
            {t(v ? "followedSome" : "followedAll")}
          </label>
        ))}
      </fieldset>
      {some && (
        <ul className="mt-2 max-h-80 overflow-y-auto rounded-lg border px-3 sm:columns-2">
          {teachers.map((s) => (
            <li key={s.id} className="break-inside-avoid">
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 accent-[var(--primary)]"
                  checked={chosen.has(s.id)}
                  onChange={() => toggle(s.id)}
                />
                {s.name}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          disabled={isPending || (some && chosen.size === 0)}
          onClick={() => run(() => saveFollowed(some ? [...chosen] : []), t("saved"))}
        >
          {t("save")}
        </Button>
        {some && (
          <span className="text-sm text-muted-foreground">
            {t("followedCount", { count: chosen.size })}
          </span>
        )}
      </div>
    </Panel>
  );
}

/** Beyond this, the point is not the school's any more. */
const VAGUE_METRES = 60;

export function PlacePanel({
  place,
  radius,
}: {
  place: { latitude: number; longitude: number } | null;
  radius: number;
}) {
  const t = useTranslations("teacherAttendance.settings");
  const [isPending, run] = useRun();
  const [locating, setLocating] = useState(false);
  const [metres, setMetres] = useState(String(radius));
  const save = (at: { latitude: number; longitude: number }) =>
    run(() => savePlace({ ...at, radius: Number(metres) }), t("saved"));

  const locate = () => {
    if (!navigator.geolocation) {
      toast.error(t("placeFailed"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (coords.accuracy > VAGUE_METRES) {
          toast.error(t("placeVague", { metres: Math.round(coords.accuracy) }));
          return;
        }
        save({ latitude: coords.latitude, longitude: coords.longitude });
      },
      () => {
        setLocating(false);
        toast.error(t("placeFailed"));
      },
      { enableHighAccuracy: true, timeout: 30_000, maximumAge: 0 }
    );
  };

  return (
    <Panel title={t("place")} action={<SettingsHelp topic="place" />}>
      <p className="mb-4">{t("placeHint")}</p>
      <p className="mb-4 font-semibold">
        {place
          ? t("placeSet", {
              latitude: place.latitude.toFixed(5),
              longitude: place.longitude.toFixed(5),
            })
          : t("placeNone")}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("radius")} className="w-44">
          <Input
            type="number"
            inputMode="numeric"
            min={50}
            max={2000}
            value={metres}
            onChange={(e) => setMetres(e.target.value)}
          />
        </Field>
        {place && Number(metres) !== radius && (
          <Button disabled={isPending} onClick={() => save(place)}>
            {t("save")}
          </Button>
        )}
        <Button
          variant={place ? "outline" : "default"}
          disabled={isPending || locating}
          onClick={locate}
        >
          {locating ? <LoaderCircle className="animate-spin" /> : <LocateFixed />}
          {t(locating ? "locating" : "useMine")}
        </Button>
        {place && (
          <Button
            variant="ghost"
            disabled={isPending}
            onClick={() => run(() => savePlace(null), t("saved"))}
          >
            {t("removePlace")}
          </Button>
        )}
      </div>
    </Panel>
  );
}

export function RoomsPanel({
  rooms,
  missing,
}: {
  rooms: { id: string; name: string }[];
  /** On the timetable, without a code yet. */
  missing: string[];
}) {
  const t = useTranslations("teacherAttendance.settings");
  const locale = useLocale();
  const confirm = useConfirm();
  const [isPending, run] = useRun();
  const print = (id?: string) =>
    `/${locale}/teacher-attendance/settings/codes${id ? `?room=${id}` : ""}`;
  return (
    <Panel
      title={t("rooms")}
      action={
        <div className="flex flex-wrap gap-3">
          <SettingsHelp topic="rooms" />
          {rooms.length > 0 && (
            <Button asChild variant="outline">
              <a href={print()} target="_blank" rel="noreferrer">
                <Printer />
                {t("printAll")}
              </a>
            </Button>
          )}
        </div>
      }
    >
      <p className="mb-4">{t("roomsHint")}</p>
      {missing.length > 0 && (
        <Button
          className="mb-4 h-auto whitespace-normal"
          disabled={isPending}
          onClick={() => run(() => addRooms(missing), t("saved"))}
        >
          <Plus />
          {t("importRooms", { count: missing.length })}
        </Button>
      )}
      {rooms.length === 0 ? (
        <p className="mb-4 text-muted-foreground">{t("noRooms")}</p>
      ) : (
        <ul className="mb-4 divide-y rounded-lg border">
          {rooms.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-2 px-4 py-1.5">
              <span className="min-w-0 flex-1 basis-32 font-semibold wrap-break-word">
                {r.name}
              </span>
              <span className="flex">
                <Button asChild variant="ghost" size="icon" className="size-11">
                  <a
                    href={print(r.id)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${t("print")} – ${r.name}`}
                    title={t("print")}
                  >
                    <Printer />
                  </a>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  disabled={isPending}
                  aria-label={`${t("renew")} – ${r.name}`}
                  title={t("renew")}
                  onClick={async () => {
                    const yes = await confirm({
                      title: t("renew"),
                      description: t("renewConfirm", { name: r.name }),
                      confirmLabel: t("renew"),
                      destructive: true,
                    });
                    if (yes) run(() => renewRoom(r.id), t("saved"));
                  }}
                >
                  <RefreshCw />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  disabled={isPending}
                  aria-label={`${t("remove")} – ${r.name}`}
                  title={t("remove")}
                  onClick={async () => {
                    const yes = await confirm({
                      title: t("remove"),
                      description: t("removeConfirm", { name: r.name }),
                      confirmLabel: t("remove"),
                      destructive: true,
                    });
                    if (yes) run(() => removeRoom(r.id), t("saved"));
                  }}
                >
                  <Trash2 />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const name = String(new FormData(form).get("name")).trim();
          if (name) run(() => addRooms([name]), t("saved"), () => form.reset());
        }}
      >
        <Field label={t("roomName")} className="flex-1 basis-48 sm:max-w-xs">
          <Input name="name" required maxLength={60} autoComplete="off" />
        </Field>
        <Button type="submit" variant="outline" disabled={isPending}>
          <Plus />
          {t("addRoom")}
        </Button>
      </form>
    </Panel>
  );
}
