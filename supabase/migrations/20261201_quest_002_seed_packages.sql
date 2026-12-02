-- ================================================================
-- Salamdeha Quest — isi bank soal contoh
-- DIBUAT OTOMATIS oleh scripts/build-seed.mjs — jangan edit manual; ubah file JSON-nya.
-- Idempotent (upsert). Jalankan SETELAH migration 001. Ditutup SELECT ringkasan.
-- ================================================================

-- UAS Fiqih Kelas 4 (k4-fiqih.json) — 11 soal
insert into public.quest_packages (id, title, grade, subject, subject_label, duration_minutes, levels, scoring_config, status, review_status, updated_at)
values ('k4-fiqih', 'UAS Fiqih', 4, 'fiqih', 'Fiqih', 60, '[{"level":"mudah","quest":"village-hariraya"},{"level":"menengah","quest":"forest-buah"},{"level":"hots","quest":"valley-hikmah"}]'::jsonb, '{"weights":{"mudah":40,"menengah":30,"hots":20,"proses":10}}'::jsonb, 'published', 'draf — wajib diperiksa guru Fiqih sebelum dipakai', now())
on conflict (id) do update set title = excluded.title, grade = excluded.grade, subject = excluded.subject, subject_label = excluded.subject_label,
  duration_minutes = excluded.duration_minutes, levels = excluded.levels, scoring_config = excluded.scoring_config,
  review_status = excluded.review_status, updated_at = now();
