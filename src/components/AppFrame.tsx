"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Full-screen audience routes render bare; everything else gets the app header. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/play/") || pathname.startsWith("/embed/")) {
    return <>{children}</>;
  }
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="border-b border-[color:var(--border)] bg-[color:var(--surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/" className="text-xl font-extrabold tracking-tight">
            Siena <span className="rounded bg-[color:var(--accent)] px-2 py-0.5">Feud</span>
          </Link>
          <Link href="/" className="btn btn-sm">Create or open a game</Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </>
  );
}
