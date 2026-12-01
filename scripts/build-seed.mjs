// Membuat SQL seed bank soal dari src/content/packages/*.json + kunci jawaban dev.
// Hasil: supabase/migrations/20261201_quest_002_seed_packages.sql (idempotent, upsert).
// Jalankan: node scripts/build-seed.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const pkgDir = path.join(root, "src/content/packages");
const keys = JSON.parse(fs.readFileSync(path.join(root, "src/content/dev-keys/dev-keys.json"), "utf8")).keys;
const out = path.join(root, "supabase/migrations/20261201_quest_002_seed_packages.sql");

const q = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => (v === null || v === undefined ? "null" : `${q(JSON.stringify(v))}::jsonb`);

const lines = [
  "-- ================================================================",
  "-- Salamdeha Quest — 002: isi bank soal (DIBUAT OTOMATIS oleh scripts/build-seed.mjs)",
  "-- Jangan edit manual; ubah src/content/packages/*.json lalu jalankan ulang skripnya.",
  "-- Idempotent (upsert). Jalankan SETELAH 001. Ditutup SELECT ringkasan.",
  "-- Status paket 'published' agar ruang ujian bisa dibuka untuk uji coba;",
  "-- review_status tetap menandai bahwa soal masih draf dan wajib diperiksa guru.",
  "-- ================================================================",
  "",
];

const ids = [];
for (const file of fs.readdirSync(pkgDir).filter((f) => f.endsWith(".json")).sort()) {
  const p = JSON.parse(fs.readFileSync(path.join(pkgDir, file), "utf8"));
  ids.push(p.package_id);
  lines.push(`-- ${p.title} Kelas ${p.grade} (${file})`);
  lines.push(
    `insert into public.quest_packages (id, title, grade, subject, subject_label, duration_minutes, levels, scoring_config, status, review_status, updated_at)
values (${q(p.package_id)}, ${q(p.title)}, ${p.grade}, ${q(p.subject)}, ${q(p.subject_label)}, ${p.duration_minutes}, ${j(p.levels)}, ${j(p.scoring_config)}, 'published', ${q(p.review_status)}, now())
on conflict (id) do update set title = excluded.title, grade = excluded.grade, subject = excluded.subject, subject_label = excluded.subject_label,
  duration_minutes = excluded.duration_minutes, levels = excluded.levels, scoring_config = excluded.scoring_config,
  review_status = excluded.review_status, updated_at = now();`,
  );
  p.questions.forEach((qq, i) => {
    const key = keys[qq.id];
    if (!key) throw new Error(`Kunci jawaban ${qq.id} tidak ada`);
    lines.push(
      `insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values (${q(qq.id)}, ${q(p.package_id)}, ${q(qq.level)}, ${i}, ${q(qq.competency)}, ${q(qq.question_type)}, ${q(qq.question_text)}, ${j(qq.stimulus)}, ${j(qq.options)})
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;`,
    );
    lines.push(
      `insert into public.quest_answer_keys (question_id, correct) values (${q(qq.id)}, ${j(key.correct)})
on conflict (question_id) do update set correct = excluded.correct;`,
    );
  });
  lines.push("");
}

lines.push(
  `select p.id as paket, p.status, count(distinct q.id) as soal, count(distinct k.question_id) as kunci,
       count(distinct q.id) filter (where q.level = 'mudah') as mudah,
       count(distinct q.id) filter (where q.level = 'menengah') as menengah,
       count(distinct q.id) filter (where q.level = 'hots') as hots
from public.quest_packages p
left join public.quest_questions q on q.package_id = p.id
left join public.quest_answer_keys k on k.question_id = q.id
where p.id in (${ids.map(q).join(", ")})
group by p.id, p.status order by p.id;`,
);

fs.writeFileSync(out, lines.join("\n") + "\n");
console.log(`Ditulis: ${path.relative(root, out)} (${ids.length} paket)`);
