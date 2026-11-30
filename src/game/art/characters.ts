/**
 * Sprite karakter cartoon 2D yang digambar sebagai SVG.
 * Pengganti sementara sampai ilustrator menyerahkan spritesheet PNG;
 * kunci tekstur (mis. "player-boy-down-1") tetap sama.
 */

export type Dir = "down" | "up" | "side";
export type Look = "boy" | "girl" | "imam" | "scientist" | "villager" | "guardian" | "engineer" | "farmer" | "sage" | "ranger";

const INK = "#2b2b3a";

interface Style {
  skin: string;
  outfit: string;
  outfitDark: string;
  head: "peci" | "hijab" | "hair" | "helmet" | "ranger";
  headColor: string;
  caping?: boolean;
  long?: boolean;
  beard?: boolean;
  coat?: boolean;
  glasses?: boolean;
}

export const STYLES: Record<Look, Style> = {
  boy: { skin: "#f2c39b", outfit: "#3f8fd9", outfitDark: "#2f6fae", head: "peci", headColor: "#2b2b3a" },
  girl: { skin: "#f2c39b", outfit: "#e5788f", outfitDark: "#c25a73", head: "hijab", headColor: "#7a5cc7", long: true },
  imam: { skin: "#e0aa7e", outfit: "#f4f1e8", outfitDark: "#d6cfbd", head: "peci", headColor: "#f4f1e8", long: true, beard: true },
  scientist: { skin: "#f0bf94", outfit: "#2fa37a", outfitDark: "#23805f", head: "hair", headColor: "#3a2a22", coat: true, glasses: true },
  villager: { skin: "#d9a079", outfit: "#e3a43b", outfitDark: "#b98128", head: "hijab", headColor: "#2f8f7a", long: true },
  guardian: { skin: "#d39a6f", outfit: "#6b8f3a", outfitDark: "#4f6e28", head: "ranger", headColor: "#9a6a3f", beard: true },
  engineer: { skin: "#f0bf94", outfit: "#f08a2c", outfitDark: "#c96c17", head: "helmet", headColor: "#f7c843" },
  farmer: { skin: "#d9a079", outfit: "#5aa36b", outfitDark: "#3f7f50", head: "hijab", headColor: "#c25a73", long: true, caping: true },
  sage: { skin: "#d39a6f", outfit: "#8a5a33", outfitDark: "#6b4426", head: "peci", headColor: "#ffffff", long: true, beard: true },
  ranger: { skin: "#f0bf94", outfit: "#3f8fd9", outfitDark: "#2f6fae", head: "hijab", headColor: "#e89a3a", long: true },
};

function feet(dir: Dir, frame: number): string {
  const lift = [0, -3, 0, 3][frame % 4];
  if (dir === "side") {
    const a = [0, 4, 0, -4][frame % 4];
    return `<rect x="${18 + a}" y="50" width="9" height="9" rx="3" fill="${INK}"/><rect x="${22 - a}" y="50" width="9" height="9" rx="3" fill="#44445a"/>`;
  }
  return `<rect x="15" y="${50 + Math.min(0, lift)}" width="8" height="9" rx="3" fill="${INK}"/><rect x="25" y="${50 + Math.min(0, -lift)}" width="8" height="9" rx="3" fill="${INK}"/>`;
}

