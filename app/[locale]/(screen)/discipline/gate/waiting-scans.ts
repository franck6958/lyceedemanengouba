/** Cards scanned without network, kept on this device until they are sent. */
export type WaitingScan = { token: string; at: string };

const KEY = "gate:waiting";
const listeners = new Set<() => void>();
/** For browsers that refuse storage, such as some private windows. */
let memory = "[]";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function waitingScans(): WaitingScan[] {
  try {
    const list: unknown = JSON.parse(read());
    return Array.isArray(list) ? (list as WaitingScan[]) : [];
  } catch {
    return [];
  }
}

function write(scans: WaitingScan[]) {
  memory = JSON.stringify(scans);
  try {
    localStorage.setItem(KEY, memory);
  } catch {}
  for (const listener of listeners) listener();
}

/** The first time is the one that counts. */
export function keepScan(scan: WaitingScan) {
  const scans = waitingScans();
  if (!scans.some((s) => s.token === scan.token)) write([...scans, scan]);
}

export function forgetScan({ token, at }: WaitingScan) {
  write(waitingScans().filter((s) => s.token !== token || s.at !== at));
}

export function subscribeToScans(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
