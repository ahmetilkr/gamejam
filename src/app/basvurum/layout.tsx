import { PublicHeader } from "@/components/public-header";

export default function ApplicationLayout({ children }: { children: React.ReactNode }) {
  return <><PublicHeader /><main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10">{children}</main></>;
}
