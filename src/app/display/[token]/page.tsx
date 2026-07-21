"use client";

import { useParams } from "next/navigation";

import { LocalDisplayStage } from "@/components/local/LocalDisplayStage";

export default function DisplayPage() {
  const params = useParams<{ token: string }>();
  return <LocalDisplayStage token={params.token} />;
}