function body(s: Style, dir: Dir, frame: number, bob: number): string {
  const bottom = s.long ? 56 : 52;
  const swing = [0, 2, 0, -2][frame % 4];
  const main = s.coat ? "#ffffff" : s.outfit;
  let out = "";
  if (dir === "side") {
    out += `<ellipse cx="${24 + swing}" cy="${41 + bob}" rx="4.5" ry="7" fill="${s.outfitDark}" stroke="${INK}" stroke-width="2"/>`;
  }
  out += `<rect x="12" y="${30 + bob}" width="24" height="${bottom - 30}" rx="9" fill="${main}" stroke="${INK}" stroke-width="2.5"/>`;
  if (s.coat && dir !== "up") {
    out += `<path d="M24 ${31 + bob} L24 ${bottom - 1}" stroke="#c9d3dc" stroke-width="2"/>`;
    out += `<path d="M19 ${30 + bob} L24 ${37 + bob} L29 ${30 + bob} Z" fill="${s.outfit}"/>`;
  }
  if (!s.coat && dir === "down") {
    out += `<path d="M14 ${bottom - 7} Q24 ${bottom - 4} 34 ${bottom - 7}" stroke="${s.outfitDark}" stroke-width="2.5" fill="none"/>`;
  }
  if (dir !== "side") {
    out += `<ellipse cx="11" cy="${41 + bob + swing}" rx="4" ry="6.5" fill="${s.coat ? "#ffffff" : s.outfitDark}" stroke="${INK}" stroke-width="2"/>`;
    out += `<ellipse cx="37" cy="${41 + bob - swing}" rx="4" ry="6.5" fill="${s.coat ? "#ffffff" : s.outfitDark}" stroke="${INK}" stroke-width="2"/>`;
  }
  return out;
}

function head(s: Style, dir: Dir, bob: number): string {
  const y = 20 + bob;
  let out = "";
  if (s.head === "hijab") {
    if (dir === "side") {
      out += `<path d="M10 ${y + 2} Q10 ${y - 16} 26 ${y - 16} Q40 ${y - 15} 38 ${y + 4} L39 ${y + 18} Q22 ${y + 22} 9 ${y + 16} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
      out += `<path d="M25 ${y - 8} Q37 ${y - 8} 37 ${y + 3} Q36 ${y + 11} 27 ${y + 11} Z" fill="${s.skin}"/>`;
      out += `<circle cx="32" cy="${y + 1}" r="2" fill="${INK}"/><ellipse cx="30" cy="${y + 6}" rx="2.4" ry="1.4" fill="#f29a9a" opacity=".7"/>`;
      return out;
    }
    out += `<path d="M8 ${y + 2} Q8 ${y - 16} 24 ${y - 16} Q40 ${y - 16} 40 ${y + 2} L41 ${y + 18} Q24 ${y + 23} 7 ${y + 18} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    if (dir === "down") {
      out += `<ellipse cx="24" cy="${y + 2}" rx="10" ry="10.5" fill="${s.skin}"/>`;
      out += face(24, y + 1);
    } else {
      out += `<path d="M14 ${y + 14} Q24 ${y + 18} 34 ${y + 14}" stroke="${INK}" stroke-width="1.5" fill="none" opacity=".35"/>`;
    }
    return out;
  }

  // kepala bulat
  out += `<circle cx="24" cy="${y}" r="13" fill="${s.skin}" stroke="${INK}" stroke-width="2.5"/>`;
  if (s.head === "hair") {
    if (dir === "up") out += `<path d="M11 ${y + 2} Q11 ${y - 14} 24 ${y - 14} Q37 ${y - 14} 37 ${y + 2} Q37 ${y + 9} 33 ${y + 10} L15 ${y + 10} Q11 ${y + 9} 11 ${y + 2} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    else if (dir === "side") out += `<path d="M11 ${y + 4} Q10 ${y - 14} 26 ${y - 14} Q37 ${y - 13} 36 ${y - 5} Q28 ${y - 7} 22 ${y - 4} L18 ${y + 6} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    else out += `<path d="M11 ${y + 1} Q11 ${y - 14} 24 ${y - 14} Q37 ${y - 14} 37 ${y + 1} Q33 ${y - 7} 24 ${y - 6} Q15 ${y - 7} 11 ${y + 1} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
  } else if (s.head === "helmet") {
    out += `<path d="M10 ${y - 3} Q10 ${y - 18} 24 ${y - 18} Q38 ${y - 18} 38 ${y - 3} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    out += `<rect x="7" y="${y - 6}" width="34" height="5" rx="2.5" fill="${s.headColor}" stroke="${INK}" stroke-width="2"/>`;
    out += `<path d="M24 ${y - 17} V${y - 6}" stroke="#d9a81e" stroke-width="3"/>`;
  } else if (s.head === "ranger") {
    out += `<ellipse cx="24" cy="${y - 6}" rx="20" ry="5" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    out += `<path d="M14 ${y - 6} Q14 ${y - 20} 24 ${y - 20} Q34 ${y - 20} 34 ${y - 6} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    out += `<path d="M14.5 ${y - 9} H33.5" stroke="#4f6e28" stroke-width="3"/>`;
  } else {
    // peci
    out += `<path d="M11.5 ${y - 4} Q11.5 ${y - 15} 24 ${y - 15} Q36.5 ${y - 15} 36.5 ${y - 4} Z" fill="${s.headColor}" stroke="${INK}" stroke-width="2.5"/>`;
    if (s.headColor !== INK) out += `<path d="M14 ${y - 7} L34 ${y - 7}" stroke="#d8c98f" stroke-width="1.6"/>`;
  }

  if (dir === "down") out += face(24, y + 1);
  if (dir === "side") {
    out += `<circle cx="31" cy="${y}" r="2.1" fill="${INK}"/><circle cx="31.7" cy="${y - 0.7}" r=".7" fill="#fff"/>`;
    out += `<path d="M36.5 ${y + 2} Q38.5 ${y + 3.5} 36.4 ${y + 5}" stroke="${INK}" stroke-width="1.6" fill="none"/>`;
    out += `<ellipse cx="29" cy="${y + 6}" rx="2.4" ry="1.4" fill="#f29a9a" opacity=".7"/>`;
    if (s.glasses) out += `<circle cx="31" cy="${y}" r="4.2" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
    if (s.beard) out += `<path d="M26 ${y + 7} Q31 ${y + 14} 37 ${y + 7}" fill="#efefef" stroke="${INK}" stroke-width="1.6"/>`;
  }
  if (dir === "down" && s.glasses) {
    out += `<circle cx="19" cy="${y + 1}" r="4.4" fill="none" stroke="${INK}" stroke-width="1.6"/><circle cx="29" cy="${y + 1}" r="4.4" fill="none" stroke="${INK}" stroke-width="1.6"/><path d="M23.4 ${y + 1} L24.6 ${y + 1}" stroke="${INK}" stroke-width="1.6"/>`;
  }
  if (dir === "down" && s.beard) {
    out += `<path d="M15 ${y + 6} Q24 ${y + 18} 33 ${y + 6} Q28 ${y + 10} 24 ${y + 9} Q20 ${y + 10} 15 ${y + 6} Z" fill="#efefef" stroke="${INK}" stroke-width="1.6"/>`;
  }
  return out;
}

