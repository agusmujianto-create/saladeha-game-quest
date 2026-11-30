/** Aset Science Forest (SVG). */

const INK = "#2b2b3a";
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

export function grassDryTile(): string {
  const tufts = [[14, 18], [44, 12], [30, 40], [52, 50], [10, 52]]
    .map(([x, y]) => `<path d="M${x} ${y} l2 -6 l2 6 M${x + 3} ${y} l3 -5" stroke="#b9a35a" stroke-width="2" stroke-linecap="round" fill="none"/>`)
    .join("");
  return svg(64, 64, `<rect width="64" height="64" fill="#cdbf7a"/>${tufts}<circle cx="36" cy="26" r="1.6" fill="#e0d498"/><circle cx="20" cy="46" r="1.6" fill="#b5a564"/>`);
}

export function forestTree(dry: boolean, variant: 0 | 1): string {
  const c1 = dry ? (variant ? "#c9a446" : "#d8b552") : variant ? "#2f8a4a" : "#3f9a52";
  const c2 = dry ? "#e6cd7c" : variant ? "#4caf5c" : "#5bbd67";
  return svg(
    100,
    150,
    `<ellipse cx="50" cy="144" rx="30" ry="6" fill="#000" opacity=".18"/>` +
      `<rect x="42" y="84" width="16" height="60" rx="5" fill="#8a5a33" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M50 6 L86 70 Q50 82 14 70 Z" fill="${c1}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M50 40 L92 104 Q50 118 8 104 Z" fill="${c1}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M50 14 L66 44" stroke="${c2}" stroke-width="5" stroke-linecap="round"/><path d="M50 50 L72 84" stroke="${c2}" stroke-width="5" stroke-linecap="round"/>` +
      (dry ? `<circle cx="30" cy="112" r="3" fill="#b5762e"/><circle cx="70" cy="122" r="3" fill="#b5762e"/>` : ""),
  );
}

export function researchHut(): string {
  return svg(
    200,
    170,
    `<ellipse cx="100" cy="164" rx="90" ry="7" fill="#000" opacity=".15"/>` +
      `<rect x="20" y="70" width="160" height="90" rx="6" fill="#c99a63" stroke="${INK}" stroke-width="3.5"/>` +
      [86, 104, 122, 140].map((y) => `<path d="M22 ${y} H178" stroke="#a87b48" stroke-width="2.5"/>`).join("") +
      `<path d="M6 78 L100 16 L194 78 Z" fill="#3f8fd9" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<rect x="84" y="108" width="32" height="52" rx="4" fill="#6b4a2b" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="32" y="92" width="36" height="28" rx="3" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/><circle cx="50" cy="106" r="6" fill="#7fc8ec" stroke="${INK}" stroke-width="2"/>` +
      `<rect x="132" y="92" width="36" height="28" rx="3" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M138 116 l6 -12 l6 12 Z M152 116 h10 v-8 h-10 Z" fill="#5aa36b" stroke="${INK}" stroke-width="1.5"/>` +
      `<rect x="70" y="56" width="60" height="18" rx="5" fill="#fff8e8" stroke="${INK}" stroke-width="2.5"/><path d="M80 65 h40" stroke="#3f8fd9" stroke-width="3"/>`,
  );
}

export function solarPanel(dirty: boolean): string {
  const cells = [0, 1, 2]
    .flatMap((r) => [0, 1, 2, 3].map((c) => `<rect x="${12 + c * 18}" y="${10 + r * 16}" width="16" height="14" fill="${dirty ? "#5b6a6e" : "#2f5fb3"}" stroke="#9fb8e6" stroke-width="1"/>`))
    .join("");
  const grime = dirty
    ? `<ellipse cx="30" cy="22" rx="12" ry="6" fill="#a99067" opacity=".8"/><ellipse cx="62" cy="40" rx="10" ry="5" fill="#a99067" opacity=".8"/><path d="M48 14 q6 -4 10 2 q-6 2 -10 -2 Z" fill="#c9a446" stroke="${INK}" stroke-width="1"/><path d="M20 44 q6 -4 10 2 q-6 2 -10 -2 Z" fill="#b5762e" stroke="${INK}" stroke-width="1"/>`
    : `<path d="M16 14 L30 14 L18 30 Z" fill="#ffffff" opacity=".45"/><path d="M52 12 L60 12 L50 26 Z" fill="#ffffff" opacity=".35"/>`;
  return svg(
    96,
    96,
    `<ellipse cx="48" cy="90" rx="32" ry="5" fill="#000" opacity=".18"/>` +
      `<rect x="44" y="56" width="8" height="34" fill="#8a96a3" stroke="${INK}" stroke-width="2.5"/>` +
      `<g transform="translate(4 6) skewX(-8)"><rect x="8" y="6" width="80" height="54" rx="4" fill="#d6dde4" stroke="${INK}" stroke-width="3"/>${cells}${grime}</g>`,
  );
}