delete from public.quest_questions where package_id = 'k4-fiqih' and id not in ('fq4-m1', 'fq4-m2', 'fq4-m3', 'fq4-m4', 'fq4-n1', 'fq4-n2', 'fq4-n3', 'fq4-n4', 'fq4-h1', 'fq4-h2', 'fq4-h3')
  and not exists (select 1 from public.quest_answers a where a.question_id = quest_questions.id);
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-m1', 'k4-fiqih', 'mudah', 0, 'Mengenal waktu membayar zakat fitrah', 'single_choice', 'Zakat fitrah dibayarkan paling lambat sebelum ...', null, '[{"value":"A","label":"Shalat Idul Fitri"},{"value":"B","label":"Shalat Tarawih pertama"},{"value":"C","label":"Hari raya Idul Adha"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-m1', '"A"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-m2', 'k4-fiqih', 'mudah', 1, 'Mengenal ukuran zakat fitrah', 'single_choice', 'Di Indonesia, besar zakat fitrah untuk satu orang kurang lebih ...', null, '[{"value":"A","label":"0,5 kg beras"},{"value":"B","label":"2,5 kg beras"},{"value":"C","label":"10 kg beras"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-m2', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-m3', 'k4-fiqih', 'mudah', 2, 'Mengenal benda yang dikeluarkan untuk zakat fitrah', 'image_choice', 'Benda mana yang biasa dikeluarkan untuk zakat fitrah di Indonesia?', null, '[{"value":"A","label":"Bola","image":"item-ball"},{"value":"B","label":"Baju","image":"item-shirt"},{"value":"C","label":"Beras","image":"item-rice"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-m3', '"C"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-m4', 'k4-fiqih', 'mudah', 3, 'Memahami waktu berinfak', 'true_false', 'Infak boleh diberikan kapan saja, tidak hanya di bulan Ramadhan.', null, '[{"value":"true","label":"Benar"},{"value":"false","label":"Salah"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-m4', '"true"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-n1', 'k4-fiqih', 'menengah', 4, 'Menghitung zakat fitrah keluarga', 'single_choice', 'Keluarga Pak Ahmad terdiri dari 4 orang. Jika zakat fitrah 2,5 kg beras per orang, berapa beras yang harus dikeluarkan?', null, '[{"value":"A","label":"6,5 kg"},{"value":"B","label":"8 kg"},{"value":"C","label":"10 kg"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-n1', '"C"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-n2', 'k4-fiqih', 'menengah', 5, 'Menentukan penerima zakat fitrah', 'single_choice', 'Dari orang-orang berikut, siapa yang berhak menerima zakat fitrah?', null, '[{"value":"A","label":"Fakir miskin di kampung"},{"value":"B","label":"Tetangga yang kaya"},{"value":"C","label":"Teman sekelas yang berkecukupan"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-n2', '"A"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-n3', 'k4-fiqih', 'menengah', 6, 'Menerapkan adab bersedekah', 'single_choice', 'Ali punya uang jajan Rp10.000 dan ingin bersedekah. Sikap yang paling tepat adalah ...', null, '[{"value":"A","label":"Menyisihkan sebagian dengan ikhlas"},{"value":"B","label":"Menunggu sampai uangnya habis"},{"value":"C","label":"Bersedekah agar dipuji teman"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-n3', '"A"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-n4', 'k4-fiqih', 'menengah', 7, 'Mengurutkan langkah membayar zakat fitrah', 'ordering', 'Urutkan langkah membayar zakat fitrah berikut!', null, '[{"value":"A","label":"Menakar beras sesuai jumlah anggota keluarga"},{"value":"B","label":"Berniat, lalu menyerahkan beras kepada amil"},{"value":"C","label":"Amil membagikan beras kepada fakir miskin"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-n4', '["A","B","C"]'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-h1', 'k4-fiqih', 'hots', 8, 'Memutuskan tindakan terkait batas waktu zakat fitrah', 'single_choice', 'Apa yang sebaiknya dilakukan Pak Rudi?', '{"title":"Malam Takbiran","text":"Malam takbiran, Pak Rudi baru ingat belum membayar zakat fitrah. Shalat Idul Fitri akan dimulai besok pukul 06.30."}'::jsonb, '[{"value":"A","label":"Segera membayar sebelum shalat Idul Fitri dimulai"},{"value":"B","label":"Membayar minggu depan saja"},{"value":"C","label":"Tidak perlu membayar karena Ramadhan sudah berakhir"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-h1', '"A"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-h2', 'k4-fiqih', 'hots', 9, 'Mengidentifikasi bentuk-bentuk sedekah', 'multiple_choice', 'Manakah yang termasuk sedekah? Pilih SEMUA jawaban yang benar.', '{"title":"Sedekah Tidak Selalu Uang","text":"Rasulullah ﷺ mengajarkan bahwa banyak perbuatan baik bernilai sedekah, bukan hanya memberi uang."}'::jsonb, '[{"value":"A","label":"Tersenyum kepada teman"},{"value":"B","label":"Menyingkirkan duri dari jalan"},{"value":"C","label":"Memberi makanan kepada tetangga yang lapar"},{"value":"D","label":"Memberi sambil mengungkit-ungkitnya di depan orang banyak"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-h2', '["A","B","C"]'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('fq4-h3', 'k4-fiqih', 'hots', 10, 'Menilai keikhlasan dalam berinfak', 'single_choice', 'Menurut ajaran Islam, pernyataan mana yang paling tepat?', '{"title":"Kotak Infak Masjid","text":"Rina memasukkan Rp2.000 ke kotak infak diam-diam karena ikhlas. Doni memasukkan Rp20.000 sambil berteriak agar semua orang melihat."}'::jsonb, '[{"value":"A","label":"Doni lebih baik karena uangnya lebih banyak"},{"value":"B","label":"Infak Rina bernilai baik karena ikhlas; Allah menilai niat, bukan jumlahnya"},{"value":"C","label":"Keduanya sama saja karena sama-sama memberi"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('fq4-h3', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;

-- UAS IPAS Kelas 4 (k4-ipas.json) — 11 soal
insert into public.quest_packages (id, title, grade, subject, subject_label, duration_minutes, levels, scoring_config, status, review_status, updated_at)
values ('k4-ipas', 'UAS IPAS', 4, 'ipas', 'IPAS', 60, '[{"level":"mudah","quest":"village-river"},{"level":"menengah","quest":"forest-layu"},{"level":"hots","quest":"valley-hikmah"}]'::jsonb, '{"weights":{"mudah":40,"menengah":30,"hots":20,"proses":10}}'::jsonb, 'published', 'draf — wajib diperiksa guru IPAS sebelum dipakai', now())
on conflict (id) do update set title = excluded.title, grade = excluded.grade, subject = excluded.subject, subject_label = excluded.subject_label,
  duration_minutes = excluded.duration_minutes, levels = excluded.levels, scoring_config = excluded.scoring_config,
  review_status = excluded.review_status, updated_at = now();
delete from public.quest_questions where package_id = 'k4-ipas' and id not in ('ip4-m1', 'ip4-m2', 'ip4-m3', 'ip4-m4', 'ip4-n1', 'ip4-n2', 'ip4-n3', 'ip4-n4', 'ip4-h1', 'ip4-h2', 'ip4-h3')
  and not exists (select 1 from public.quest_answers a where a.question_id = quest_questions.id);
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-m1', 'k4-ipas', 'mudah', 0, 'Mengenal bagian tumbuhan dan fungsinya', 'image_choice', 'Bagian tumbuhan mana yang menyerap air dari dalam tanah?', null, '[{"value":"A","label":"Bunga","image":"part-flower"},{"value":"B","label":"Daun","image":"part-leaf"},{"value":"C","label":"Akar","image":"part-root"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-m1', '"C"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-m2', 'k4-ipas', 'mudah', 1, 'Mengenal fotosintesis', 'single_choice', 'Proses tumbuhan membuat makanannya sendiri dengan bantuan cahaya matahari disebut ...', null, '[{"value":"A","label":"Penyerbukan"},{"value":"B","label":"Fotosintesis"},{"value":"C","label":"Penguapan"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-m2', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-m3', 'k4-ipas', 'mudah', 2, 'Mengenal perubahan wujud benda', 'true_false', 'Es batu yang mencair berubah wujud dari padat menjadi cair.', null, '[{"value":"true","label":"Benar"},{"value":"false","label":"Salah"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-m3', '"true"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-m4', 'k4-ipas', 'mudah', 3, 'Mengenal benda berwujud gas', 'single_choice', 'Manakah contoh benda berwujud gas?', null, '[{"value":"A","label":"Batu"},{"value":"B","label":"Udara di dalam balon"},{"value":"C","label":"Air minum"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-m4', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-n1', 'k4-ipas', 'menengah', 4, 'Menjelaskan peristiwa menguap', 'single_choice', 'Air di dalam panci yang dipanaskan lama-lama berkurang. Peristiwa ini disebut ...', null, '[{"value":"A","label":"Menguap"},{"value":"B","label":"Membeku"},{"value":"C","label":"Mengembun"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-n1', '"A"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-n2', 'k4-ipas', 'menengah', 5, 'Menghubungkan cahaya dengan kebutuhan tumbuhan', 'single_choice', 'Tanaman yang disimpan di kamar gelap selama seminggu menjadi pucat dan layu. Penyebab utamanya adalah ...', null, '[{"value":"A","label":"Kekurangan cahaya matahari untuk fotosintesis"},{"value":"B","label":"Terlalu banyak udara"},{"value":"C","label":"Potnya kurang berwarna"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-n2', '"A"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-n3', 'k4-ipas', 'menengah', 6, 'Mengurutkan perubahan wujud air', 'ordering', 'Es batu dipanaskan terus-menerus. Urutkan wujud air yang terjadi!', null, '[{"value":"A","label":"Es batu (padat)"},{"value":"B","label":"Air (cair)"},{"value":"C","label":"Uap air (gas)"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-n3', '["A","B","C"]'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-n4', 'k4-ipas', 'menengah', 7, 'Mengenal perubahan bentuk energi', 'single_choice', 'Panel surya mengubah energi cahaya matahari menjadi energi ...', null, '[{"value":"A","label":"Bunyi"},{"value":"B","label":"Listrik"},{"value":"C","label":"Gerak"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-n4', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-h1', 'k4-ipas', 'hots', 8, 'Menyimpulkan hasil percobaan pertumbuhan tanaman', 'single_choice', 'Kesimpulan yang paling tepat dari percobaan ini adalah ...', '{"title":"Percobaan Kacang Hijau","text":"Dua tanaman kacang hijau sama-sama disiram setiap hari. Tanaman A diletakkan di tempat terang, tanaman B di tempat gelap.","table":[["Setelah 7 hari","Tanaman A (terang)","Tanaman B (gelap)"],["Warna daun","Hijau segar","Pucat kekuningan"],["Batang","Kokoh","Tinggi, kurus, lemah"]]}'::jsonb, '[{"value":"A","label":"Tumbuhan tidak membutuhkan air"},{"value":"B","label":"Cahaya memengaruhi warna daun dan kekuatan batang tumbuhan"},{"value":"C","label":"Tumbuhan di tempat gelap tumbuh lebih sehat"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-h1', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-h2', 'k4-ipas', 'hots', 9, 'Menerapkan cara menghemat energi listrik', 'multiple_choice', 'Cara mana yang tepat untuk menghemat listrik? Pilih SEMUA jawaban yang benar.', '{"title":"Tagihan Listrik Naik","text":"Tagihan listrik keluarga Salma bulan ini naik. Keluarga Salma ingin lebih hemat energi."}'::jsonb, '[{"value":"A","label":"Mematikan lampu pada siang hari"},{"value":"B","label":"Mencabut pengisi daya setelah baterai penuh"},{"value":"C","label":"Menyalakan televisi walaupun tidak ditonton"},{"value":"D","label":"Membuka jendela agar cahaya matahari masuk"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-h2', '["A","B","D"]'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;
insert into public.quest_questions (id, package_id, level, order_index, competency, question_type, question_text, stimulus, options)
values ('ip4-h3', 'k4-ipas', 'hots', 10, 'Menganalisis faktor yang mempercepat penguapan', 'single_choice', 'Tempat mana yang paling tepat dan apa alasannya?', '{"title":"Menjemur Baju","text":"Andi ingin bajunya cepat kering. Ia punya tiga pilihan tempat: (1) di teras teduh tanpa angin, (2) di halaman yang terkena matahari dan berangin, (3) di dalam lemari."}'::jsonb, '[{"value":"A","label":"Teras teduh, karena baju tidak pudar"},{"value":"B","label":"Halaman, karena panas matahari dan angin mempercepat penguapan"},{"value":"C","label":"Lemari, karena baju tetap bersih"}]'::jsonb)
on conflict (id) do update set package_id = excluded.package_id, level = excluded.level, order_index = excluded.order_index, competency = excluded.competency,
  question_type = excluded.question_type, question_text = excluded.question_text, stimulus = excluded.stimulus, options = excluded.options;
insert into public.quest_answer_keys (question_id, correct) values ('ip4-h3', '"B"'::jsonb)
on conflict (question_id) do update set correct = excluded.correct;

select p.id as paket, p.grade as kelas, p.status, count(distinct q.id) as soal, count(distinct k.question_id) as kunci,
       count(distinct q.id) filter (where q.level = 'mudah') as mudah,
       count(distinct q.id) filter (where q.level = 'menengah') as menengah,
       count(distinct q.id) filter (where q.level = 'hots') as hots
from public.quest_packages p
left join public.quest_questions q on q.package_id = p.id
left join public.quest_answer_keys k on k.question_id = q.id
where p.id in ('k4-fiqih', 'k4-ipas')
group by p.id, p.grade, p.status order by p.id;
