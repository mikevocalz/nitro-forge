// WordCraft attaches its keyboard handlers to the egui canvas.
// Focusing the iframe itself leaves the child document's body active.
export function focusWordCraftCanvas(frame: HTMLIFrameElement | null) {
  const surface = frame as {
    contentDocument?: { getElementById(id: string): { focus(): void } | null } | null;
  } | null;
  surface?.contentDocument?.getElementById('wordcraft_canvas')?.focus();
}
