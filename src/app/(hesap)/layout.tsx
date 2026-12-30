import { cookies } from "next/headers";
import { LoginCabinet } from "@/components/login/login-cabinet";
import { SiteHeader } from "@/components/site-header";
import { readWalker, WALKER_COOKIE } from "@/components/street/walker";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  return (
    <>
      <SiteHeader />
      <LoginCabinet colorScheme={readColorScheme(jar.get(COLOR_SCHEME_COOKIE)?.value)} walker={readWalker(jar.get(WALKER_COOKIE)?.value, "")}>{children}</LoginCabinet>
    </>
  );
}
