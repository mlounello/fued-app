import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { ASSET_BUCKET, MAX_IMAGE_BYTES, SCHEMA } from "@/lib/feud/config";
import { sniffImage } from "@/lib/feud/image-sniff";

export const runtime = "nodejs";

const KINDS = ["logo", "pregame", "postgame"] as const;
type Kind = (typeof KINDS)[number];

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Upload (multipart: editCode, kind, file) or remove (editCode, kind, remove=1) a game image.
 * The edit code is verified by the database before the service key is used.
 */
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return fail("Image uploads are not configured.", 500);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Invalid upload.", 400);
  }
  const editCode = String(form.get("editCode") ?? "");
  const kind = String(form.get("kind") ?? "") as Kind;
  const remove = form.get("remove") === "1";
  const file = form.get("file");
  if (!KINDS.includes(kind)) return fail("Unknown image type.", 400);

  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  const pub = createClient(url, anon, opts).schema(SCHEMA);
  const admin = createClient(url, service, opts);

  // 1. Prove the caller holds the edit code.
  const check = await pub.rpc("get_game_for_edit", { p_edit_code: editCode });
  if (check.error || !check.data) return fail("That edit code isn’t valid.", 403);
  const gameId = (check.data as { game: { id: string } }).game.id;

  let newPath: string | null = null;
  if (!remove) {
    if (!(file instanceof File) || file.size === 0) return fail("Choose an image file.", 400);
    if (file.size > MAX_IMAGE_BYTES) return fail("That image is too large (4 MB maximum).", 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniffed = sniffImage(bytes);
    if (!sniffed) return fail("Use a PNG, JPEG, WebP, or GIF image.", 415);
    newPath = `games/${gameId}/${kind}-${Date.now()}.${sniffed.ext}`;
    const up = await admin.storage.from(ASSET_BUCKET).upload(newPath, bytes, {
      contentType: sniffed.type,
      upsert: false,
    });
    if (up.error) return fail("Could not store the image. Please try again.", 502);
  }

  // 2. Record it (the database re-checks the code and that the path belongs to this game).
  const set = await pub.rpc("set_asset", { p_edit_code: editCode, p_kind: kind, p_path: newPath });
  if (set.error) {
    if (newPath) await admin.storage.from(ASSET_BUCKET).remove([newPath]);
    return fail("Could not save the image. Please try again.", 502);
  }

  // 3. Clean up the replaced file.
  const previous = (set.data as { previous_path: string | null } | null)?.previous_path;
  if (previous) await admin.storage.from(ASSET_BUCKET).remove([previous]);

  return NextResponse.json({ path: newPath });
}
