/** Aset lingkungan cartoon 2D (SVG). Satu fungsi = satu kunci tekstur. */

const INK = "#2b2b3a";
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

export function grassTile(variant: 0 | 1): string {
  const tufts = [
    [14, 18], [44, 12], [30, 40], [52, 50], [10, 52],
  ]
    .map(([x, y]) => `<path d="M${x} ${y} l2 -6 l2 6 M${x + 3} ${y} l3 -5" stroke="#5fa94f" stroke-width="2" stroke-linecap="round" fill="none"/>`)
    .join("");
  const flowers =
    variant === 1
      ? `<circle cx="22" cy="26" r="3" fill="#fff6c2"/><circle cx="22" cy="26" r="1.3" fill="#f3b33d"/><circle cx="48" cy="34" r="3" fill="#ffd1dc"/><circle cx="48" cy="34" r="1.3" fill="#f3b33d"/>`
      : `<circle cx="36" cy="26" r="1.6" fill="#a6dd8c"/><circle cx="20" cy="46" r="1.6" fill="#a6dd8c"/>`;
  return svg(64, 64, `<rect width="64" height="64" fill="#86c96f"/>${tufts}${flowers}`);
}

export function waterTile(clean: boolean): string {
  const base = clean ? "#4fb3e8" : "#8f7d4e";
  const wave = clean ? "#bde8ff" : "#a8955f";
  const extra = clean
    ? `<circle cx="50" cy="14" r="1.6" fill="#ffffff" opacity=".8"/>`
    : `<ellipse cx="44" cy="44" rx="6" ry="3" fill="#6f5f37" opacity=".7"/><ellipse cx="16" cy="12" rx="4" ry="2" fill="#6f5f37" opacity=".6"/>`;
  return svg(
    64,
    64,
    `<rect width="64" height="64" fill="${base}"/>` +
      `<path d="M6 20 q6 -5 12 0 t12 0" stroke="${wave}" stroke-width="2.5" fill="none" stroke-linecap="round"/>` +
      `<path d="M30 50 q6 -5 12 0 t12 0" stroke="${wave}" stroke-width="2.5" fill="none" stroke-linecap="round"/>` +
      extra,
  );
}

export function tree(variant: 0 | 1): string {
  const c1 = variant ? "#3f9a52" : "#4caf5c";
  const c2 = variant ? "#5bbd67" : "#6dcb6f";
  return svg(
    96,
    120,
    `<ellipse cx="48" cy="114" rx="30" ry="6" fill="#000" opacity=".18"/>` +
      `<rect x="40" y="70" width="16" height="44" rx="5" fill="#9a6a3f" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="30" cy="58" r="24" fill="${c1}" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="66" cy="58" r="24" fill="${c1}" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="48" cy="36" r="30" fill="${c1}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M26 58 a22 22 0 0 1 44 0" fill="${c1}"/>` +
      `<circle cx="38" cy="28" r="11" fill="${c2}" opacity=".9"/><circle cx="62" cy="54" r="7" fill="${c2}" opacity=".8"/>` +
      (variant ? `<circle cx="28" cy="50" r="4" fill="#e85d4a" stroke="${INK}" stroke-width="1.5"/><circle cx="60" cy="30" r="4" fill="#e85d4a" stroke="${INK}" stroke-width="1.5"/>` : ""),
  );
}

export function bush(): string {
  return svg(
    56,
    40,
    `<ellipse cx="28" cy="36" rx="22" ry="4" fill="#000" opacity=".15"/>` +
      `<path d="M6 34 Q2 18 16 16 Q20 4 32 8 Q46 6 48 20 Q56 26 50 34 Z" fill="#4caf5c" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="22" cy="18" r="5" fill="#6dcb6f"/>`,
  );
}

export function rock(): string {
  return svg(40, 30, `<path d="M4 26 Q2 12 14 8 Q26 2 34 12 Q40 20 36 26 Z" fill="#a9b1ba" stroke="${INK}" stroke-width="2.5"/><path d="M12 12 Q18 8 24 10" stroke="#d3d8de" stroke-width="2.5" fill="none" stroke-linecap="round"/>`);
}

