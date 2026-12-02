import { GameEditor } from "@/components/editor/GameEditor";

export const metadata = { title: "Edit game" };

export default async function EditPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <GameEditor code={decodeURIComponent(code)} />;
}
