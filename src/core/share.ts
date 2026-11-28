/**
 * Toda a compatibilidade vive na URL, sem banco de dados:
 *   /compatibilidade?na=Ana&a=123.456.789          → convite da Ana
 *   /compatibilidade?na=Ana&a=...&nb=Bia&b=...     → resultado das duas
 */

export const SONGS_PER_PERSON = 5;
const MAX_NAME_LENGTH = 24;

export interface SharedPerson {
  name: string;
  ids: string[];
}

export interface CompatibilityParams {
  a: SharedPerson | null;
  b: SharedPerson | null;
}

export function sanitizeName(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
}

function parseIds(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(".")
    .filter((id) => /^\d{1,15}$/.test(id))
    .slice(0, SONGS_PER_PERSON);
}

function parsePerson(params: URLSearchParams, key: "a" | "b"): SharedPerson | null {
  const ids = parseIds(params.get(key));
  if (ids.length === 0) return null;
  return { name: sanitizeName(params.get(`n${key}`)) || (key === "a" ? "Alma A" : "Alma B"), ids };
}

export function parseCompatibilityParams(search: string | URLSearchParams): CompatibilityParams {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const a = parsePerson(params, "a");
  // Sem a primeira pessoa, a segunda não faz sentido.
  return { a, b: a ? parsePerson(params, "b") : null };
}

export function buildCompatibilityQuery(a: SharedPerson, b?: SharedPerson): string {
  const params = new URLSearchParams();
  params.set("na", sanitizeName(a.name));
  params.set("a", a.ids.join("."));
  if (b) {
    params.set("nb", sanitizeName(b.name));
    params.set("b", b.ids.join("."));
  }
  return params.toString();
}
