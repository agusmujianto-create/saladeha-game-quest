# Salamdeha Quest — prototype

Game petualangan top-down untuk evaluasi Diniyah + Sains (SD). Proyek terpisah dari
repo `salamdeha` karena akan di-deploy ke subdomain sendiri (mis. `quest.<domain>`).

Stack: Vite + React 19 + TypeScript + Phaser 3.90.

```
npm install
npm run dev        # http://localhost:5180
npm run typecheck
npm run lint
npm test           # uji fungsi penilaian
npm run build
```

## Isi prototype

Peta dunia dengan dua dunia dan satu paket UAS gabungan (11 soal: 5 Diniyah, 6 Sains).
Nilai dihitung sekali, setelah semua misi selesai dan siswa menekan **Kumpulkan Jawaban UAS**.

| Dunia | Misi | Alur |
|---|---|---|
| 🕌 Islamic Village | The Lost River (6 soal) | Pak Imam → Kak Ilmuwan → 3 sampah → pilah sampah → saringan (sungai jernih, kebun hijau) → Pak Imam → Bu Aminah |
| 🌳 Science Forest (terbuka setelah misi 1) | Hutan yang Layu (5 soal) | Pak Rimba → Kak Insinyur → bersihkan panel surya (kolam terisi) → 3 bibit → tanam (hutan menghijau) → Bu Tani → Pak Rimba |

Suara: efek suara + suasana alam (aliran air, angin, burung) disintesis dengan Web Audio,
tanpa file audio dan **tanpa musik instrumen**. Ada tombol 🔊/🔇.

- Gerak 4 arah (WASD/panah), joystick virtual + tombol aksi di layar sentuh
- Kamera mengikuti, collision (sungai, rumah, pohon, pagar jembatan)
- Penanda `!` dan panah kuning ke target berikutnya
- Dialog dengan tombol 🔊 (Text-to-Speech id-ID) untuk kelas bawah
- HUD: tujuan, progres, XP, status simpan jawaban
- Hasil: nilai akademik terpisah dari XP, rincian per mapel

## Arsitektur

```
src/
  game/bridge.ts          kontrak event bertipe React <-> Phaser (tanpa global)
  game/scenes/            BootScene (muat aset), WorldScene (dasar semua dunia),
                          LostRiverScene, ScienceForestScene
  content/worlds.ts       daftar dunia, urutan buka-kunci
  components/WorldMap.tsx peta dunia + kumpulkan UAS
  audio/sound.ts          efek suara & suasana alam (Web Audio)
  game/entities/Player.ts
  game/art/               aset SVG sementara + manifest (kunci tekstur = kontrak)
  state/quest.ts          QuestStore: satu sumber state progres (dibaca Phaser & React)
  content/*.json          misi & soal — BUKAN di kode scene
  exam/types.ts           port ExamAdapter (start / submitAnswer / finalize)
  exam/AnswerQueue.ts     simpan per jawaban, idempotency key, coba-ulang otomatis
  exam/scoring.ts         skor berbobot (fungsi murni, ada tes)
  exam/LocalDevExamAdapter.ts   adapter DEV tanpa server
```

## ⚠️ Sebelum dipakai untuk ujian sungguhan

`LocalDevExamAdapter` menyimpan **kunci jawaban di bundle browser** (`content/dev-answer-key.json`).
Itu hanya untuk pengembangan. Untuk ujian:

1. Buat tabel + RPC Supabase (`quest_start`, `quest_submit_answer`, `quest_finalize`) di repo `salamdeha`,
   kunci jawaban hanya dibaca fungsi `SECURITY DEFINER`.
2. Tulis `SupabaseExamAdapter` yang memanggil RPC tersebut, ganti `adapter` di `App.tsx`.
3. Hapus `dev-answer-key.json` dan `LocalDevExamAdapter` dari build produksi.
4. Login siswa: kode kelas + pilih nama + PIN (siswa SD tidak punya akun email).

Adapter dev sengaja mensimulasikan jaringan putus (15%) agar alur "mencoba lagi" teruji.

## Aset yang dibutuhkan dari ilustrator

Semua aset saat ini SVG buatan kode (`game/art/`). Ganti dengan PNG/WebP tanpa mengubah scene:
tetap pakai kunci yang sama di `game/art/manifest.ts`.

| Kunci | Ukuran dasar (px) | Catatan |
|---|---|---|
| `{boy,girl}-{down,up,side}-{0..3}` | 48×64 | 4 frame jalan, `side` menghadap kanan (kiri = flip) |
| `{imam,scientist,villager,guardian,engineer,farmer}-down-{0,1}` | 48×64 | idle 2 frame |
| `grass-0`, `grass-1` | 64×64 | tile seamless |
| `water-dirty`, `water-clean` | 64×64 | tile seamless, di-scroll vertikal |
| `tree-0`, `tree-1`, `bush`, `rock` | 96×120, 56×40, 40×30 | jangkar tengah-bawah |
| `house-{red,blue,orange}`, `masjid`, `wudhu` | 170×160, 240×230, 140×100 | |
| `garden-dry`, `garden-green` | 160×120 | berubah saat sungai jernih |
| `bridge` | 290×120 | |
| `trash-{bottle,can,banana}`, `bin`, `filter` | 40×40, 56×68, 72×96 | |
| `grass-dry`, `ftree-dry-{0,1}`, `ftree-{0,1}` | 64×64, 100×150 | hutan kering ↔ hijau |
| `research-hut`, `solar-{dirty,clean}`, `pump` | 200×170, 96×96, 72×88 | |
| `sapling`, `plot-{bare,planted}`, `mushroom`, `log`, `signpost` | 40×48, 140×96, 32×32, 80×36, 64×80 | |
| `part-{root,leaf,flower}` | 64×64 | ikon soal bergambar |

Aset dirender 2× (`ART_SCALE`) agar tajam di HP; file PNG sebaiknya disediakan 2× ukuran dasar.
