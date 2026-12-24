/** Lower case, without accents: for searching names as people type them. */
export function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
