import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Field } from "@/components/form";
import { PublicHeader } from "@/components/public-header";
import { readParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Belge doğrula" };

export default async function VerifyPage({ searchParams }: PageProps<"/belge">) {
  const number = readParams(await searchParams).text("no").trim();
  if (number) redirect(`/belge/${encodeURIComponent(number)}`);
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-xl px-5 py-14">
        <h1 className="mb-6 text-4xl font-bold tracking-tight">Belge doğrula</h1>
        <form className="grid gap-5"><Field label="Belge numarası" name="no" required placeholder="GJ2027-ABCD2345" autoComplete="off" hint="Belgenin sol altında yazar. QR kodunu okutursan bu sayfa kendiliğinden açılır." /><button className="button button-primary">Doğrula</button></form>
      </main>
    </>
  );
}
