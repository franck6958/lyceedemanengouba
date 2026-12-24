"use client";

import { useSyncExternalStore } from "react";

/** The time at the school (UTC+1 all year round), as "YYYY-MM-DDTHH:MM". */
const readClock = () =>
  new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16);
const watchClock = (onChange: () => void) => {
  const timer = setInterval(onChange, 20_000);
  return () => clearInterval(timer);
};
/** Unknown while the server renders: the page may be shown much later. */
const noClock = () => "";

/** The time at the school, kept up to date; "" until the browser takes over. */
export const useSchoolClock = () =>
  useSyncExternalStore(watchClock, readClock, noClock);
