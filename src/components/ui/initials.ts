/** "Rafi Ahmed" → "RA" (avatar circles). Plain function, usable on server and client. */
export function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}