export function house(roof: string): string {
  return svg(
    170,
    160,
    `<ellipse cx="85" cy="154" rx="74" ry="7" fill="#000" opacity=".15"/>` +
      `<rect x="22" y="70" width="126" height="82" rx="6" fill="#fbe7c6" stroke="${INK}" stroke-width="3.5"/>` +
      `<path d="M8 76 L85 14 L162 76 Z" fill="${roof}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<path d="M30 66 L85 24 L140 66" stroke="#ffffff" stroke-width="3" opacity=".35" fill="none"/>` +
      `<rect x="70" y="102" width="30" height="50" rx="4" fill="#a8693d" stroke="${INK}" stroke-width="3"/><circle cx="93" cy="128" r="2.5" fill="#f3d27a"/>` +
      `<rect x="34" y="90" width="26" height="24" rx="3" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/><path d="M47 90 v24 M34 102 h26" stroke="${INK}" stroke-width="2"/>` +
      `<rect x="110" y="90" width="26" height="24" rx="3" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/><path d="M123 90 v24 M110 102 h26" stroke="${INK}" stroke-width="2"/>`,
  );
}

export function masjid(): string {
  return svg(
    240,
    230,
    `<ellipse cx="120" cy="222" rx="110" ry="8" fill="#000" opacity=".15"/>` +
      // menara
      `<rect x="190" y="40" width="26" height="180" rx="4" fill="#ffffff" stroke="${INK}" stroke-width="3.5"/>` +
      `<path d="M186 44 L203 14 L220 44 Z" fill="#2f9a6a" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<rect x="197" y="70" width="12" height="18" rx="6" fill="#2f9a6a"/><rect x="197" y="110" width="12" height="18" rx="6" fill="#2f9a6a"/>` +
      // badan
      `<rect x="20" y="110" width="170" height="110" rx="6" fill="#ffffff" stroke="${INK}" stroke-width="3.5"/>` +
      `<rect x="20" y="110" width="170" height="14" fill="#2f9a6a" stroke="${INK}" stroke-width="3"/>` +
      // kubah
      `<path d="M50 112 Q50 46 105 46 Q160 46 160 112 Z" fill="#2fae73" stroke="${INK}" stroke-width="3.5"/>` +
      `<path d="M72 80 Q80 60 100 56" stroke="#8fe0b5" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<path d="M105 46 V30" stroke="${INK}" stroke-width="3"/><path d="M111 24 a7 7 0 1 1 -6 -6 a5 5 0 1 0 6 6 Z" fill="#f3c33d" stroke="${INK}" stroke-width="2"/>` +
      // pintu & jendela lengkung
      `<path d="M88 220 V170 Q105 150 122 170 V220 Z" fill="#2f9a6a" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M38 190 V156 Q50 142 62 156 V190 Z" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M148 190 V156 Q160 142 172 156 V190 Z" fill="#a8dcf5" stroke="${INK}" stroke-width="3"/>`,
  );
}

