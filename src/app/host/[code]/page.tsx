import { HostConsole } from "@/components/host/HostConsole";

export const metadata = { title: "Host console" };

export default async function HostPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <HostConsole code={decodeURIComponent(code)} />;
}
