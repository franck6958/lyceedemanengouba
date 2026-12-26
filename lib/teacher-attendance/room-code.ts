import "server-only";
import { keyedHash, sameHash } from "@/lib/auth/keyed-hash";
import { SITE_URL } from "@/lib/school";

/** 84 bits, as on the school cards. */
const SIGNATURE = 14;

const sign = (roomId: string, version: number) =>
  keyedHash("room", roomId, String(version)).slice(0, SIGNATURE);

export const roomCode = (roomId: string, version: number) =>
  `${roomId}${sign(roomId, version)}`;

/** What the QR code on the wall opens. */
export const roomUrl = (roomId: string, version: number) =>
  `${SITE_URL}/s/${roomCode(roomId, version)}`;

export function readRoomCode(code: string) {
  if (!/^[\w-]{15,80}$/.test(code)) return null;
  const roomId = code.slice(0, -SIGNATURE);
  const signature = code.slice(-SIGNATURE);
  return {
    roomId,
    isFor: (version: number) => sameHash(signature, sign(roomId, version)),
  };
}
