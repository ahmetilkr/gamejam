import type { Metadata } from "next";
import { PublicHeader } from "@/components/public-header";

export const metadata: Metadata = { title: "Aydınlatma metni" };

export default function PrivacyPage() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-6 px-5 py-10">
        <h1 className="text-4xl font-bold tracking-tight">Aydınlatma metni</h1>
        <p>Bu metin, oyun geliştirme kampı ve game jam başvurusunda alınan kişisel verilerin nasıl kullanıldığını anlatır.</p>
        <section><h2 className="mb-2 text-xl font-bold">Hangi veriler alınır</h2><p>Ad soyad, öğrenci numarası, telefon, e-posta, fakülte, bölüm, sınıf, not ortalaması, transkript ve formda kendi yazdığın bilgiler.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Neden alınır</h2><p>Öğrenciliğini doğrulamak, başvurunu değerlendirmek, seninle iletişim kurmak ve katılımını yönetmek için.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Kim görür</h2><p>Yalnızca bu etkinliğin organizatörleri ve sistem yöneticisi. Transkriptin her açılışı kaydedilir. GitHub adresi yazarsan, organizatör herkese açık profil bilgini GitHub&apos;dan isteyebilir.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Ne kadar saklanır</h2><p>Transkriptler ve iletişim bilgileri, etkinlik arşivlendikten sonra etkinliğin saklama süresi (genelde 24 ay) dolunca silinir. Önceki yıllardaki başvurunun tanınabilmesi için öğrenci numarası ve sonuç saklanır.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Hakların</h2><p>Verilerine erişmek, düzeltmek veya silinmesini istemek için etkinlik sayfasındaki iletişim adresine yaz.</p></section>
      </main>
    </>
  );
}
