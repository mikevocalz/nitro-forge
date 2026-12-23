// The checkerboard belongs to the workspace. It must never be painted onto
// the document canvas, sampled as artwork or written to a project or export.
export const appearanceKey = 'nitro-prism.transparency.v1';
export const standardGrid = { enabled: true, size: 8, light: '#ffffff', dark: '#cecece' };
export type TransparencyGrid = typeof standardGrid;
export const sizes = [['4', 'Small · 4 px'], ['8', 'Medium · 8 px'], ['16', 'Large · 16 px']] as const;

export function readGrid(): TransparencyGrid {
  try {
    const { enabled, size, light, dark } = JSON.parse(localStorage.getItem(appearanceKey) || '{}');
    const valid = (color: unknown) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
    if (typeof enabled === 'boolean' && sizes.some(([n]) => size === Number(n)) && valid(light) && valid(dark))
      return { enabled, size, light, dark };
  } catch {
    // Storage may be unavailable or contain a corrupt preference.
  }
  return standardGrid;
}

export function gridBackground({ enabled, size, light, dark }: TransparencyGrid) {
  if (!enabled) return 'transparent';
  if (dark === light) return light;
  const period = 2 * size + 'px';
  return `repeating-conic-gradient(${dark} 0 25%, ${light} 0 50%) 0 0 / ${period} ${period}`;
}
