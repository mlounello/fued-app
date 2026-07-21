"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { addLocalGame } from "@/lib/local/database";

export default function NewGamePage() {
  const router = useRouter();

  useEffect(() => {
    void addLocalGame().then((game) => router.replace(`/games/${game.id}/edit`));
  }, [router]);

  return <div className="rounded-3xl border border-dashed border-[color:var(--border)] p-8">Creating a local game…</div>;
}
