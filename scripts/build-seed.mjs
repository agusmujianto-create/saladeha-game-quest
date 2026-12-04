// Membuat SQL seed bank soal dari paket JSON.
//   node scripts/build-seed.mjs          → paket contoh (src/content/packages + dev-keys)
//                                          ke supabase/migrations/20261201_quest_002_seed_packages.sql (ikut repo)
//   node scripts/build-seed.mjs private  → soal UJIAN ASLI (src/content/private, git-ignored)
//                                          ke supabase/private/<tanggal>_quest_seed_private.sql (git-ignored)
// Idempotent (upsert). Jalankan SETELAH migration 001.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const isPrivate = process.argv[2] === "private";

const pkgDir = path.join(root, isPrivate ? "src/content/private/packages" : "src/content/packages");
const keyFile = path.join(root, isPrivate ? "src/content/private/keys.json" : "src/content/dev-keys/dev-keys.json");
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const out = isPrivate
  ? path.join(root, `supabase/private/${stamp}_quest_seed_private.sql`)
  : path.join(root, "supabase/migrations/20261201_quest_002_seed_packages.sql");

if (!fs.existsSync(pkgDir)) throw new Error(`Folder paket tidak ada: ${pkgDir}`);
const keys = JSON.parse(fs.readFileSync(keyFile, "utf8")).keys;

const q = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => (v === null || v === undefined ? "null" : `${q(JSON.stringify(v))}::jsonb`);

const lines = [
  "-- ================================================================",
  `-- Salamdeha Quest — isi bank soal ${isPrivate ? "UJIAN ASLI (RAHASIA: berisi kunci jawaban, jangan dibagikan)" : "contoh"}`,
  "-- DIBUAT OTOMATIS oleh scripts/build-seed.mjs — jangan edit manual; ubah file JSON-nya.",
  "-- Idempotent (upsert). Jalankan SETELAH migration 001. Ditutup SELECT ringkasan.",
  "-- ================================================================",
  "",
];

const ids = [];
for (const file of fs.readdirSync(pkgDir).filter((f) => f.endsWith(".json")).sort()) {
  const p = JSON.parse(fs.readFileSync(path.join(pkgDir, file), "utf8"));
  ids.push(p.package_id);
  lines.push(`-- ${p.title} Kelas ${p.grade} (${file}) — ${p.questions.length} soal`);
  lines.push(
    `insert into public.quest_packages (id, title, grade, subject, subject_label, duration_minutes, levels, scoring_config, status, review_status, updated_at)
values (${q(p.package_id)}, ${q(p.title)}, ${p.grade}, ${q(p.subject)}, ${q(p.subject_label)}, ${p.duration_minutes}, ${j(p.levels)}, ${j(p.scoring_config)}, ${q(p.status ?? 'published')}, ${q(p.review_status)}, now())
on conflict (id) do update set title = excluded.title, grade = excluded.grade, subject = excluded.subject, subject_label = excluded.subject_label,
  duration_minutes = excluded.duration_minutes, levels = excluded.levels, scoring_config = excluded.scoring_config,
  status = excluded.status, review_status = excluded.review_status, updated_at = now();`,
  );
  // Soal yang dihapus dari JSON ikut dihapus dari paket (selama belum pernah dijawab).
  lines.push(
    `delete from public.quest_questions where package_id = ${q(p.package_id)} and id not in (${p.questions.map((x) => q(x.id)).join(", ")})
  and not exists (select 1 from public.quest_answers a where a.question_id = quest_questions.id);`,
  );
  p.questions.forEach((qq, i) => {
    const key = keys[qq.id];
    if (!key) throw new Error(`Kunci jawaban ${qq.id} tidak ada`);
    const values = qq.options.map((o) => o.value);
    for (const v of Array.isArray(key.correct) ? key.correct : [key.correct]) {
      if (!values.includes(v)) throw new Error(`Kunci ${qq.id} = ${v} bukan salah satu pilihan`);
    }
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
  `select p.id as paket, p.grade as kelas, p.status, count(distinct q.id) as soal, count(distinct k.question_id) as kunci,
       count(distinct q.id) filter (where q.level = 'mudah') as mudah,
       count(distinct q.id) filter (where q.level = 'menengah') as menengah,
       count(distinct q.id) filter (where q.level = 'hots') as hots
from public.quest_packages p
left join public.quest_questions q on q.package_id = p.id
left join public.quest_answer_keys k on k.question_id = q.id
where p.id in (${ids.map(q).join(", ")})
group by p.id, p.grade, p.status order by p.id;`,
);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join("\n") + "\n");
console.log(`Ditulis: ${path.relative(root, out)} (${ids.length} paket: ${ids.join(", ")})`);
