// Typing dates as DD/MM/YYYY, for the staff import row editor.

const pad = (n: number) => String(n).padStart(2, "0");

/** "DD/MM/YYYY" when the parts are a real date, otherwise null. Buddhist years become Christian ones. */
function toDisplay(day: number, month: number, year: number): string | null {
  const y = year > 2400 ? year - 543 : year;
  if (y < 1900 || y > 2100) return null;
  const date = new Date(y, month - 1, day);
  if (date.getFullYear() !== y || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${pad(day)}/${pad(month)}/${y}`;
}

/** Read a complete typed date (D/M/YYYY or YYYY-M-D, any separator) as "DD/MM/YYYY"; null when incomplete or not a date. */
export function parseTypedDate(text: string): string | null {
  const value = text.trim();
  const dmy = value.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmy) return toDisplay(Number(dmy[1]), Number(dmy[2]), Number(dmy[3]));
  const ymd = value.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (ymd) return toDisplay(Number(ymd[3]), Number(ymd[2]), Number(ymd[1]));
  return null;
}

/** Add the slashes while digits are typed: "01042026" → "01/04/2026". Text typed with its own separators is left alone. */
export function maskTypedDate(text: string): string {
  if (!/^(\d+|\d{2}\/\d+|\d{2}\/\d{2}\/\d+)$/.test(text)) return text;
  const digits = text.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

/** "DD/MM/YYYY" → "YYYY-MM-DD" for a native date input; "" when not a date. */
export function typedDateToIso(text: string): string {
  const parsed = parseTypedDate(text);
  return parsed ? parsed.split("/").reverse().join("-") : "";
}

/** True for a value a date cell may hold: a real date, blank, "-" or "Never". */
export function isAcceptedDateText(text: string): boolean {
  const value = text.trim().toLowerCase();
  return ["", "-", "never", "never expire"].includes(value) || parseTypedDate(value) !== null;
}
