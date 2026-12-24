const CAMEROON = "237";

/** Link that opens a WhatsApp chat with the text ready to send, or null when
 *  the number can't be an international one. */
export function whatsappLink(phone: string, text: string): string | null {
  let digits = phone.replace(/\D/g, "").replace(/^00/, "");
  // Local numbers have nine digits and are typed without the country code.
  if (digits.length === 9) digits = CAMEROON + digits;
  if (digits.length < 10 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
