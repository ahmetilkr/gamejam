"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 px-6 py-10">
      <h1 className="text-3xl font-bold">Bir şeyler ters gitti</h1>
      <p role="alert">Sayfa yüklenemedi. Tekrar dene, sürerse organizatöre haber ver.</p>
      <button type="button" className="button button-primary" onClick={reset}>Tekrar dene</button>
    </main>
  );
}
