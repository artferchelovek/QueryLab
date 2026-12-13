// Material Color Utilities · Tonal Spot · seed #007E72 · standard contrast.
export const materialTheme = {
  "primary": "#006a60",
  "onPrimary": "#ffffff",
  "primaryContainer": "#9ef2e4",
  "onPrimaryContainer": "#005048",
  "secondaryContainer": "#cce8e2",
  "onSecondaryContainer": "#334b47",
  "tertiary": "#456179",
  "tertiaryContainer": "#cce5ff",
  "onTertiaryContainer": "#2d4961",
  "error": "#ba1a1a",
  "errorContainer": "#ffdad6",
  "onErrorContainer": "#93000a",
  "surface": "#f4fbf8",
  "surfaceContainerLowest": "#ffffff",
  "surfaceContainerLow": "#eff5f2",
  "surfaceContainer": "#e9efed",
  "surfaceContainerHigh": "#e3eae7",
  "surfaceContainerHighest": "#dde4e1",
  "onSurface": "#161d1c",
  "onSurfaceVariant": "#3f4947",
  "outline": "#6f7977",
  "outlineVariant": "#bec9c6",
  "shadow": "#000000",
  "scrim": "#000000"
};

export function applyMaterialTheme() {
  const root = document.documentElement;
  for (const [role, color] of Object.entries(materialTheme)) {
    const property = role.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
    root.style.setProperty('--md-' + property, color);
  }
}
