/** Passages listed on the screen of the gate. */
export const RECENT = 8;

export type GateStudent = {
  id: string;
  name: string;
  matricule: string;
  className: string;
  photoUrl: string | null;
};

export type GatePassage = {
  student: GateStudent;
  /** "07:12", at the school. */
  time: string;
  /** After the first lesson of the class that day. */
  late: boolean;
};

/** What the gate is told about a card, or a registration number. */
export type GateAnswer =
  | ({ status: "arrived" | "already"; total: number } & GatePassage)
  /** A number was typed: the person at the gate confirms who it is. */
  | { status: "check"; student: GateStudent }
  | { status: "expired" | "left" | "unknown" };

/** The signed part of what the QR code of a card holds; null for any other. */
export function cardTokenIn(text: string): string | null {
  return text.trim().match(/\/c\/([\w-]{15,80})$/)?.[1] ?? null;
}
