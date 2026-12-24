const CURRENT = [/^\/$/, /^\/musica\/[^/]+\/?$/, /^\/sinastria\/[^/]+\/?$/, /^\/ritual\/[^/]+\/?$/, /^\/privacidade\/?$/];
const FORMER_LEGAL = ["/privacy-policy", "/terms-and-conditions"];

export function redirectOf(pathname: string): string | null {
  if (CURRENT.some((route) => route.test(pathname))) return null;
  if (FORMER_LEGAL.includes(pathname.replace(/\/$/, ""))) return "/privacidade";
  const song = /^\/dna\/([1-9]\d{0,14})\/?$/.exec(pathname);
  return song ? `/musica/${song[1]}` : "/";
}
