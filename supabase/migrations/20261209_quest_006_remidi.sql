-- ================================================================
-- Salamdeha Quest 006 — remidi yang diatur guru
--
-- Remidi = ruang ujian khusus (quest_rooms.kind = 'remedial') untuk paket yang SAMA dengan
-- ujian aslinya, tetapi:
--   * hanya siswa yang dipilih guru (quest_room_students) yang melihat & bisa masuk;
--   * KKM, lama waktu, dan pesertanya diatur guru;
--   * urutan soal (di dalam tiap level) diacak untuk tiap siswa;
--   * nilainya dicatat SEBAGAI BARIS TERPISAH di sumatif_nilai (judul "Remidi …", remidi = true),
--     apa adanya; nilai ujian asli tidak diubah — guru yang memutuskan nilai mana dipakai di rapor.
-- Berlaku untuk semua kelas SD (1–6) lewat panel /admin (admin & guru kelas itu).
--
-- Fungsi baru:
--   quest_remedial_candidates(kelas, paket, kkm)  → daftar siswa + nilai asli + status remidi
--   quest_open_remedial(paket, kelas, menit, kkm, [siswa]) → buka ruang remidi
--   quest_room_invited_counts(kelas)              → jumlah peserta per ruang remidi
-- Fungsi yang diganti: quest_student_home, quest_join_room, quest_join, quest_room_lookup,
--   quest__open_session, sumatif__sync_quest.
--
-- Idempotent. Jalankan di Supabase SQL Editor.
-- ================================================================

-- 1. Skema ------------------------------------------------------------------------------
alter table public.quest_rooms add column if not exists kind text not null default 'regular';
alter table public.quest_rooms drop constraint if exists quest_rooms_kind_check;
alter table public.quest_rooms add constraint quest_rooms_kind_check check (kind in ('regular', 'remedial'));
alter table public.quest_rooms add column if not exists kkm numeric(5, 2);

create table if not exists public.quest_room_students (
  room_id uuid not null references public.quest_rooms(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, student_id)
);
alter table public.quest_room_students enable row level security;
revoke all on public.quest_room_students from anon, authenticated;
grant all on public.quest_room_students to service_role;

alter table public.sumatif_nilai add column if not exists remidi boolean not null default false;
comment on column public.sumatif_nilai.remidi is 'true = nilai remidi (baris terpisah dari nilai ujian asli).';

