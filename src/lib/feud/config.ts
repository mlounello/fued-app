export const SCHEMA = "app_siena_feud";
export const ASSET_BUCKET = "app-siena-feud-assets";
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Vercel request bodies cap at ~4.5 MB
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const POLL_MS_CONNECTED = 15_000;
export const POLL_MS_FALLBACK = 3_000;

export function supabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
  return url.replace(/\/$/, "");
}

export function assetUrl(path: string): string {
  return `${supabaseUrl()}/storage/v1/object/public/${ASSET_BUCKET}/${path}`;
}
