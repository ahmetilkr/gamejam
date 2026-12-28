const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escape = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
/** RFC 5545: satır 75 baytı geçemez; uzun satır bir boşlukla sürdürülür. */
function fold(line: string) {
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    if (Buffer.byteLength(current + char) > (parts.length ? 74 : 75)) { parts.push(current); current = ""; }
    current += char;
  }
  return [...parts, current].join("\r\n ");
}

export function createCalendar(entries: { uid: string; title: string; startsAt: Date; endsAt: Date; location?: string | null }[]) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Game Jam Yonetim//TR", "CALSCALE:GREGORIAN"];
  for (const e of entries) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@gamejam`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(e.startsAt)}`, `DTEND:${stamp(e.endsAt)}`,
      `SUMMARY:${escape(e.title)}`, ...(e.location ? [`LOCATION:${escape(e.location)}`] : []), "END:VEVENT");
  }
  return `${[...lines, "END:VCALENDAR"].map(fold).join("\r\n")}\r\n`;
}
export const calendarResponse = (body: string) =>
  new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": "attachment; filename=\"takvim.ics\"" } });
