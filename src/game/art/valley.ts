/** Aset Lembah Hikmah (dunia level HOTS) + lebah & keranjang buah. */

const INK = "#2b2b3a";
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

export function stoneFloor(): string {
  return svg(
    64,
    64,
    `<rect width="64" height="64" fill="#d8c9a8"/>` +
      `<path d="M0 32 H64 M32 0 V32 M16 32 V64 M48 32 V64" stroke="#c4b38e" stroke-width="2"/>` +
      `<circle cx="10" cy="12" r="1.6" fill="#b9a67d"/><circle cx="50" cy="20" r="1.4" fill="#b9a67d"/><circle cx="38" cy="50" r="1.6" fill="#b9a67d"/>`,
  );
}

/** Dinding tebing dilihat dari atas: bagian atas terang, sisi depan gelap. */
export function cliff(): string {
  return svg(
    64,
    80,
    `<rect x="0" y="34" width="64" height="46" rx="6" fill="#7d5f45" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M8 50 l10 -6 M30 62 l12 -5 M48 46 l8 6" stroke="#6a4f39" stroke-width="3" stroke-linecap="round"/>` +
      `<rect x="0" y="4" width="64" height="40" rx="8" fill="#a98563" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M10 16 q8 -6 18 0 M36 26 q8 -5 16 0" stroke="#c9a77f" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  );
}

export function boulder(): string {
  return svg(
    64,
    64,
    `<ellipse cx="32" cy="56" rx="24" ry="6" fill="#000" opacity=".22"/>` +
      `<path d="M8 40 Q6 14 30 8 Q54 6 58 30 Q60 52 36 56 Q12 58 8 40 Z" fill="#9aa3ad" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M18 22 Q26 14 36 16" stroke="#d3d8de" stroke-width="4" fill="none" stroke-linecap="round"/>` +
      `<path d="M36 36 l8 6 M22 42 l6 -4" stroke="#7c858f" stroke-width="3" stroke-linecap="round"/>`,
  );
}

export function plate(pressed: boolean): string {
  const glow = pressed ? "#f7c843" : "#8fd0f2";
  return svg(
    64,
    64,
    `<rect x="6" y="6" width="52" height="52" rx="10" fill="#b5a27e" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="13" y="13" width="38" height="38" rx="8" fill="${glow}" stroke="${INK}" stroke-width="2.5" opacity="${pressed ? 1 : 0.85}"/>` +
      `<path d="M32 20 l10 12 -10 12 -10 -12 Z" fill="#ffffff" opacity=".8"/>`,
  );
}

export function gate(open: boolean): string {
  if (open)
    return svg(
      64,
      80,
      `<rect x="2" y="10" width="12" height="70" rx="4" fill="#7d5f45" stroke="${INK}" stroke-width="3"/>` +
        `<rect x="50" y="10" width="12" height="70" rx="4" fill="#7d5f45" stroke="${INK}" stroke-width="3"/>` +
        `<circle cx="8" cy="10" r="7" fill="#f7c843" stroke="${INK}" stroke-width="2.5"/><circle cx="56" cy="10" r="7" fill="#f7c843" stroke="${INK}" stroke-width="2.5"/>`,
    );
  const bars = [16, 26, 36, 46].map((x) => `<rect x="${x}" y="18" width="6" height="60" rx="3" fill="#5b6a6e" stroke="${INK}" stroke-width="2"/>`).join("");
  return svg(
    64,
    80,
    `<rect x="2" y="10" width="12" height="70" rx="4" fill="#7d5f45" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="50" y="10" width="12" height="70" rx="4" fill="#7d5f45" stroke="${INK}" stroke-width="3"/>` +
      bars +
      `<rect x="12" y="40" width="40" height="8" rx="3" fill="#5b6a6e" stroke="${INK}" stroke-width="2"/>` +
      `<circle cx="32" cy="44" r="7" fill="#c25a73" stroke="${INK}" stroke-width="2.5"/><rect x="30" y="42" width="4" height="6" fill="#fff"/>` +
      `<circle cx="8" cy="10" r="7" fill="#8fd0f2" stroke="${INK}" stroke-width="2.5"/><circle cx="56" cy="10" r="7" fill="#8fd0f2" stroke="${INK}" stroke-width="2.5"/>`,
  );
}

export function crystal(glow: boolean): string {
  const c = glow ? "#9fe6ff" : "#7e8fa8";
  return svg(
    64,
    96,
    `<ellipse cx="32" cy="90" rx="24" ry="5" fill="#000" opacity=".2"/>` +
      (glow ? `<circle cx="32" cy="48" r="30" fill="#bff0ff" opacity=".45"/>` : "") +
      `<path d="M32 6 L48 34 L40 88 H24 L16 34 Z" fill="${c}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M32 6 L32 88 M16 34 H48" stroke="#ffffff" stroke-width="2" opacity=".6"/>` +
      `<path d="M12 60 L20 46 L26 86 H14 Z" fill="${c}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M52 60 L44 46 L38 86 H50 Z" fill="${c}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
  );
}

export function bee(): string {
  return svg(
    28,
    24,
    `<ellipse cx="9" cy="7" rx="6" ry="5" fill="#ffffff" stroke="${INK}" stroke-width="1.5" opacity=".9"/>` +
      `<ellipse cx="17" cy="6" rx="6" ry="5" fill="#ffffff" stroke="${INK}" stroke-width="1.5" opacity=".9"/>` +
      `<ellipse cx="14" cy="15" rx="10" ry="7" fill="#f7c843" stroke="${INK}" stroke-width="2"/>` +
      `<path d="M10 9 v12 M16 9 v12" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="22" cy="13" r="1.6" fill="${INK}"/><path d="M3 15 l-3 1" stroke="${INK}" stroke-width="2"/>`,
  );
}

export function hive(): string {
  return svg(
    56,
    72,
    `<path d="M28 0 V10" stroke="#8a5a33" stroke-width="4"/>` +
      `<path d="M28 10 Q46 12 46 26 Q52 40 44 52 Q40 64 28 66 Q16 64 12 52 Q4 40 10 26 Q10 12 28 10 Z" fill="#e7b84a" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M12 26 H44 M8 40 H48 M12 52 H44" stroke="#b98b28" stroke-width="3"/>` +
      `<ellipse cx="28" cy="46" rx="6" ry="5" fill="#5b3a1c"/>`,
  );
}

export function fruitBasket(): string {
  return svg(
    48,
    44,
    `<ellipse cx="24" cy="40" rx="18" ry="3.5" fill="#000" opacity=".18"/>` +
      `<circle cx="16" cy="16" r="7" fill="#e85d4a" stroke="${INK}" stroke-width="2"/><circle cx="28" cy="13" r="7" fill="#f08a2c" stroke="${INK}" stroke-width="2"/><circle cx="34" cy="20" r="6" fill="#7fc04a" stroke="${INK}" stroke-width="2"/>` +
      `<path d="M6 20 H42 L37 40 H11 Z" fill="#c48a52" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M9 28 H39 M10 34 H38" stroke="#9a6a3f" stroke-width="2"/>`,
  );
}

export function heartIcon(): string {
  return svg(24, 24, `<path d="M12 21 C4 15 2 11 2 8 a5 5 0 0 1 10 -1 a5 5 0 0 1 10 1 c0 3 -2 7 -10 13 Z" fill="#e85d4a" stroke="${INK}" stroke-width="2"/>`);
}
