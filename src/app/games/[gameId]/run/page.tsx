"use client";

import { useParams } from "next/navigation";

import { LocalRunWorkspace } from "@/components/local/LocalRunWorkspace";

export default function RunGamePage() {
  const params = useParams<{ gameId: string }>();
  return <LocalRunWorkspace gameId={params.gameId} />;
}
