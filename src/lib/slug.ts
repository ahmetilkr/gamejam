const TURKISH: Record<string, string> = { ı: "i", ş: "s", ç: "c", ğ: "g", ö: "o", ü: "u" };

/** "Bahar Jam 2027 Şöleni" -> "bahar-jam-2027-soleni" */
export const slugify = (text: string) =>
  [...text.toLowerCase()].map((c) => TURKISH[c] ?? c).join("")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