function face(cx: number, cy: number): string {
  return (
    `<circle cx="${cx - 5}" cy="${cy}" r="2.2" fill="${INK}"/><circle cx="${cx + 5}" cy="${cy}" r="2.2" fill="${INK}"/>` +
    `<circle cx="${cx - 4.3}" cy="${cy - 0.8}" r=".75" fill="#fff"/><circle cx="${cx + 5.7}" cy="${cy - 0.8}" r=".75" fill="#fff"/>` +
    `<ellipse cx="${cx - 8}" cy="${cy + 4}" rx="2.4" ry="1.4" fill="#f29a9a" opacity=".7"/><ellipse cx="${cx + 8}" cy="${cy + 4}" rx="2.4" ry="1.4" fill="#f29a9a" opacity=".7"/>` +
    `<path d="M${cx - 3} ${cy + 4.5} Q${cx} ${cy + 7} ${cx + 3} ${cy + 4.5}" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
  );
}

export function characterSvg(look: Look, dir: Dir, frame: number): string {
  const s = STYLES[look];
  const bob = frame % 2 === 1 ? -1 : 0;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="64" viewBox="0 0 48 64">` +
    `<ellipse cx="24" cy="60" rx="14" ry="3.8" fill="#000" opacity=".18"/>` +
    feet(dir, frame) +
    body(s, dir, frame, bob) +
    head(s, dir, bob) +
    (s.caping
      ? `<path d="M3 ${14 + bob} L24 ${-1 + bob} L45 ${14 + bob} Q24 ${19 + bob} 3 ${14 + bob} Z" fill="#e8c77a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M13 ${9 + bob} L35 ${9 + bob}" stroke="#c9a456" stroke-width="2"/>`
      : "") +
    `</svg>`
  );
}
