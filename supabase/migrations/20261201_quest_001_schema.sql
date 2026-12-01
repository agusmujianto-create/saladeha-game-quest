-- ================================================================
-- Salamdeha Quest — 001: skema ujian game (bank soal, ruang ujian, sesi, jawaban)
--
-- Konteks (audit DB nyata, 1 Des 2026):
--   * Siswa SD TIDAK punya akun login (siswa_user_id hanya terisi untuk 7 siswa SMP).
--     Maka siswa masuk lewat: KODE RUANG (dibuka guru) + pilih nama + PIN 4 digit.
--     Semua akses siswa lewat fungsi SECURITY DEFINER bertoken; siswa tidak pernah
--     membaca tabel secara langsung.
--   * Identitas siswa = public.students(id); kelas = public.classes(id) per tahun ajaran.
--   * Belum ada tabel quest_* / exam_* / game_* → tidak ada bentrok nama.
--
-- Keamanan:
--   * RLS aktif di semua tabel. Tidak ada policy untuk anon → anon hanya bisa
--     memanggil fungsi quest_room_lookup / quest_join / quest_resume /
--     quest_submit_answer / quest_save_progress / quest_finalize.
--   * Kunci jawaban (quest_answer_keys) tidak pernah dikirim ke browser siswa;
--     hanya dipakai quest_finalize. Penilaian dihitung server.
--   * Token sesi disimpan sebagai hash SHA-256. PIN disimpan sebagai hash; 5x salah
--     → dikunci 10 menit.
--   * Guru hanya melihat hasil kelas yang menjadi tugasnya (teachers.assignments
--     atau wali kelas); admin/super_admin/yayasan melihat semua.
--
-- Cara pakai: jalankan SELURUH berkas ini di Supabase SQL Editor. Idempotent —
-- aman diulang. Sengaja TANPA BEGIN/COMMIT (lihat catatan repo: transaksi yang
-- gagal senyap tidak bisa dibedakan dari "belum dijalankan"). Berkas ditutup
-- SELECT ringkasan; salin tabel hasilnya.
--
-- Rollback (bila perlu, menghapus SEMUA data ujian game):
--   drop table if exists public.quest_answers, public.quest_sessions,
--     public.quest_join_attempts, public.quest_student_pins, public.quest_rooms,
--     public.quest_answer_keys, public.quest_questions, public.quest_packages cascade;
-- ================================================================


