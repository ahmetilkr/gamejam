import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-4 px-6">
      <h1 className="text-3xl font-bold tracking-tight">Game Jam Yönetim Platformu</h1>
      <p>Hesabınla giriş yapıp etkinliklerini görebilirsin. Etkinlik ve başvuru sayfaları henüz yapılmadı.</p>
      <Link href="/giris" className="button button-primary">Giriş yap</Link>
    </main>
  );
}
