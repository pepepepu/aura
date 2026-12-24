export function auraPath(ids: readonly string[]): string {
  return ids.length === 1 ? `/musica/${ids[0]}` : `/ritual/${ids.join("-")}`;
}

export function auraLink(ids: readonly string[], origin = window.location.origin): string {
  return `${origin}${auraPath(ids)}`;
}

function copyBySelection(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.setAttribute("aria-hidden", "true");
  Object.assign(field.style, { position: "fixed", top: "0", opacity: "0", fontSize: "16px" });
  const focused = document.activeElement as HTMLElement | null;
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    focused?.focus({ preventScroll: true });
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyBySelection(text);
  }
}