-- 1. Paket ujian (satu kelas × satu mapel, berisi 3 level) -----------------------
create table if not exists public.quest_packages (
  id text primary key,
  title text not null,
  grade smallint not null check (grade between 1 and 6),
  subject text not null,
  subject_label text not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  -- [{ "level": "mudah", "quest": "village-hariraya" }, ...]  (misi = konten game)
  levels jsonb not null,
  -- { "weights": { "mudah": 40, "menengah": 30, "hots": 20, "proses": 10 } }
  scoring_config jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  review_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Soal (TANPA kunci jawaban) ---------------------------------------------------
create table if not exists public.quest_questions (
  id text primary key,
  package_id text not null references public.quest_packages(id) on delete cascade,
  level text not null check (level in ('mudah', 'menengah', 'hots')),
  order_index integer not null default 0,
  competency text,
  question_type text not null check (question_type in ('single_choice', 'multiple_choice', 'true_false', 'ordering', 'image_choice')),
  question_text text not null,
  stimulus jsonb,
  options jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists idx_quest_questions_package on public.quest_questions(package_id, level, order_index);

-- 3. Kunci jawaban (terpisah, tidak pernah dikirim ke siswa) -----------------------
create table if not exists public.quest_answer_keys (
  question_id text primary key references public.quest_questions(id) on delete cascade,
  -- "A" | "true" | ["A","B","C"] (urutan benar untuk ordering; himpunan untuk multiple_choice)
  correct jsonb not null
);

-- 4. Ruang ujian: dibuka guru untuk satu kelas & satu paket -----------------------
create table if not exists public.quest_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  package_id text not null references public.quest_packages(id),
  class_id uuid not null references public.classes(id),
  require_pin boolean not null default true,
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index if not exists idx_quest_rooms_class on public.quest_rooms(class_id);

-- 5. PIN siswa (hash) + percobaan gagal ------------------------------------------
create table if not exists public.quest_student_pins (
  student_id uuid primary key references public.students(id) on delete cascade,
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.quest_join_attempts (
  room_id uuid not null references public.quest_rooms(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  failures integer not null default 0,
  locked_until timestamptz,
  primary key (room_id, student_id)
);

-- 6. Sesi ujian: satu per siswa per ruang -----------------------------------------
create table if not exists public.quest_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.quest_rooms(id),
  package_id text not null references public.quest_packages(id),
  student_id uuid not null references public.students(id),
  token_hash text,
  status text not null default 'in_progress' check (status in ('in_progress', 'graded', 'invalidated')),
  -- urutan soal & urutan opsi soal mengurutkan yang disajikan (ditetapkan saat mulai)
  question_order jsonb not null default '[]',
  -- progres permainan per level (tidak memengaruhi nilai)
  progress jsonb not null default '{}',
  score numeric(6, 2) check (score is null or (score >= 0 and score <= 100)),
  result jsonb,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (room_id, student_id)
);
create index if not exists idx_quest_sessions_token on public.quest_sessions(token_hash);
create index if not exists idx_quest_sessions_student on public.quest_sessions(student_id);

-- 7. Jawaban: satu per soal per sesi, terkunci setelah tersimpan --------------------
create table if not exists public.quest_answers (
  session_id uuid not null references public.quest_sessions(id) on delete cascade,
  question_id text not null references public.quest_questions(id),
  answer jsonb not null,
  idempotency_key text not null,
  is_correct boolean,
  answered_at timestamptz not null default now(),
  primary key (session_id, question_id)
);


-- 8. RLS --------------------------------------------------------------------------
alter table public.quest_packages enable row level security;
alter table public.quest_questions enable row level security;
alter table public.quest_answer_keys enable row level security;
alter table public.quest_rooms enable row level security;
alter table public.quest_student_pins enable row level security;
alter table public.quest_join_attempts enable row level security;
alter table public.quest_sessions enable row level security;
alter table public.quest_answers enable row level security;

-- Helper: peran pemanggil (pola EXISTS(user_roles) seperti migration 20261106).
create or replace function public.quest_has_any_role(p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role::text = any (p_roles));
$$;

-- Helper: apakah pemanggil boleh melihat kelas ini (admin/yayasan semua; guru sesuai tugas).
create or replace function public.quest_staff_can_see_class(p_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.quest_has_any_role(array['admin', 'super_admin', 'yayasan'])
      or exists (
        select 1
        from public.teachers t
        join public.classes c on c.id = p_class_id
        where t.user_id = auth.uid()
          and (c.homeroom_teacher_id = t.id
               or coalesce(t.assignments, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('kelas', c.name)))
      );
$$;

drop policy if exists "quest staff read packages" on public.quest_packages;
create policy "quest staff read packages" on public.quest_packages for select to authenticated
  using (public.quest_has_any_role(array['guru', 'admin', 'super_admin', 'yayasan']));
drop policy if exists "quest admin write packages" on public.quest_packages;
create policy "quest admin write packages" on public.quest_packages for all to authenticated
  using (public.quest_has_any_role(array['admin', 'super_admin']))
  with check (public.quest_has_any_role(array['admin', 'super_admin']));

drop policy if exists "quest staff read questions" on public.quest_questions;
create policy "quest staff read questions" on public.quest_questions for select to authenticated
  using (public.quest_has_any_role(array['guru', 'admin', 'super_admin', 'yayasan']));
drop policy if exists "quest admin write questions" on public.quest_questions;
create policy "quest admin write questions" on public.quest_questions for all to authenticated
  using (public.quest_has_any_role(array['admin', 'super_admin']))
  with check (public.quest_has_any_role(array['admin', 'super_admin']));

drop policy if exists "quest staff read keys" on public.quest_answer_keys;
create policy "quest staff read keys" on public.quest_answer_keys for select to authenticated
  using (public.quest_has_any_role(array['guru', 'admin', 'super_admin']));
drop policy if exists "quest admin write keys" on public.quest_answer_keys;
create policy "quest admin write keys" on public.quest_answer_keys for all to authenticated
  using (public.quest_has_any_role(array['admin', 'super_admin']))
  with check (public.quest_has_any_role(array['admin', 'super_admin']));

drop policy if exists "quest staff read rooms" on public.quest_rooms;
create policy "quest staff read rooms" on public.quest_rooms for select to authenticated
  using (public.quest_staff_can_see_class(class_id));

drop policy if exists "quest staff read sessions" on public.quest_sessions;
create policy "quest staff read sessions" on public.quest_sessions for select to authenticated
  using (exists (select 1 from public.quest_rooms r where r.id = room_id and public.quest_staff_can_see_class(r.class_id)));

drop policy if exists "quest staff read answers" on public.quest_answers;
create policy "quest staff read answers" on public.quest_answers for select to authenticated
  using (exists (
    select 1 from public.quest_sessions s join public.quest_rooms r on r.id = s.room_id
    where s.id = session_id and public.quest_staff_can_see_class(r.class_id)
  ));
-- quest_student_pins & quest_join_attempts: tanpa policy (hanya lewat fungsi).


-- 9. Fungsi internal -----------------------------------------------------------------
create or replace function public.quest__hash(p_text text)
returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_text, 'UTF8')), 'hex');
$$;

-- Boleh membuka ruang/PIN: staf login, service role, atau SQL Editor (postgres).
create or replace function public.quest__is_operator()
returns boolean language sql stable security definer set search_path = public as $$
  select public.quest_has_any_role(array['guru', 'admin', 'super_admin'])
      or coalesce(auth.role(), '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin');
$$;

create or replace function public.quest__session(p_token text)
returns public.quest_sessions language plpgsql stable security definer set search_path = public as $$
declare s public.quest_sessions;
begin
  select * into s from public.quest_sessions where token_hash = public.quest__hash(coalesce(p_token, '')) limit 1;
  if not found then raise exception 'QUEST_SESSION_INVALID' using errcode = 'P0001'; end if;
  return s;
end;
$$;

-- Benar/salah satu butir. Sama persis dengan isCorrect() di game (src/exam/scoring.ts).
create or replace function public.quest__is_correct(p_type text, p_answer jsonb, p_key jsonb)
returns boolean language sql immutable set search_path = public as $$
  select case
    when p_answer is null then false
    when p_type = 'ordering' then
      jsonb_typeof(p_answer -> 'selected') = 'array' and (p_answer -> 'selected') = p_key
    when p_type = 'multiple_choice' then
      jsonb_typeof(p_answer -> 'selected') = 'array'
      and (select coalesce(jsonb_agg(v order by v), '[]') from jsonb_array_elements_text(p_answer -> 'selected') v)
        = (select coalesce(jsonb_agg(v order by v), '[]') from jsonb_array_elements_text(p_key) v)
    else
      jsonb_typeof(p_answer -> 'selected') = 'string' and (p_answer ->> 'selected') = (p_key #>> '{}')
  end;
$$;

-- Daftar soal untuk sesi (urutan & opsi dari question_order), TANPA kunci.
create or replace function public.quest__session_questions(p_session public.quest_sessions)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'level', q.level, 'competency', q.competency,
           'question_type', q.question_type, 'question_text', q.question_text,
           'stimulus', q.stimulus, 'options', coalesce(o.value -> 'options', q.options)
         ) order by o.ordinality), '[]')
  from jsonb_array_elements(p_session.question_order) with ordinality o(value, ordinality)
  join public.quest_questions q on q.id = o.value ->> 'id';
