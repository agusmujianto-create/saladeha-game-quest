import { useEffect, useState } from "react";
import { sound } from "../audio/sound";
import type { PublicQuestion } from "../exam/types";
import { speak } from "./Overlays";

/**
 * Permainan logika bergambar (mode ABK): tanpa teks yang harus dibaca. Petunjuk dibacakan suara
 * (otomatis + tombol 🔊), jawaban cukup disentuh. Hasil dikirim sebagai daftar indeks:
 *  match   → ["0-2","1-0",…] (kiri-kanan, urut kiri)
 *  order   → urutan indeks item sesuai susunan anak
 *  pattern → [indeks pilihan]
 *  group   → ["0:1",…] (item:keranjang, urut item)
 */
export function PuzzlePanel(props: { q: PublicQuestion; index: number; total: number; onSubmit: (value: string[]) => void }) {
  const { q, index, total, onSubmit } = props;
  const pz = q.puzzle!;
  const [answer, setAnswer] = useState<string[] | null>(null);

  useEffect(() => {
    speak(pz.say);
  }, [pz.say]);

  return (
    <div className="modal-wrap">
      <div className="question q-large puzzle">
        <div className="q-head">
          <span className="chip chip-subject">🧩 Logika</span>
          <span className="q-count">
            {index} / {total}
          </span>
          <button className="speak-btn puzzle-say" onClick={() => speak(pz.say)} aria-label="Dengarkan petunjuk">
            🔊
          </button>
        </div>
        {pz.kind === "match" && <Match left={pz.left} right={pz.right} onChange={setAnswer} />}
        {pz.kind === "order" && <Order items={pz.items} onChange={setAnswer} />}
        {pz.kind === "pattern" && <Pattern sequence={pz.sequence} choices={pz.choices} onChange={setAnswer} />}
        {pz.kind === "group" && <Group items={pz.items} baskets={pz.baskets} onChange={setAnswer} />}
        <button className="btn-primary puzzle-ok" disabled={!answer} onClick={() => answer && onSubmit(answer)} aria-label="Selesai">
          ✔
        </button>
      </div>
    </div>
  );
}

type Report = { onChange: (a: string[] | null) => void };

/** Sentuh gambar kiri lalu pasangannya di kanan. */
function Match({ left, right, onChange }: { left: string[]; right: string[] } & Report) {
  const [pick, setPick] = useState<number | null>(null);
  const [pairs, setPairs] = useState<Record<number, number>>({});
  const color = (i: number) => `hsl(${(i * 67) % 360} 70% 60%)`;
  useEffect(() => {
    onChange(Object.keys(pairs).length === left.length ? left.map((_, i) => `${i}-${pairs[i]}`) : null);
  }, [pairs, left, onChange]);
  return (
    <div className="pz-match">
      <div className="pz-col">
        {left.map((e, i) => (
          <button
            key={i}
            className={`pz-tile ${pick === i ? "pz-on" : ""}`}
            style={pairs[i] !== undefined ? { borderColor: color(i), background: color(i) + "33" } : undefined}
            onClick={() => {
              sound.play("select");
              setPairs((p) => {
                const n = { ...p };
                delete n[i];
                return n;
              });
              setPick(i);
            }}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="pz-col">
        {right.map((e, j) => {
          const owner = Object.keys(pairs).find((k) => pairs[Number(k)] === j);
          return (
            <button
              key={j}
              className="pz-tile"
              style={owner !== undefined ? { borderColor: color(Number(owner)), background: color(Number(owner)) + "33" } : undefined}
              onClick={() => {
                sound.play("select");
                if (owner !== undefined) {
                  setPairs((p) => {
                    const n = { ...p };
                    delete n[Number(owner)];
                    return n;
                  });
                  return;
                }
                if (pick === null) return;
                setPairs((p) => ({ ...p, [pick]: j }));
                setPick(null);
              }}
            >
              {e}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Sentuh gambar secara berurutan; sentuh kotak yang terisi untuk menariknya kembali. */
function Order({ items, onChange }: { items: string[] } & Report) {
  const [seq, setSeq] = useState<number[]>([]);
  useEffect(() => {
    onChange(seq.length === items.length ? seq.map(String) : null);
  }, [seq, items, onChange]);
  return (
    <div className="pz-order">
      <div className="pz-slots">
        {items.map((_, n) => (
          <button
            key={n}
            className={`pz-slot ${seq[n] !== undefined ? "pz-filled" : ""}`}
            onClick={() => seq[n] !== undefined && setSeq((s) => s.slice(0, n))}
            aria-label={`Urutan ${n + 1}`}
          >
            <i>{n + 1}</i>
            {seq[n] !== undefined ? items[seq[n]] : ""}
          </button>
        ))}
      </div>
      <div className="pz-pool">
        {items.map((e, i) => (
          <button
            key={i}
            className="pz-tile"
            disabled={seq.includes(i)}
            onClick={() => {
              sound.play("select");
              setSeq((s) => [...s, i]);
            }}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Deret pola dengan kotak "?" — pilih gambar yang melengkapi. */
function Pattern({ sequence, choices, onChange }: { sequence: string[]; choices: string[] } & Report) {
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    onChange(pick === null ? null : [String(pick)]);
  }, [pick, onChange]);
  return (
    <div className="pz-pattern">
      <div className="pz-seq">
        {sequence.map((e, i) => (
          <span key={i} className="pz-cell">
            {e}
          </span>
        ))}
        <span className={`pz-cell pz-q ${pick !== null ? "pz-filled" : ""}`}>{pick !== null ? choices[pick] : "❓"}</span>
      </div>
      <div className="pz-pool">
        {choices.map((e, i) => (
          <button
            key={i}
            className={`pz-tile ${pick === i ? "pz-on" : ""}`}
            onClick={() => {
              sound.play("select");
              setPick(i);
            }}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Pilih gambar, lalu sentuh keranjang tempatnya. */
function Group({ items, baskets, onChange }: { items: string[]; baskets: [string, string] } & Report) {
  const [pick, setPick] = useState<number | null>(null);
  const [place, setPlace] = useState<Record<number, 0 | 1>>({});
  useEffect(() => {
    onChange(Object.keys(place).length === items.length ? items.map((_, i) => `${i}:${place[i]}`) : null);
  }, [place, items, onChange]);
  const put = (b: 0 | 1) => {
    if (pick === null) return;
    sound.play("select");
    setPlace((p) => ({ ...p, [pick]: b }));
    setPick(null);
  };
  return (
    <div className="pz-group">
      <div className="pz-baskets">
        {baskets.map((b, bi) => (
          <button key={bi} className={`pz-basket ${pick !== null ? "pz-ready" : ""}`} onClick={() => put(bi as 0 | 1)}>
            <span className="pz-bhead">{b}</span>
            <span className="pz-bitems">
              {items.map((e, i) =>
                place[i] === bi ? (
                  <span key={i} className="pz-mini" onClick={(ev) => { ev.stopPropagation(); setPlace((p) => { const n = { ...p }; delete n[i]; return n; }); }}>
                    {e}
                  </span>
                ) : null,
              )}
            </span>
          </button>
        ))}
      </div>
      <div className="pz-pool">
        {items.map((e, i) =>
          place[i] === undefined ? (
            <button key={i} className={`pz-tile ${pick === i ? "pz-on" : ""}`} onClick={() => { sound.play("select"); setPick(i); }}>
              {e}
            </button>
          ) : null,
        )}
      </div>
    </div>
  );
}
