"use client";

import { useEffect, useState } from "react";

import { DisplayShell } from "@/components/display/DisplayShell";
import { readLocalDisplay, subscribeToLocalDisplay } from "@/lib/local/display-channel";
import type { DisplayPayload } from "@/types/display";

export function LocalDisplayStage({ token }: { token: string }) {
  const [payload, setPayload] = useState<DisplayPayload | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToLocalDisplay(token, setPayload);
    void readLocalDisplay(token).then(setPayload);
    return unsubscribe;
  }, [token]);

  if (!payload) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#101827] px-6 text-center text-white">
        <div><h1 className="text-4xl font-bold">Waiting for the operator</h1><p className="mt-3 text-slate-300">Open this display from the operator in the same browser profile.</p></div>
      </div>
    );
  }

  return <DisplayShell payload={payload} />;
}