export function wudhu(): string {
  return svg(
    140,
    100,
    `<ellipse cx="70" cy="94" rx="64" ry="5" fill="#000" opacity=".15"/>` +
      `<rect x="14" y="40" width="112" height="52" rx="5" fill="#d9eef7" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M4 44 L70 10 L136 44 Z" fill="#2f9a6a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      [34, 60, 86, 112].map((x) => `<path d="M${x - 6} 56 h12 v6 h-4 v6" stroke="${INK}" stroke-width="2.5" fill="#b8c2cc"/>`).join("") +
      `<rect x="18" y="76" width="104" height="10" rx="4" fill="#7fc8ec" stroke="${INK}" stroke-width="2"/>`,
  );
}

export function garden(green: boolean): string {
  const plant = green
    ? (x: number, y: number) => `<path d="M${x} ${y} q-8 -10 -2 -18 M${x} ${y} q8 -10 2 -18 M${x} ${y} v-20" stroke="#3f9a52" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="${x}" cy="${y - 22}" r="4" fill="#e85d4a"/>`
    : (x: number, y: number) => `<path d="M${x} ${y} q-6 -4 -8 -10 M${x} ${y} q6 -4 8 -10 M${x} ${y} v-10" stroke="#b39a5a" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  let rows = "";
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rows += plant(26 + c * 34, 34 + r * 30);
  return svg(
    160,
    120,
    `<rect x="4" y="8" width="152" height="104" rx="10" fill="${green ? "#8b5e3c" : "#a98563"}" stroke="${INK}" stroke-width="3"/>` +
      [30, 60, 90].map((y) => `<path d="M12 ${y} H148" stroke="${green ? "#6f4a2e" : "#8f6e4f"}" stroke-width="3"/>`).join("") +
      rows,
  );
}

export function bridge(): string {
  let planks = "";
  for (let x = 14; x < 270; x += 22) planks += `<rect x="${x}" y="22" width="18" height="76" rx="3" fill="#c48a52" stroke="${INK}" stroke-width="2.5"/>`;
  return svg(
    290,
    120,
    planks +
      `<rect x="4" y="12" width="282" height="10" rx="4" fill="#8f5f33" stroke="${INK}" stroke-width="2.5"/>` +
      `<rect x="4" y="98" width="282" height="10" rx="4" fill="#8f5f33" stroke="${INK}" stroke-width="2.5"/>` +
      [8, 140, 278].map((x) => `<rect x="${x - 4}" y="4" width="10" height="24" rx="3" fill="#7a4f2a" stroke="${INK}" stroke-width="2"/><rect x="${x - 4}" y="92" width="10" height="24" rx="3" fill="#7a4f2a" stroke="${INK}" stroke-width="2"/>`).join(""),
  );
}

export function trash(kind: "bottle" | "can" | "banana"): string {
  const shadow = `<ellipse cx="20" cy="36" rx="13" ry="3" fill="#000" opacity=".18"/>`;
  if (kind === "bottle")
    return svg(40, 40, shadow + `<g transform="rotate(-35 20 22)"><rect x="13" y="10" width="14" height="24" rx="5" fill="#bfe7f5" stroke="${INK}" stroke-width="2.5"/><rect x="16" y="4" width="8" height="7" rx="2" fill="#3f8fd9" stroke="${INK}" stroke-width="2"/><rect x="13" y="18" width="14" height="7" fill="#e5788f"/></g>`);
  if (kind === "can")
    return svg(40, 40, shadow + `<g transform="rotate(20 20 22)"><rect x="12" y="10" width="16" height="24" rx="4" fill="#e85d4a" stroke="${INK}" stroke-width="2.5"/><path d="M12 16 h16 M12 28 h16" stroke="#ffffff" stroke-width="2"/></g>`);
  return svg(40, 40, shadow + `<path d="M8 30 Q12 12 20 8 Q28 12 32 30 Q26 22 20 24 Q14 22 8 30 Z" fill="#f6d24a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 8 v-4" stroke="#8a6d2a" stroke-width="3" stroke-linecap="round"/><circle cx="15" cy="20" r="1.5" fill="#8a6d2a"/><circle cx="25" cy="22" r="1.5" fill="#8a6d2a"/>`);
}

export function bin(): string {
  return svg(
    56,
    68,
    `<ellipse cx="28" cy="64" rx="22" ry="4" fill="#000" opacity=".18"/>` +
      `<path d="M10 20 L14 62 H42 L46 20 Z" fill="#3aa35f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<rect x="6" y="12" width="44" height="10" rx="4" fill="#2f8a4f" stroke="${INK}" stroke-width="3"/><rect x="22" y="6" width="12" height="7" rx="3" fill="#2f8a4f" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M22 46 l6 -10 l6 10 Z" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/>`,
  );
}

export function filterStation(): string {
  return svg(
    72,
    96,
    `<ellipse cx="36" cy="90" rx="30" ry="5" fill="#000" opacity=".18"/>` +
      `<rect x="16" y="8" width="40" height="70" rx="8" fill="#e8f5fb" stroke="${INK}" stroke-width="3"/>` +
      `<rect x="19" y="16" width="34" height="12" fill="#9aa3ad"/><rect x="19" y="28" width="34" height="12" fill="#e2c78a"/><rect x="19" y="40" width="34" height="12" fill="#3b3b45"/><rect x="19" y="52" width="34" height="12" fill="#a9845a"/>` +
      `<path d="M19 28 h34 M19 40 h34 M19 52 h34" stroke="${INK}" stroke-width="1.2" opacity=".5"/>` +
      `<rect x="10" y="74" width="52" height="14" rx="4" fill="#3f8fd9" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M36 88 v4" stroke="#4fb3e8" stroke-width="4" stroke-linecap="round"/>`,
  );
}

export function marker(): string {
  return svg(32, 44, `<path d="M16 42 L9 30 A13 13 0 1 1 23 30 Z" fill="#f7c843" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><rect x="13.5" y="7" width="5" height="13" rx="2.5" fill="${INK}"/><circle cx="16" cy="25" r="2.8" fill="${INK}"/>`);
}

export function sparkle(): string {
  return svg(16, 16, `<path d="M8 0 L10 6 L16 8 L10 10 L8 16 L6 10 L0 8 L6 6 Z" fill="#ffffff"/>`);
}

export function fence(): string {
  return svg(64, 40, `<path d="M0 16 H64 M0 28 H64" stroke="#8f5f33" stroke-width="5"/>${[6, 32, 58].map((x) => `<rect x="${x - 4}" y="4" width="9" height="34" rx="3" fill="#c48a52" stroke="${INK}" stroke-width="2.5"/>`).join("")}`);
}

export function arrow(): string {
  return svg(40, 40, `<path d="M6 20 L30 8 L24 20 L30 32 Z" fill="#f7c843" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`);
}
