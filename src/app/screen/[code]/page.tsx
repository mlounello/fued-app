import { LiveDisplay } from "@/components/display/LiveDisplay";

export const metadata = { title: "Game screen" };

export default async function ScreenPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ mute?: string }>;
}) {
  const { code } = await params;
  const { mute } = await searchParams;
  return <LiveDisplay code={decodeURIComponent(code)} muted={mute === "1"} />;
}
