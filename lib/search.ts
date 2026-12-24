/** Below this length a search would match nearly everyone. */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 80;

export type SearchHit = {
  id: string;
  kind: "student" | "class" | "staff";
  href: string;
  title: string;
  detail: string;
};
