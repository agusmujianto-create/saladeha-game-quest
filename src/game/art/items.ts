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

export function book(): string {
  return svg(
    `<ellipse cx="32" cy="57" rx="22" ry="3.5" fill="#000" opacity=".15"/>` +
      `<path d="M32 16 Q20 9 7 12 V52 Q20 49 32 55 Q44 49 57 52 V12 Q44 9 32 16 Z" fill="#fff8e8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M32 16 V55" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M12 22 Q20 20 27 23 M12 30 Q20 28 27 31 M12 38 Q20 36 27 39 M37 23 Q44 20 52 22 M37 31 Q44 28 52 30 M37 39 Q44 36 52 38" stroke="#9aa3ad" stroke-width="2" fill="none" stroke-linecap="round"/>` +
      `<path d="M5 14 V54 Q19 51 32 57 Q45 51 59 54 V14" stroke="#2f9a6a" stroke-width="3" fill="none" stroke-linejoin="round"/>`,
  );
}

export function chair(): string {
  return svg(
    `<ellipse cx="32" cy="59" rx="20" ry="3" fill="#000" opacity=".15"/>` +
      `<rect x="16" y="6" width="32" height="26" rx="5" fill="#c48a52" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M22 12 H42 M22 19 H42" stroke="#9a6a3f" stroke-width="2.5"/>` +
      `<rect x="12" y="30" width="40" height="9" rx="3" fill="#d9a56b" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M16 39 V58 M48 39 V58 M22 39 V54 M42 39 V54" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
  );
}

export function windowPane(): string {
  return svg(
    `<rect x="8" y="6" width="48" height="50" rx="4" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M32 6 V56 M8 31 H56" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M14 14 L22 12 L14 24 Z M38 14 L46 12 L38 24 Z" fill="#fff" opacity=".7"/>` +
      `<rect x="4" y="54" width="56" height="6" rx="2" fill="#c48a52" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M8 6 Q2 30 8 54" stroke="#e5788f" stroke-width="5" fill="none"/><path d="M56 6 Q62 30 56 54" stroke="#e5788f" stroke-width="5" fill="none"/>`,
  );
}

export function board(): string {
  return svg(
    `<rect x="4" y="8" width="56" height="38" rx="3" fill="#2f6b4f" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="2" y="6" width="60" height="42" rx="4" fill="none" stroke="#9a6a3f" stroke-width="3"/>` +
      `<path d="M12 20 H34 M12 28 H44 M12 36 H28" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>` +
      `<path d="M18 48 L12 60 M46 48 L52 60" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
      `<rect x="40" y="42" width="10" height="4" rx="1" fill="#fff8e8" stroke="${INK}" stroke-width="1.5"/>`,
  );
}