$$;


-- Isi respons sesi untuk game (dipakai quest_join & quest_resume).
create or replace function public.quest__payload(p_session public.quest_sessions, p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'session_id', p_session.id, 'token', p_token, 'status', p_session.status,
    'package', jsonb_build_object('package_id', p.id, 'title', p.title, 'grade', p.grade, 'subject', p.subject,
                                  'subject_label', p.subject_label, 'duration_minutes', p.duration_minutes,
                                  'review_status', p.review_status, 'scoring_config', p.scoring_config, 'levels', p.levels),
    'student', (select jsonb_build_object('id', st.id, 'name', st.name) from public.students st where st.id = p_session.student_id),
    'questions', public.quest__session_questions(p_session),
    'saved_answers', coalesce((select jsonb_object_agg(a.question_id, a.answer) from public.quest_answers a where a.session_id = p_session.id), '{}'),
    'progress', p_session.progress,
    'result', p_session.result,
    'closes_at', (select r.closes_at from public.quest_rooms r where r.id = p_session.room_id)
  )
  from public.quest_packages p where p.id = p_session.package_id;
$$;


-- 10. Fungsi untuk siswa (anon) ------------------------------------------------------

-- Cek kode ruang → nama paket, kelas, daftar nama siswa untuk dipilih.
create or replace function public.quest_room_lookup(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.quest_rooms; v jsonb;
begin
  select * into r from public.quest_rooms where code = upper(trim(p_code));
  if not found or r.status <> 'open' or now() < r.opens_at or now() > r.closes_at then
    raise exception 'QUEST_ROOM_CLOSED' using errcode = 'P0001';
  end if;
  select jsonb_build_object(
    'room_id', r.id, 'require_pin', r.require_pin, 'closes_at', r.closes_at,
    'package', (select jsonb_build_object('id', p.id, 'title', p.title, 'grade', p.grade, 'subject_label', p.subject_label)
                from public.quest_packages p where p.id = r.package_id),
    'class_name', (select c.name from public.classes c where c.id = r.class_id),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name)
      from public.enrollments e join public.students s on s.id = e.student_id
      where e.class_id = r.class_id and e.status = 'active' and coalesce(s.active, true)
    ), '[]')
  ) into v;
  return v;
