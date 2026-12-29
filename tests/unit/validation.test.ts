import { expect, it, test } from "vitest";
import { contentDisposition } from "@/lib/content-disposition";
import { dateField, dateTimeField, moneyField, optionalId, optionalText, optionalUrl, requiredText, wholeNumber } from "@/lib/form-parts";
import { emailField, fullNameField, idField } from "@/lib/form-schemas";
import { jsonRows } from "@/lib/json-field";
import { z } from "zod";

const accepts = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

test.each([
  ["e-posta", emailField, ["ada@ogr.example.test"], ["ada", "ada@", "a b@example.test", `${"a".repeat(250)}@x.test`]],
  ["ad", fullNameField, ["Ada Işık"], ["A", "  ", "x".repeat(121)]],
  ["kimlik", idField, ["3d747c9b-6ecf-4327-9634-dc4e554ced71"], ["1", "../etc/passwd", "' or 1=1 --"]],
  ["isteğe bağlı kimlik", optionalId, [""], ["yok"]],
  ["adres", optionalUrl, ["", "https://example.test/oyun"], ["javascript:alert(1)", "data:text/html,x", "ftp://example.test", "example"]],
  ["tutar", moneyField, ["1250,50", "0", "1250.5"], ["-5", "1e9", "12,345", "bin lira", "1234567890"]],
  ["tam sayı", wholeNumber(1, 10), ["1", "10"], ["0", "11", "2.5", "iki"]],
  ["gün", dateField, ["2027-03-01"], ["01.03.2027", "2027-3-1"]],
  ["zaman", dateTimeField, ["2027-03-01T10:00"], ["2027-03-01", "dün"]],
  ["zorunlu metin", requiredText(1, 5), ["abc"], ["", "   ", "abcdef"]],
  ["isteğe bağlı metin", optionalText(3), ["", "abc"], ["abcd"]],
  ["satır listesi", jsonRows(z.object({ a: z.string() }), 2), ['[{"a":"x"}]'], ["{", '{"a":1}', '[{"a":1}]', '[{"a":"1"},{"a":"2"},{"a":"3"}]']],
])("%s alanı geçerli değeri alır, geçersizi reddeder (25.28)", (_name, schema, valid, invalid) => {
  for (const value of valid) expect(accepts(schema, value), JSON.stringify(value)).toBe(true);
  for (const value of invalid) expect(accepts(schema, value), JSON.stringify(value).slice(0, 60)).toBe(false);
});

test("tutar ve boş değer veritabanına yazılacak biçime çevrilir", () => {
  expect(moneyField.parse("1250,50")).toBe("1250.50");
  expect(optionalText(10).parse("  ")).toBeNull();
  expect(optionalUrl.parse("")).toBeNull();
});

it("indirme adı her tarayıcıda okunur, başlığa satır veya tırnak sokulamaz", () => {
  expect(contentDisposition("attachment", "transkript.pdf")).toBe("attachment; filename=\"transkript.pdf\"; filename*=UTF-8''transkript.pdf");
  expect(contentDisposition("attachment", "Işık Şükrü.pdf")).toBe("attachment; filename=\"Isik Sukru.pdf\"; filename*=UTF-8''I%C5%9F%C4%B1k%20%C5%9E%C3%BCkr%C3%BC.pdf");
  expect(contentDisposition("inline", 'a"; x="\r\nb.png')).toMatch(/^inline; filename="a_; x=___b\.png"; filename\*=UTF-8''[\w%.]+$/);
});