export function pump(): string {
  return svg(
    72,
    88,
    `<ellipse cx="36" cy="82" rx="28" ry="5" fill="#000" opacity=".18"/>` +
      `<rect x="14" y="30" width="44" height="50" rx="8" fill="#e85d4a" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="36" cy="50" r="10" fill="#fff8e8" stroke="${INK}" stroke-width="2.5"/><path d="M36 50 L42 45" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<rect x="28" y="10" width="16" height="22" rx="4" fill="#8a96a3" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M44 16 H62 V30" stroke="#8a96a3" stroke-width="7" fill="none" stroke-linejoin="round"/>`,
  );
}

export function sapling(): string {
  return svg(
    40,
    48,
    `<ellipse cx="20" cy="44" rx="13" ry="3" fill="#000" opacity=".18"/>` +
      `<path d="M10 30 h20 l-3 14 h-14 Z" fill="#c0703f" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M20 30 V12" stroke="#3f9a52" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M20 18 q-12 -2 -12 -12 q10 0 12 12 Z" fill="#6dcb6f" stroke="${INK}" stroke-width="2"/>` +
      `<path d="M20 14 q12 -2 12 -12 q-10 0 -12 12 Z" fill="#4caf5c" stroke="${INK}" stroke-width="2"/>`,
  );
}

export function plot(planted: boolean): string {
  const items = planted
    ? [30, 70, 110]
        .flatMap((x) =>
          [40, 78].map(
            (y) => `<path d="M${x} ${y} V${y - 18}" stroke="#3f9a52" stroke-width="4" stroke-linecap="round"/><circle cx="${x}" cy="${y - 24}" r="11" fill="#4caf5c" stroke="${INK}" stroke-width="2.5"/><circle cx="${x - 3}" cy="${y - 27}" r="4" fill="#6dcb6f"/>`,
          ),
        )
        .join("")
    : [[28, 34], [80, 26], [112, 62], [46, 70]]
        .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="5" fill="#8a5a33" stroke="${INK}" stroke-width="2"/><ellipse cx="${x}" cy="${y - 1}" rx="7" ry="3" fill="#b07a4a"/>`)
        .join("");
  return svg(140, 96, `<path d="M8 50 Q6 10 50 8 Q110 4 132 34 Q140 80 92 90 Q30 96 8 50 Z" fill="#a98563" stroke="${INK}" stroke-width="3"/>${items}`);
}

export function mushroom(): string {
  return svg(32, 32, `<ellipse cx="16" cy="29" rx="10" ry="2.5" fill="#000" opacity=".15"/><rect x="12" y="16" width="8" height="13" rx="3" fill="#fff8e8" stroke="${INK}" stroke-width="2"/><path d="M3 18 Q4 4 16 4 Q28 4 29 18 Z" fill="#e85d4a" stroke="${INK}" stroke-width="2.5"/><circle cx="11" cy="11" r="2.2" fill="#fff"/><circle cx="20" cy="9" r="1.8" fill="#fff"/>`);
}

export function log(): string {
  return svg(80, 36, `<ellipse cx="40" cy="32" rx="34" ry="4" fill="#000" opacity=".15"/><rect x="8" y="8" width="64" height="22" rx="11" fill="#9a6a3f" stroke="${INK}" stroke-width="3"/><ellipse cx="66" cy="19" rx="7" ry="11" fill="#d9b07a" stroke="${INK}" stroke-width="2.5"/><circle cx="66" cy="19" r="3" fill="none" stroke="#9a6a3f" stroke-width="1.5"/><path d="M20 14 h30" stroke="#7a4f2a" stroke-width="2"/>`);
}

export function signpost(): string {
  return svg(64, 80, `<ellipse cx="32" cy="76" rx="18" ry="3.5" fill="#000" opacity=".15"/><rect x="28" y="20" width="8" height="56" rx="3" fill="#8a5a33" stroke="${INK}" stroke-width="2.5"/><path d="M6 14 H54 L62 24 L54 34 H6 Z" fill="#e7cf98" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M14 24 H48" stroke="#8a5a33" stroke-width="3" stroke-linecap="round"/>`);
}

/** Ikon bagian tumbuhan untuk soal bergambar. */
export function plantPart(part: "root" | "leaf" | "flower"): string {
  if (part === "root")
    return svg(
      64,
      64,
      `<rect x="4" y="22" width="56" height="38" rx="8" fill="#a98563"/><path d="M32 6 V26" stroke="#3f9a52" stroke-width="4"/><path d="M32 26 q-2 12 -14 22 M32 26 q2 14 12 26 M32 26 v28 M24 38 q-8 2 -12 8 M40 40 q8 0 12 6" stroke="#f3e3c3" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
    );
  if (part === "leaf")
    return svg(64, 64, `<path d="M10 54 Q8 14 54 8 Q58 50 10 54 Z" fill="#4caf5c" stroke="${INK}" stroke-width="3"/><path d="M12 52 L50 12 M24 40 l-4 -12 M34 30 l-2 -12" stroke="#2f8a4a" stroke-width="2.5" fill="none" stroke-linecap="round"/>`);
  return svg(
    64,
    64,
    `<path d="M32 40 V60" stroke="#3f9a52" stroke-width="4"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="32" cy="16" rx="8" ry="12" fill="#e5788f" stroke="${INK}" stroke-width="2.5" transform="rotate(${a} 32 28)"/>`).join("")}<circle cx="32" cy="28" r="7" fill="#f7c843" stroke="${INK}" stroke-width="2.5"/>`,
  );
}
