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

Game berjenjang: **kelas 1–6 × mapel × 3 level**. Prototype berisi contoh **kelas 4**:

Setiap level dimainkan di **dunia yang berbeda**, dan tantangan permainannya naik bersama tingkat soalnya:

| Level | Dunia | Tantangan permainan | Fiqih Kelas 4 | IPAS Kelas 4 |
|---|---|---|---|---|
| ⭐ Penjelajah (mudah) | 🕌 Islamic Village | Dipandu panah, jarak dekat | Menjelang Hari Raya · 4 soal | The Lost River · 4 soal |
| ⭐⭐ Penolong (menengah) | 🌳 Science Forest | Tanpa panah, kawanan lebah berpatroli, 3 nyawa, benda tersebar | Panen untuk Berbagi · 4 soal | Hutan yang Layu · 4 soal |
| ⭐⭐⭐ Pemecah Masalah (HOTS) | ⛰️ Lembah Hikmah | Labirin tebing tanpa panah, 2 gerbang dibuka dengan teka-teki dorong batu | Kristal Hikmah · 3 soal | Kristal Hikmah · 3 soal |

Tantangan permainan **tidak memengaruhi nilai akademik**: nyawa habis hanya membuat pemain muncul ulang
di pintu masuk, dan teka-teki bisa diulang (R / tombol ↺). Teka-teki yang sudah terpecahkan tersimpan,
jadi gerbang tetap terbuka saat sesi dipulihkan.

Soal kedua paket adalah **draf** yang wajib diperiksa guru mapel sebelum dipakai.

Aturan:
- Satu paket = satu mapel per hari ujian; satu sesi ujian per paket.
- Level berikutnya terbuka setelah level sebelumnya **selesai** (bukan lulus) — semua siswa mengerjakan ketiga level.
- Nilai = Σ(% benar level × bobot) / Σ bobot. Bobot dari `scoring_config` paket: mudah 40, menengah 30, HOTS 20, proses 10.
  Komponen *proses* belum diukur, jadi bobotnya dikeluarkan dan sisanya dinormalisasi (ditulis di layar hasil).
- Mengurutkan dan jawaban ganda dinilai utuh (tanpa nilai parsial). Urutan opsi soal mengurutkan diacak per sesi oleh server.
- Profil jenjang (`gradeProfile`): kelas 1–2 soal dibacakan otomatis dan huruf lebih besar.

Tipe soal: pilihan tunggal, benar/salah, pilih gambar, **mengurutkan** (tombol ▲▼, ramah layar sentuh),
**jawaban ganda**, dan **stimulus** (bacaan/tabel) untuk soal HOTS.

### Menambah kelas / mapel baru (tanpa mengubah kode game)

1. Buat `src/content/packages/<id>.json` (contoh: `k4-fiqih.json`): kelas, mapel, dunia, bobot, daftar level→misi, soal dengan `level`.
2. Pastikan jumlah soal tiap level = jumlah slot (`ask`) di misi levelnya. Tes `npm test` memeriksa ini otomatis.
3. Daftarkan paket di `src/content/catalog.ts`. Misi bisa dipakai ulang lintas mapel karena soalnya diisi lewat slot.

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
                          LostRiverScene, ScienceForestScene, WisdomValleyScene
  content/catalog.ts      dunia, misi, paket, info level, profil jenjang
  content/packages/       paket UAS per kelas & mapel (soal tanpa kunci)
  content/quests/         misi per level, berisi slot tantangan (ask)
  components/WorldMap.tsx daftar ujian per kelas + peta 3 level + kumpulkan
  audio/sound.ts          efek suara & suasana alam (Web Audio)
  game/entities/Player.ts
  game/art/               aset SVG sementara + manifest (kunci tekstur = kontrak)
  state/quest.ts          QuestStore: satu sumber state progres (dibaca Phaser & React)
  content/*.json          misi & soal — BUKAN di kode scene
  exam/types.ts           port ExamAdapter (start / submitAnswer / finalize)
  exam/AnswerQueue.ts     simpan per jawaban, idempotency key, coba-ulang otomatis
  exam/scoring.ts         skor berbobot (fungsi murni, ada tes)
  exam/LocalDevExamAdapter.ts   adapter DEV tanpa server (hanya mode dev)
  exam/SupabaseExamAdapter.ts   adapter produksi: RPC quest_* dengan token sesi
  components/JoinScreen.tsx     kode ruang → pilih nama → PIN
supabase/migrations/      skema & seed untuk database salamdeha.org
scripts/build-seed.mjs    membuat SQL seed dari paket JSON
```

## Mode dev vs mode Supabase (ujian nyata)

| | Mode dev (bawaan) | Mode Supabase (`VITE_QUEST_MODE=supabase`) |
|---|---|---|
| Soal | `src/content/packages/*.json` | tabel `quest_questions` di Supabase salamdeha.org |
| Kunci jawaban | `content/dev-keys/` (ikut ke browser) | tabel `quest_answer_keys`, tidak pernah ke browser |
| Nilai | dihitung di browser (simulasi) | dihitung server di `quest_finalize` |
| Masuk | langsung | kode ruang dari guru → pilih nama → PIN 4 digit |

Build mode Supabase **tidak memuat** soal & kunci lokal sama sekali (modul `exam/dev.ts` dihapus saat build).

### Memasang ke Supabase salamdeha.org

1. Di Supabase **SQL Editor**, jalankan berurutan (idempotent, tanpa BEGIN/COMMIT, ditutup tabel ringkasan):
   - `supabase/migrations/20261201_quest_001_schema.sql` — 8 tabel `quest_*` + RLS + fungsi RPC
   - `supabase/migrations/20261201_quest_002_seed_packages.sql` — paket & kunci (dibuat `node scripts/build-seed.mjs`)
2. Vercel → proyek game → Settings → Environment Variables (lihat `.env.example`):
   `VITE_QUEST_MODE=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (kunci **publik**), lalu Redeploy.

### Menjalankan ujian (sementara lewat SQL Editor, sebelum ada dashboard guru)

```sql
-- 1) Buat/cetak PIN siswa satu kelas (hanya tampil sekali; jalankan ulang = PIN baru)
select * from public.quest_reset_pins('<class_id>');
-- 2) Buka ruang ujian 90 menit → tulis "code" di papan
select public.quest_open_room('k4-fiqih', '<class_id>', 90);
-- 3) Lihat hasil
select s.name, q.score, q.status, q.result->'breakdown' as rincian, q.submitted_at
from public.quest_sessions q join public.students s on s.id = q.student_id
join public.quest_rooms r on r.id = q.room_id where r.code = '<KODE>' order by s.name;
```

`class_id` diambil dari tabel `classes` tahun ajaran berjalan (mis. SD 4 2026/2027).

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
