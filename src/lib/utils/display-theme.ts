import { contrastRatio, MIN_READABLE } from "@/lib/feud/contrast";

function normalizeHexColor(value: string | null | undefined, fallback: string) {
  const normalized = value?.trim();

  if (!normalized) {
    return fallback;
  }

  if (/^#?[0-9a-fA-F]{6}$/.test(normalized) || /^#?[0-9a-fA-F]{3}$/.test(normalized)) {
    return normalized.startsWith("#") ? normalized : `#${normalized}`;
  }

  return normalized;
}

export function resolveDisplayTheme(input: {
  brandPrimaryColor: string | null | undefined;
  brandSecondaryColor: string | null | undefined;
  brandAccentColor: string | null | undefined;
  brandBackgroundColor: string | null | undefined;
}) {
  const primary = normalizeHexColor(input.brandPrimaryColor, "#006b54");
  const accent = normalizeHexColor(input.brandAccentColor, "#FFFFFF");
  return {
    primary,
    secondary: normalizeHexColor(input.brandSecondaryColor, "#FCC917"),
    accent,
    background: normalizeHexColor(input.brandBackgroundColor, "#111827"),
    tileText: readableTextOn(primary, accent),
  };
}

/** Text on the colored tiles: the chosen text color if readable, else whichever of dark/white reads best. */
export function readableTextOn(background: string, preferred: string): string {
  const ratio = contrastRatio(background, preferred);
  if (ratio === null || ratio >= MIN_READABLE) return preferred;
  const dark = contrastRatio(background, "#111827") ?? 0;
  const light = contrastRatio(background, "#FFFFFF") ?? 0;
  return dark >= light ? "#111827" : "#FFFFFF";
}