-- 2. Siapa boleh masuk ruang ini ------------------------------------------------------------
-- Ruang biasa: semua siswa kelasnya. Ruang remidi: hanya siswa yang dipilih guru.
create or replace function public.quest__room_allows(p_room_id uuid, p_student_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when (select kind from public.quest_rooms where id = p_room_id) = 'remedial'
      then exists (select 1 from public.quest_room_students where room_id = p_room_id and student_id = p_student_id)
    else true
  end;
$$;
revoke all on function public.quest__room_allows(uuid, uuid) from public, anon, authenticated;

-- 3. Daftar ujian siswa: ruang remidi hanya untuk peserta, berlabel "Remidi" ------------------
create or replace function public.quest_student_home(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_student uuid;
begin
  v_student := public.quest__student(p_token);
  return jsonb_build_object(
    'student', (select jsonb_build_object('id', s.id, 'name', s.name) from public.students s where s.id = v_student),
    'class_name', (select c.name from public.enrollments e join public.classes c on c.id = e.class_id
                   where e.student_id = v_student and e.status = 'active' order by e.enrolled_at desc nulls last limit 1),
    'exams', coalesce((
      select jsonb_agg(jsonb_build_object(
               'room_id', r.id, 'package_id', p.id,
               'title', case when r.kind = 'remedial' then 'Remidi ' || p.title else p.title end,
               'grade', p.grade, 'subject_label', p.subject_label,
               'closes_at', r.closes_at,
               'remedial', r.kind = 'remedial',
               'session_status', (select qs.status from public.quest_sessions qs where qs.room_id = r.id and qs.student_id = v_student)
             ) order by r.closes_at)
      from public.quest_rooms r
      join public.quest_packages p on p.id = r.package_id and p.status = 'published'
      join public.enrollments e on e.class_id = r.class_id and e.student_id = v_student and e.status = 'active'
      where r.status = 'open' and now() between r.opens_at and r.closes_at
        and public.quest__room_allows(r.id, v_student)
    ), '[]')
  );
end;
$$;

create or replace function public.quest_join_room(p_token text, p_room_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_student uuid; r public.quest_rooms;
begin
  v_student := public.quest__student(p_token);
  select * into r from public.quest_rooms where id = p_room_id;
  if not found or r.status <> 'open' or now() < r.opens_at or now() > r.closes_at then
    raise exception 'QUEST_ROOM_CLOSED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.quest_packages where id = r.package_id and status = 'published') then
    raise exception 'QUEST_ROOM_CLOSED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.enrollments e where e.class_id = r.class_id and e.student_id = v_student and e.status = 'active') then
    raise exception 'QUEST_NOT_IN_CLASS' using errcode = 'P0001';
  end if;
  if not public.quest__room_allows(r.id, v_student) then
    raise exception 'QUEST_NOT_IN_CLASS' using errcode = 'P0001';
  end if;
  return public.quest__open_session(r, v_student);
end;
$$;

-- Jalur lama (kode ruang + PIN): ruang remidi tetap hanya untuk pesertanya.
create or replace function public.quest_join(p_code text, p_student_id uuid, p_pin text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r public.quest_rooms; a public.quest_join_attempts; v_pin_hash text;
begin
  select * into r from public.quest_rooms where code = upper(trim(p_code));
  if not found or r.status <> 'open' or now() < r.opens_at or now() > r.closes_at then
    raise exception 'QUEST_ROOM_CLOSED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.enrollments e where e.class_id = r.class_id and e.student_id = p_student_id and e.status = 'active') then
    raise exception 'QUEST_NOT_IN_CLASS' using errcode = 'P0001';
  end if;
  if not public.quest__room_allows(r.id, p_student_id) then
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
  return public.quest__open_session(r, p_student_id);
end;
$$;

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
    'package', (select jsonb_build_object('id', p.id,
                       'title', case when r.kind = 'remedial' then 'Remidi ' || p.title else p.title end,
                       'grade', p.grade, 'subject_label', p.subject_label)
                from public.quest_packages p where p.id = r.package_id),
    'class_name', (select c.name from public.classes c where c.id = r.class_id),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name)
      from public.enrollments e join public.students s on s.id = e.student_id
      where e.class_id = r.class_id and e.status = 'active' and coalesce(s.active, true)
        and public.quest__room_allows(r.id, s.id)
    ), '[]')
  ) into v;
  return v;
end;
$$;