end;
$$;

-- Masuk / lanjutkan sesi. Mengeluarkan token baru (token lama tidak berlaku lagi).
create or replace function public.quest_join(p_code text, p_student_id uuid, p_pin text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  r public.quest_rooms; p public.quest_packages; s public.quest_sessions;
  a public.quest_join_attempts; v_token text; v_order jsonb; v_pin_hash text;
begin
  select * into r from public.quest_rooms where code = upper(trim(p_code));
  if not found or r.status <> 'open' or now() < r.opens_at or now() > r.closes_at then
    raise exception 'QUEST_ROOM_CLOSED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.enrollments e where e.class_id = r.class_id and e.student_id = p_student_id and e.status = 'active') then
    raise exception 'QUEST_NOT_IN_CLASS' using errcode = 'P0001';
  end if;

  if r.require_pin then
    select * into a from public.quest_join_attempts where room_id = r.id and student_id = p_student_id;
    if found and a.locked_until is not null and a.locked_until > now() then
      raise exception 'QUEST_PIN_LOCKED' using errcode = 'P0001';
    end if;
    select pin_hash into v_pin_hash from public.quest_student_pins where student_id = p_student_id;
    if v_pin_hash is null or v_pin_hash <> public.quest__hash(p_student_id::text || ':' || coalesce(p_pin, '')) then
      insert into public.quest_join_attempts as t (room_id, student_id, failures) values (r.id, p_student_id, 1)
      on conflict (room_id, student_id) do update
        set failures = t.failures + 1,
            locked_until = case when t.failures + 1 >= 5 then now() + interval '10 minutes' else null end;
      raise exception 'QUEST_PIN_WRONG' using errcode = 'P0001';
    end if;
    delete from public.quest_join_attempts where room_id = r.id and student_id = p_student_id;
  end if;

  select * into p from public.quest_packages where id = r.package_id;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  select * into s from public.quest_sessions where room_id = r.id and student_id = p_student_id;
  if not found then
    -- Urutan soal: level mudah → menengah → hots, lalu order_index.
    -- Opsi soal mengurutkan diacak sekali, dan tidak pernah sama dengan urutan benar.
    select jsonb_agg(
             case when q.question_type = 'ordering' then
               jsonb_build_object('id', q.id, 'options', (
                 select case when jsonb_agg(x.o order by x.rnd) = q.options
                             then (q.options -> -1) || (q.options - (jsonb_array_length(q.options) - 1))
                             else jsonb_agg(x.o order by x.rnd) end
                 from (select o, random() as rnd from jsonb_array_elements(q.options) o) x))
             else jsonb_build_object('id', q.id) end
             order by array_position(array['mudah', 'menengah', 'hots'], q.level), q.order_index, q.id)
      into v_order
    from public.quest_questions q where q.package_id = p.id;

    insert into public.quest_sessions (room_id, package_id, student_id, token_hash, question_order)
    values (r.id, p.id, p_student_id, public.quest__hash(v_token), coalesce(v_order, '[]'))
    returning * into s;
  else
    if s.status = 'invalidated' then raise exception 'QUEST_SESSION_INVALIDATED' using errcode = 'P0001'; end if;
    update public.quest_sessions set token_hash = public.quest__hash(v_token), last_seen_at = now()
    where id = s.id returning * into s;
  end if;

  return public.quest__payload(s, v_token);
end;
$$;

-- Lanjutkan sesi dengan token yang tersimpan di perangkat (setelah halaman dimuat ulang).
create or replace function public.quest_resume(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions;
begin
  s := public.quest__session(p_token);
  if s.status = 'invalidated' then raise exception 'QUEST_SESSION_INVALIDATED' using errcode = 'P0001'; end if;
  update public.quest_sessions set last_seen_at = now() where id = s.id returning * into s;
  return public.quest__payload(s, p_token);
end;
$$;

-- Simpan satu jawaban. Idempoten per idempotency_key; jawaban terkunci setelah tersimpan.
create or replace function public.quest_submit_answer(p_token text, p_question_id text, p_answer jsonb, p_idempotency_key text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions; r public.quest_rooms; existing public.quest_answers;
begin
  s := public.quest__session(p_token);
  if s.status <> 'in_progress' then raise exception 'QUEST_ALREADY_SUBMITTED' using errcode = 'P0001'; end if;
  select * into r from public.quest_rooms where id = s.room_id;
  if r.status <> 'open' or now() > r.closes_at + interval '5 minutes' then
    raise exception 'QUEST_ROOM_CLOSED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from jsonb_array_elements(s.question_order) o where o ->> 'id' = p_question_id) then
    raise exception 'QUEST_QUESTION_NOT_IN_PACKAGE' using errcode = 'P0001';
  end if;
  if p_answer is null or not (p_answer ? 'selected') then
    raise exception 'QUEST_ANSWER_INVALID' using errcode = 'P0001';
  end if;

  select * into existing from public.quest_answers where session_id = s.id and question_id = p_question_id;
  if found then
    if existing.idempotency_key = p_idempotency_key then return jsonb_build_object('saved', true); end if;
    raise exception 'QUEST_ANSWER_LOCKED' using errcode = 'P0001';
  end if;

  insert into public.quest_answers (session_id, question_id, answer, idempotency_key)
  values (s.id, p_question_id, p_answer, p_idempotency_key);
  update public.quest_sessions set last_seen_at = now() where id = s.id;
  return jsonb_build_object('saved', true);
end;
$$;

-- Simpan progres permainan (posisi misi per level). Tidak memengaruhi nilai.
create or replace function public.quest_save_progress(p_token text, p_progress jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions;
begin
  s := public.quest__session(p_token);
  if s.status <> 'in_progress' then return jsonb_build_object('saved', false); end if;
  if jsonb_typeof(p_progress) <> 'object' or length(p_progress::text) > 20000 then
    raise exception 'QUEST_PROGRESS_INVALID' using errcode = 'P0001';
  end if;
  update public.quest_sessions set progress = p_progress, last_seen_at = now() where id = s.id;
  return jsonb_build_object('saved', true);
end;
$$;

-- Kumpulkan & nilai. Rumus sama dengan scoreExam() di game:
--   persen per level (dibulatkan 2 desimal) × bobot level / Σ bobot level.
--   Komponen "proses" belum diukur → tidak ikut dihitung (process_measured=false).
create or replace function public.quest_finalize(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions; p public.quest_packages; v_result jsonb; v_score numeric;
begin
  s := public.quest__session(p_token);
  if s.status = 'graded' then return s.result; end if;
  if s.status <> 'in_progress' then raise exception 'QUEST_SESSION_INVALIDATED' using errcode = 'P0001'; end if;
  select * into p from public.quest_packages where id = s.package_id;

  -- tandai benar/salah setiap jawaban
  update public.quest_answers a
     set is_correct = public.quest__is_correct(q.question_type, a.answer, k.correct)
    from public.quest_questions q join public.quest_answer_keys k on k.question_id = q.id
   where a.session_id = s.id and q.id = a.question_id;

  with items as (
    select q.level,
           public.quest__is_correct(q.question_type, a.answer, k.correct) as ok,
           a.question_id is not null as answered
    from jsonb_array_elements(s.question_order) o
    join public.quest_questions q on q.id = o ->> 'id'
    join public.quest_answer_keys k on k.question_id = q.id
    left join public.quest_answers a on a.session_id = s.id and a.question_id = q.id
  ), per_level as (
    select level, count(*) filter (where ok) as correct, count(*) as total,
           round(count(*) filter (where ok) * 100.0 / count(*), 2) as percent,
           coalesce((p.scoring_config -> 'weights' ->> level)::numeric, 0) as weight
    from items group by level
  )
  select
    coalesce(round(sum(percent * weight) / nullif(sum(weight), 0), 2), 0),
    jsonb_build_object(
      'status', 'graded',
      'score', coalesce(round(sum(percent * weight) / nullif(sum(weight), 0), 2), 0),
      'breakdown', jsonb_agg(jsonb_build_object('level', level, 'correct', correct, 'total', total, 'percent', percent, 'weight', weight)
                             order by array_position(array['mudah', 'menengah', 'hots'], level)),
      'answered', (select count(*) from items where answered),
      'total', (select count(*) from items),
      'process_measured', false
    )
  into v_score, v_result
  from per_level;

  update public.quest_sessions
     set status = 'graded', score = v_score, result = v_result, submitted_at = now(), last_seen_at = now()
   where id = s.id;
  return v_result;
end;
$$;


-- 11. Fungsi untuk guru / operator ----------------------------------------------------

-- Buka ruang ujian untuk satu kelas. Mengembalikan kode 6 karakter untuk ditulis di papan.
create or replace function public.quest_open_room(p_package_id text, p_class_id uuid, p_minutes integer default 90, p_require_pin boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_code text; r public.quest_rooms;
begin
  if not public.quest__is_operator() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.quest_packages where id = p_package_id and status = 'published') then
    raise exception 'QUEST_PACKAGE_NOT_PUBLISHED' using errcode = 'P0001';
  end if;
  loop
    -- tanpa huruf/angka yang mirip (0/O, 1/I/L)
    v_code := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from public.quest_rooms where code = v_code);
  end loop;
  insert into public.quest_rooms (code, package_id, class_id, require_pin, closes_at, created_by)
  values (v_code, p_package_id, p_class_id, p_require_pin, now() + make_interval(mins => greatest(p_minutes, 10)), auth.uid())
  returning * into r;
  return jsonb_build_object('room_id', r.id, 'code', r.code, 'closes_at', r.closes_at);
end;
$$;

create or replace function public.quest_close_room(p_room_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.quest__is_operator() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  update public.quest_rooms set status = 'closed' where id = p_room_id;
end;
$$;

-- Buat PIN baru untuk semua siswa aktif satu kelas. Hasil (nama + PIN) hanya tampil sekali — cetak.
create or replace function public.quest_reset_pins(p_class_id uuid)
returns table (student_name text, pin text) language plpgsql volatile security definer set search_path = public as $$
declare rec record; v_pin text;
begin
  if not public.quest__is_operator() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  for rec in
    select s.id, s.name from public.enrollments e join public.students s on s.id = e.student_id
    where e.class_id = p_class_id and e.status = 'active' order by s.name
  loop
    v_pin := lpad(floor(random() * 10000)::int::text, 4, '0');
    insert into public.quest_student_pins (student_id, pin_hash, updated_at)
    values (rec.id, public.quest__hash(rec.id::text || ':' || v_pin), now())
    on conflict (student_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
    student_name := rec.name; pin := v_pin;
    return next;
  end loop;
end;
$$;


-- 12. Hak eksekusi -------------------------------------------------------------------
revoke all on function public.quest__hash(text) from public, anon, authenticated;
revoke all on function public.quest__is_operator() from public, anon, authenticated;
revoke all on function public.quest__session(text) from public, anon, authenticated;
revoke all on function public.quest__is_correct(text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.quest__session_questions(public.quest_sessions) from public, anon, authenticated;
revoke all on function public.quest__payload(public.quest_sessions, text) from public, anon, authenticated;
revoke all on function public.quest_has_any_role(text[]) from public, anon;
revoke all on function public.quest_staff_can_see_class(uuid) from public, anon;
grant execute on function public.quest_has_any_role(text[]) to authenticated;
grant execute on function public.quest_staff_can_see_class(uuid) to authenticated;

revoke all on function public.quest_room_lookup(text) from public;
revoke all on function public.quest_join(text, uuid, text) from public;
revoke all on function public.quest_submit_answer(text, text, jsonb, text) from public;
revoke all on function public.quest_save_progress(text, jsonb) from public;
revoke all on function public.quest_finalize(text) from public;
revoke all on function public.quest_resume(text) from public;
grant execute on function public.quest_room_lookup(text) to anon, authenticated;
grant execute on function public.quest_join(text, uuid, text) to anon, authenticated;
grant execute on function public.quest_submit_answer(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.quest_save_progress(text, jsonb) to anon, authenticated;
grant execute on function public.quest_finalize(text) to anon, authenticated;
grant execute on function public.quest_resume(text) to anon, authenticated;

revoke all on function public.quest_open_room(text, uuid, integer, boolean) from public, anon;
revoke all on function public.quest_close_room(uuid) from public, anon;
revoke all on function public.quest_reset_pins(uuid) from public, anon;
grant execute on function public.quest_open_room(text, uuid, integer, boolean) to authenticated, service_role;
grant execute on function public.quest_close_room(uuid) to authenticated, service_role;
grant execute on function public.quest_reset_pins(uuid) to authenticated, service_role;


-- 13. Ringkasan (salin tabel ini) ---------------------------------------------------
select 'tabel quest_*' as cek, count(*)::text as hasil
  from information_schema.tables where table_schema = 'public' and table_name like 'quest\_%'
union all
select 'tabel quest_* dengan RLS aktif', count(*)::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname like 'quest\_%' and c.relkind = 'r' and c.relrowsecurity
union all
select 'fungsi quest_*', count(*)::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like 'quest%'
union all
select 'policy quest_*', count(*)::text from pg_policies where schemaname = 'public' and tablename like 'quest\_%';
