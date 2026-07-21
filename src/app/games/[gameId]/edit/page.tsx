"use client";

import { useParams } from "next/navigation";

import { LocalGameEditor } from "@/components/local/LocalGameEditor";

export default function EditGamePage() {
  const params = useParams<{ gameId: string }>();
  return <LocalGameEditor gameId={params.gameId} />;
}
