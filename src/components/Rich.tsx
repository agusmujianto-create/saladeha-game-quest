/**
 * Teks campuran Indonesia + Arab. Potongan berhuruf Arab dibungkus <span lang="ar" dir="rtl">
 * agar arah tulis benar, memakai font berharakat, dan sedikit lebih besar.
 */

// Script_Extensions=Arabic mencakup huruf, harakat, serta koma & tanda tanya Arab.
const ARABIC_RUN = /(\p{scx=Arabic}+(?:[\s.,!?()–-]*\p{scx=Arabic}+)*[.!?]?)/gu;
const HAS_ARABIC = /\p{Script=Arabic}/u;
const HAS_LETTER = /\p{L}/u;

export function hasArabic(text: string) {
  return HAS_ARABIC.test(text);
}

export function splitArabic(text: string): Array<{ ar: boolean; text: string }> {
  return text
    .split(ARABIC_RUN)
    .filter((p) => p !== "")
    .map((p) => ({ ar: HAS_ARABIC.test(p), text: p }));
}

export function Rich({ text }: { text: string }) {
  if (!hasArabic(text)) return <>{text}</>;
  return (
    <span dir="auto" className="rich">
      {splitArabic(text).map((p, i) =>
        p.ar ? (
          // Deret angka Arab tanpa huruf (mis. ١٥ – ١٦ – ١٧) dibiarkan kiri-ke-kanan seperti di dokumen guru.
          <span key={i} lang="ar" dir={HAS_LETTER.test(p.text) ? "rtl" : "ltr"} className="ar">
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  );
}
