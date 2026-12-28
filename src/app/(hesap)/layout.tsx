import Link from "next/link";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-5 py-10">
      <Link href="/" className="font-semibold text-accent">Game Jam Yönetim Platformu</Link>
      <div className="panel">{children}</div>
    </main>
  );
}
