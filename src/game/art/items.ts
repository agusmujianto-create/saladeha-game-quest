/** Ikon benda untuk soal bergambar (64×64). */

const INK = "#2b2b3a";
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${body}</svg>`;

export function riceSack(): string {
  return svg(
    `<ellipse cx="32" cy="58" rx="22" ry="4" fill="#000" opacity=".15"/>` +
      `<path d="M14 22 Q12 54 18 56 H46 Q52 54 50 22 Z" fill="#f2e6c9" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M20 22 Q32 10 44 22" fill="#fbf6ea" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M22 16 Q32 20 42 16" stroke="#c9a456" stroke-width="3" fill="none" stroke-linecap="round"/>` +
      [[26, 14], [32, 12], [38, 14], [29, 10], [35, 10]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.2" ry="1.3" fill="#fff" stroke="${INK}" stroke-width="1"/>`).join("") +
      `<rect x="22" y="32" width="20" height="12" rx="3" fill="#2f9a6a"/><path d="M26 38 h12" stroke="#fff" stroke-width="2.5"/>`,
  );
}

export function ball(): string {
  return svg(
    `<ellipse cx="32" cy="58" rx="18" ry="4" fill="#000" opacity=".15"/>` +
      `<circle cx="32" cy="32" r="22" fill="#ffffff" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M32 22 l9 6 -3 11 h-12 l-3 -11 Z" fill="${INK}"/>` +
      `<path d="M32 10 V22 M41 28 L53 24 M38 39 L45 50 M26 39 L19 50 M23 28 L11 24" stroke="${INK}" stroke-width="2.5"/>`,
  );
}

export function shirt(): string {
  return svg(
    `<ellipse cx="32" cy="58" rx="20" ry="4" fill="#000" opacity=".15"/>` +
      `<path d="M22 8 L8 18 L14 30 L20 26 V54 H44 V26 L50 30 L56 18 L42 8 Q32 16 22 8 Z" fill="#4b7fc9" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M26 10 Q32 18 38 10" stroke="#ffffff" stroke-width="2.5" fill="none"/>`,
  );
}