-- 4. Sesi: soal remidi diacak di dalam tiap level ------------------------------------------------
create or replace function public.quest__open_session(p_room public.quest_rooms, p_student_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions; v_token text; v_order jsonb;
begin
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  select * into s from public.quest_sessions where room_id = p_room.id and student_id = p_student_id;
  if not found then
    select jsonb_agg(
             case when q.question_type = 'ordering' then
               jsonb_build_object('id', q.id, 'options', (
                 select case when jsonb_agg(x.o order by x.rnd) = q.options
                             then (q.options -> -1) || (q.options - (jsonb_array_length(q.options) - 1))
                             else jsonb_agg(x.o order by x.rnd) end
                 from (select o, random() as rnd from jsonb_array_elements(q.options) o) x))
             else jsonb_build_object('id', q.id) end
             order by array_position(array['mudah', 'menengah', 'hots'], q.level),
                      case when p_room.kind = 'remedial' then random() else 0 end,
                      q.order_index, q.id)
      into v_order
    from public.quest_questions q where q.package_id = p_room.package_id;

    insert into public.quest_sessions (room_id, package_id, student_id, token_hash, question_order)
    values (p_room.id, p_room.package_id, p_student_id, public.quest__hash(v_token), coalesce(v_order, '[]'))
    returning * into s;
  else
    if s.status = 'invalidated' then raise exception 'QUEST_SESSION_INVALIDATED' using errcode = 'P0001'; end if;
    update public.quest_sessions set token_hash = public.quest__hash(v_token), last_seen_at = now()
    where id = s.id returning * into s;
  end if;
  return public.quest__payload(s, v_token);
end;
$$;
revoke all on function public.quest__open_session(public.quest_rooms, uuid) from public, anon, authenticated;

-- 5. Nilai remidi → baris sumatif terpisah ---------------------------------------------------------
create or replace function public.sumatif__sync_quest()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p  public.quest_packages;
  st public.students;
  ay public.academic_years;
  rm boolean;
  v_date date;
  v_sem smallint;
begin
  if NEW.status = 'invalidated' then
    perform set_config('sumatif.sync', '1', true);
    delete from public.sumatif_nilai where quest_session_id = NEW.id;
    perform set_config('sumatif.sync', '', true);
    return NEW;
  end if;
  if NEW.status <> 'graded' or NEW.score is null then
    return NEW;
  end if;

  select * into p from public.quest_packages where id = NEW.package_id;
  if p.mapel_kode is null then
    return NEW;  -- paket belum dipetakan ke mapel rapor
  end if;
  select * into st from public.students where id = NEW.student_id;
  select ay2.* into ay
    from public.quest_rooms r
    join public.classes c on c.id = r.class_id
    join public.academic_years ay2 on ay2.id = c.academic_year_id
   where r.id = NEW.room_id;
  select (kind = 'remedial') into rm from public.quest_rooms where id = NEW.room_id;

  v_date := (coalesce(NEW.submitted_at, now()) at time zone 'Asia/Jakarta')::date;
  perform set_config('sumatif.sync', '1', true);
  v_sem  := case when ay.semester_1_end is not null and v_date > ay.semester_1_end then 2 else 1 end;

  insert into public.sumatif_nilai as s
    (student_id, kelas, tahun_ajaran, semester, mapel_kode, jenis, judul, bentuk, sumber,
     nilai, rincian, tanggal, quest_session_id, remidi)
  values
    (NEW.student_id, coalesce(st.kelas, 'SD ' || p.grade), coalesce(ay.label, ''), v_sem,
     p.mapel_kode, p.jenis_sumatif, case when coalesce(rm, false) then 'Remidi ' || p.title else p.title end,
     'game', 'game', NEW.score, NEW.result -> 'breakdown', v_date, NEW.id, coalesce(rm, false))
  on conflict (quest_session_id) do update
    set nilai = EXCLUDED.nilai, rincian = EXCLUDED.rincian, tanggal = EXCLUDED.tanggal,
        mapel_kode = EXCLUDED.mapel_kode, jenis = EXCLUDED.jenis;
  perform set_config('sumatif.sync', '', true);
  return NEW;
end $$;
revoke all on function public.sumatif__sync_quest() from public, anon, authenticated;

-- 6. Fungsi guru -------------------------------------------------------------------------------------

-- Siswa kelas + nilai ujian aslinya (terbaik di ruang biasa kelas ini) + status remidi terakhir.
create or replace function public.quest_remedial_candidates(p_class_id uuid, p_package_id text, p_kkm numeric default 75)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.quest__can_run_class(p_class_id) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name,
      'score', o.score,
      'below', o.score is not null and o.score < p_kkm,
      'rem_status', rm.status,
      'rem_score', rm.score
    ) order by (o.score is null), o.score nulls last, s.name)
    from public.enrollments e
    join public.students s on s.id = e.student_id
    left join lateral (
      select max(qs.score) as score
        from public.quest_sessions qs join public.quest_rooms qr on qr.id = qs.room_id
       where qs.student_id = s.id and qs.package_id = p_package_id and qr.class_id = p_class_id
         and qr.kind = 'regular' and qs.status = 'graded'
    ) o on true
    left join lateral (
      select qs.status, qs.score
        from public.quest_sessions qs join public.quest_rooms qr on qr.id = qs.room_id
       where qs.student_id = s.id and qs.package_id = p_package_id and qr.class_id = p_class_id
         and qr.kind = 'remedial' and qs.status <> 'invalidated'
       order by qs.started_at desc limit 1
    ) rm on true
    where e.class_id = p_class_id and e.status = 'active' and coalesce(s.active, true)
  ), '[]');
end;
$$;

