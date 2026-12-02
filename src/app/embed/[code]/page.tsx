import { LiveDisplay } from "@/components/display/LiveDisplay";

export const metadata = { title: "Game screen" };

export default async function EmbedPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <LiveDisplay code={decodeURIComponent(code)} />;
}
