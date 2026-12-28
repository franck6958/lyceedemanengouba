"use client";

import { useEffect, useEffectEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  currentLesson,
  flushRolls,
  savePresence,
  useWaitingRolls,
} from "@/lib/briefcase/class-device";
import { flushPages, prepareBriefcase } from "@/lib/briefcase/device";
import { flush, useOnline, useWaiting } from "@/lib/lesson-book/device";
import {
  flushScans,
  type Sent,
  useWaitingScans,
} from "@/lib/teacher-attendance/device";

/** The device is made ready at most this often. */
const PREPARE_EVERY = 30 * 60_000;
const RETRY_MS = 20_000;
let lastPrepared = 0;

/**
 * Sends what the class mode kept: check-ins, roll calls, pages reached. Goes
 * with the teacher from page to page, as the scan and the roll call were left
 * waiting on a screen that is closed by now.
 */
export function ClassSync({
  user,
  prepare = true,
  book = false,
}: {
  user: string;
  /** Downloads the next lessons too. */
  prepare?: boolean;
  /** Sends the lesson book as well, where nothing else does. */
  book?: boolean;
}) {
  const t = useTranslations("classroom");
  const tCheck = useTranslations("teacherAttendance.checkIn");
  const locale = useLocale();
  const online = useOnline();
  const scans = useWaitingScans(user);
  const rolls = useWaitingRolls(user);
  const notes = useWaiting(user).filter((w) => w.state === "waiting").length;
  const waiting = scans + rolls + (book ? notes : 0) > 0;

  const told = useEffectEvent((answer: Sent) => {
    if ("lesson" in answer) {
      savePresence(user, answer.lesson, {
        status: answer.status,
        time: answer.time,
        lateMinutes: answer.lateMinutes,
        doubtful: answer.doubtful,
      });
      return;
    }
    const lesson = currentLesson(user);
    if (lesson) {
      savePresence(user, lesson, { status: "refused", reason: answer.status });
    }
    // The teacher believes to have checked in.
    toast.error(tCheck(`result.${answer.status}`), { duration: 15_000 });
  });
  const send = useEffectEvent(async () => {
    for (const answer of await flushScans(user)) told(answer);
    for (const state of await flushRolls(user)) {
      toast.error(
        t("rollRefused", {
          class: state.className,
          reason: t(`rollErrors.${state.roll?.error ?? "invalid"}`),
        }),
        { duration: 15_000 }
      );
    }
    await flushPages(user);
    if (book) await flush(user);
  });

  useEffect(() => {
    if (!online) return;
    void send();
    // "Online" only says there is a network, not that it goes anywhere.
    const timer = waiting ? setInterval(() => void send(), RETRY_MS) : undefined;
    return () => clearInterval(timer);
  }, [online, waiting, user]);

  useEffect(() => {
    if (!prepare || !online || Date.now() - lastPrepared < PREPARE_EVERY) return;
    lastPrepared = Date.now();
    // Once the page itself has what it needs.
    const timer = setTimeout(
      () =>
        prepareBriefcase(user, locale).catch(() => {
          lastPrepared = 0;
        }),
      3_000
    );
    return () => {
      clearTimeout(timer);
      lastPrepared = 0;
    };
  }, [prepare, online, user, locale]);

  return null;
}