-- Buka ruang remidi untuk siswa pilihan guru.
create or replace function public.quest_open_remedial(p_package_id text, p_class_id uuid, p_minutes integer, p_kkm numeric, p_student_ids uuid[])
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_code text; r public.quest_rooms; v_n integer;
begin
  if not public.quest__can_run_class(p_class_id) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.quest_packages where id = p_package_id and status = 'published') then
    raise exception 'QUEST_PACKAGE_NOT_PUBLISHED' using errcode = 'P0001';
  end if;
  if p_kkm is null or p_kkm < 0 or p_kkm > 100 then raise exception 'QUEST_BAD_KKM' using errcode = 'P0001'; end if;
  if exists (select 1 from public.quest_rooms
              where package_id = p_package_id and class_id = p_class_id and kind = 'remedial'
                and status = 'open' and closes_at > now()) then
    raise exception 'QUEST_REMEDIAL_ALREADY_OPEN' using errcode = 'P0001';
  end if;
  select count(*) into v_n
    from public.enrollments e
   where e.class_id = p_class_id and e.status = 'active' and e.student_id = any (coalesce(p_student_ids, '{}'));
  if v_n = 0 then raise exception 'QUEST_NO_STUDENTS' using errcode = 'P0001'; end if;

  loop
    v_code := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from public.quest_rooms where code = v_code);
  end loop;
  insert into public.quest_rooms (code, package_id, class_id, require_pin, closes_at, created_by, kind, kkm)
  values (v_code, p_package_id, p_class_id, true, now() + make_interval(mins => greatest(p_minutes, 10)), auth.uid(), 'remedial', p_kkm)
  returning * into r;
  insert into public.quest_room_students (room_id, student_id)
  select r.id, e.student_id from public.enrollments e
   where e.class_id = p_class_id and e.status = 'active' and e.student_id = any (p_student_ids);
  return jsonb_build_object('room_id', r.id, 'code', r.code, 'closes_at', r.closes_at, 'invited', v_n);
end;
$$;

-- Jumlah peserta per ruang remidi (untuk panel guru).
create or replace function public.quest_room_invited_counts(p_class_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.quest__can_run_class(p_class_id) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_object_agg(r.id::text, (select count(*) from public.quest_room_students rs where rs.room_id = r.id))
    from public.quest_rooms r where r.class_id = p_class_id and r.kind = 'remedial'
  ), '{}');
end;
$$;

revoke all on function public.quest_remedial_candidates(uuid, text, numeric) from public, anon;
revoke all on function public.quest_open_remedial(text, uuid, integer, numeric, uuid[]) from public, anon;
revoke all on function public.quest_room_invited_counts(uuid) from public, anon;
grant execute on function public.quest_remedial_candidates(uuid, text, numeric) to authenticated, service_role;
grant execute on function public.quest_open_remedial(text, uuid, integer, numeric, uuid[]) to authenticated, service_role;
grant execute on function public.quest_room_invited_counts(uuid) to authenticated, service_role;
revoke all on function public.quest_student_home(text) from public;
revoke all on function public.quest_join_room(text, uuid) from public;
revoke all on function public.quest_join(text, uuid, text) from public;
revoke all on function public.quest_room_lookup(text) from public;
grant execute on function public.quest_student_home(text) to anon, authenticated;
grant execute on function public.quest_join_room(text, uuid) to anon, authenticated;
grant execute on function public.quest_join(text, uuid, text) to anon, authenticated;
grant execute on function public.quest_room_lookup(text) to anon, authenticated;

-- 7. Ringkasan --------------------------------------------------------------------------------------------
select 'kolom quest_rooms.kind & kkm' as cek, count(*)::text as hasil
  from information_schema.columns where table_schema = 'public' and table_name = 'quest_rooms' and column_name in ('kind', 'kkm')
union all
select 'tabel quest_room_students', count(*)::text from information_schema.tables where table_schema = 'public' and table_name = 'quest_room_students'
union all
select 'kolom sumatif_nilai.remidi', count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'sumatif_nilai' and column_name = 'remidi'
union all
select 'fungsi remidi', count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('quest_remedial_candidates', 'quest_open_remedial', 'quest_room_invited_counts', 'quest__room_allows');
