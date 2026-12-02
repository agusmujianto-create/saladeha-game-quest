-- ================================================================
-- Salamdeha Quest — 003: akun siswa (kode kelas + nama + PIN) dan fungsi superadmin
--
-- Keputusan pendiri (2 Des 2026):
--   * Akun anak = nama + PIN 4 digit (tanpa email, tanpa user baru di auth.users).
--   * Superadmin = akun super admin salamdeha.org yang sudah ada (login email/sandi).
--   * Soal belum dipublikasikan — file ini TIDAK menyentuh bank soal.
--
-- Alur siswa : kode kelas (permanen per kelas, dicetak di kartu) → pilih nama → PIN
--              → token login siswa → daftar ujian yang sedang dibuka untuk kelasnya.
--              Kode kelas mencegah daftar nama anak terlihat oleh siapa pun di internet.
-- Alur admin : login super admin → pilih kelas SD → buat kode kelas & PIN → cetak kartu.
--
-- Prasyarat: 001 sudah dijalankan. Idempotent, tanpa BEGIN/COMMIT, ditutup SELECT ringkasan.
-- Rollback: drop table if exists public.quest_student_tokens, public.quest_login_attempts,
--           public.quest_class_codes cascade;  (fungsi quest_admin_* / quest_student_* ikut dihapus manual)
-- ================================================================


-- 1. Tabel ------------------------------------------------------------------------
create table if not exists public.quest_class_codes (
  class_id uuid primary key references public.classes(id) on delete cascade,
  code text not null unique,
  updated_at timestamptz not null default now()
);

create table if not exists public.quest_student_tokens (
  token_hash text primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists idx_quest_student_tokens_student on public.quest_student_tokens(student_id);

create table if not exists public.quest_login_attempts (
  student_id uuid primary key references public.students(id) on delete cascade,
  failures integer not null default 0,
  locked_until timestamptz
);

alter table public.quest_class_codes enable row level security;
alter table public.quest_student_tokens enable row level security;
alter table public.quest_login_attempts enable row level security;
-- Tanpa policy: hanya bisa diakses lewat fungsi di bawah.


-- 2. Helper internal ----------------------------------------------------------------

-- Super admin / admin (akun salamdeha.org), service role, atau SQL Editor.
create or replace function public.quest__is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.quest_has_any_role(array['super_admin', 'admin'])
      or coalesce(auth.role(), '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin');
$$;

create or replace function public.quest__new_code()
returns text language sql volatile set search_path = public as $$
  -- 6 karakter tanpa huruf/angka yang mirip (0/O, 1/I/L)
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6);
$$;

create or replace function public.quest__new_pin()
returns text language sql volatile set search_path = public as $$
  select lpad(floor(random() * 10000)::int::text, 4, '0');
$$;

-- Token login siswa → student_id (atau galat).
create or replace function public.quest__student(p_token text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select student_id into v from public.quest_student_tokens
   where token_hash = public.quest__hash(coalesce(p_token, '')) and expires_at > now();
  if v is null then raise exception 'QUEST_LOGIN_INVALID' using errcode = 'P0001'; end if;
  return v;
end;
$$;

-- Buka/lanjutkan sesi ujian siswa di sebuah ruang (dipakai quest_join & quest_join_room).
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
             order by array_position(array['mudah', 'menengah', 'hots'], q.level), q.order_index, q.id)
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

-- quest_join (001) memakai helper yang sama agar perilakunya tetap satu.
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


-- 3. Fungsi siswa (anon) ------------------------------------------------------------

-- Kode kelas → nama kelas + daftar nama siswa aktif untuk dipilih.
create or replace function public.quest_class_lookup(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_class uuid;
begin
  select class_id into v_class from public.quest_class_codes where code = upper(trim(coalesce(p_code, '')));
  if v_class is null then raise exception 'QUEST_CLASS_CODE_INVALID' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'class_id', v_class,
    'class_name', (select name from public.classes where id = v_class),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name)
      from public.enrollments e join public.students s on s.id = e.student_id
      where e.class_id = v_class and e.status = 'active' and coalesce(s.active, true)
    ), '[]')
  );
end;
$$;

-- Login siswa: kode kelas + nama (student_id) + PIN → token login (berlaku 30 hari).
create or replace function public.quest_student_login(p_code text, p_student_id uuid, p_pin text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_class uuid; a public.quest_login_attempts; v_pin_hash text; v_token text;
begin
  select class_id into v_class from public.quest_class_codes where code = upper(trim(coalesce(p_code, '')));
  if v_class is null then raise exception 'QUEST_CLASS_CODE_INVALID' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.enrollments e where e.class_id = v_class and e.student_id = p_student_id and e.status = 'active') then
    raise exception 'QUEST_NOT_IN_CLASS' using errcode = 'P0001';
  end if;

  select * into a from public.quest_login_attempts where student_id = p_student_id;
  if found and a.locked_until is not null and a.locked_until > now() then
    raise exception 'QUEST_PIN_LOCKED' using errcode = 'P0001';
  end if;
  select pin_hash into v_pin_hash from public.quest_student_pins where student_id = p_student_id;
  if v_pin_hash is null then raise exception 'QUEST_NO_PIN' using errcode = 'P0001'; end if;
  if v_pin_hash <> public.quest__hash(p_student_id::text || ':' || coalesce(p_pin, '')) then
    insert into public.quest_login_attempts as t (student_id, failures) values (p_student_id, 1)
    on conflict (student_id) do update
      set failures = t.failures + 1,
          locked_until = case when t.failures + 1 >= 5 then now() + interval '10 minutes' else null end;
    raise exception 'QUEST_PIN_WRONG' using errcode = 'P0001';
  end if;
  delete from public.quest_login_attempts where student_id = p_student_id;
  delete from public.quest_student_tokens where student_id = p_student_id and expires_at < now();

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.quest_student_tokens (token_hash, student_id) values (public.quest__hash(v_token), p_student_id);
  return jsonb_build_object(
    'token', v_token,
    'student', (select jsonb_build_object('id', s.id, 'name', s.name) from public.students s where s.id = p_student_id),
    'class_name', (select name from public.classes where id = v_class)
  );
end;
$$;

-- Profil + daftar ujian yang sedang dibuka untuk kelas siswa (hanya paket berstatus published).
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
               'room_id', r.id, 'package_id', p.id, 'title', p.title, 'grade', p.grade, 'subject_label', p.subject_label,
               'closes_at', r.closes_at,
               'session_status', (select qs.status from public.quest_sessions qs where qs.room_id = r.id and qs.student_id = v_student)
             ) order by r.closes_at)
      from public.quest_rooms r
      join public.quest_packages p on p.id = r.package_id and p.status = 'published'
      join public.enrollments e on e.class_id = r.class_id and e.student_id = v_student and e.status = 'active'
      where r.status = 'open' and now() between r.opens_at and r.closes_at
    ), '[]')
  );
end;
$$;

-- Masuk ke ujian dari daftar (tanpa PIN lagi; sudah login).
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
  return public.quest__open_session(r, v_student);
end;
$$;

create or replace function public.quest_student_logout(p_token text)
returns void language sql volatile security definer set search_path = public as $$
  delete from public.quest_student_tokens where token_hash = public.quest__hash(coalesce(p_token, ''));
$$;


-- 4. Fungsi superadmin (login akun salamdeha.org berperan super_admin/admin) --------------

-- Kelas SD tahun ajaran berjalan + status akun siswanya.
create or replace function public.quest_admin_classes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.quest__is_admin() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', c.id, 'name', c.name, 'level', c.level_number,
             'code', cc.code,
             'students', (select count(*) from public.enrollments e where e.class_id = c.id and e.status = 'active'),
             'with_pin', (select count(*) from public.enrollments e join public.quest_student_pins sp on sp.student_id = e.student_id
                          where e.class_id = c.id and e.status = 'active')
           ) order by c.level_number, c.name)
    from public.classes c
    join public.academic_years y on y.id = c.academic_year_id and y.is_current
    left join public.quest_class_codes cc on cc.class_id = c.id
    where c.jenjang = 'SD'
  ), '[]');
end;
$$;

-- Detail satu kelas: kode + siswa aktif + apakah sudah punya PIN (PIN-nya sendiri tidak bisa dibaca).
create or replace function public.quest_admin_class(p_class_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.quest__is_admin() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  return jsonb_build_object(
    'id', p_class_id,
    'name', (select name from public.classes where id = p_class_id),
    'code', (select code from public.quest_class_codes where class_id = p_class_id),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'has_pin', sp.student_id is not null,
                                          'pin_updated_at', sp.updated_at,
                                          'locked', coalesce(la.locked_until > now(), false)) order by s.name)
      from public.enrollments e join public.students s on s.id = e.student_id
      left join public.quest_student_pins sp on sp.student_id = s.id
      left join public.quest_login_attempts la on la.student_id = s.id
      where e.class_id = p_class_id and e.status = 'active'
    ), '[]')
  );
end;
$$;

-- Buat / ganti kode kelas. Mengganti kode tidak memutus siswa yang sudah login.
create or replace function public.quest_admin_set_class_code(p_class_id uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_code text;
begin
  if not public.quest__is_admin() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.classes where id = p_class_id) then raise exception 'QUEST_CLASS_NOT_FOUND' using errcode = 'P0001'; end if;
  loop
    v_code := public.quest__new_code();
    exit when not exists (select 1 from public.quest_class_codes where code = v_code)
          and not exists (select 1 from public.quest_rooms where code = v_code);
  end loop;
  insert into public.quest_class_codes (class_id, code, updated_at) values (p_class_id, v_code, now())
  on conflict (class_id) do update set code = excluded.code, updated_at = now();
  return v_code;
end;
$$;

-- Buat / ganti PIN satu siswa. Login lama di perangkat lain otomatis keluar.
create or replace function public.quest_admin_reset_pin(p_student_id uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_pin text;
begin
  if not public.quest__is_admin() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.students where id = p_student_id) then raise exception 'QUEST_STUDENT_NOT_FOUND' using errcode = 'P0001'; end if;
  v_pin := public.quest__new_pin();
  insert into public.quest_student_pins (student_id, pin_hash, updated_at)
  values (p_student_id, public.quest__hash(p_student_id::text || ':' || v_pin), now())
  on conflict (student_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  delete from public.quest_login_attempts where student_id = p_student_id;
  delete from public.quest_student_tokens where student_id = p_student_id;
  return v_pin;
end;
$$;

-- Buat PIN untuk siswa satu kelas. p_only_missing = true: hanya yang belum punya PIN
-- (PIN yang sudah dibagikan tidak berubah). Hasil PIN hanya tampil sekali — cetak kartunya.
create or replace function public.quest_admin_create_pins(p_class_id uuid, p_only_missing boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare rec record; v_out jsonb := '[]'::jsonb;
begin
  if not public.quest__is_admin() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  for rec in
    select s.id, s.name from public.enrollments e join public.students s on s.id = e.student_id
    where e.class_id = p_class_id and e.status = 'active'
      and (not p_only_missing or not exists (select 1 from public.quest_student_pins sp where sp.student_id = s.id))
    order by s.name
  loop
    v_out := v_out || jsonb_build_array(jsonb_build_object('student_id', rec.id, 'name', rec.name, 'pin', public.quest_admin_reset_pin(rec.id)));
  end loop;
  return v_out;
end;
$$;


-- 5. Hak eksekusi -------------------------------------------------------------------
revoke all on function public.quest__is_admin() from public, anon, authenticated;
revoke all on function public.quest__new_code() from public, anon, authenticated;
revoke all on function public.quest__new_pin() from public, anon, authenticated;
revoke all on function public.quest__student(text) from public, anon, authenticated;
revoke all on function public.quest__open_session(public.quest_rooms, uuid) from public, anon, authenticated;

revoke all on function public.quest_class_lookup(text) from public;
revoke all on function public.quest_student_login(text, uuid, text) from public;
revoke all on function public.quest_student_home(text) from public;
revoke all on function public.quest_join_room(text, uuid) from public;
revoke all on function public.quest_student_logout(text) from public;
grant execute on function public.quest_class_lookup(text) to anon, authenticated;
grant execute on function public.quest_student_login(text, uuid, text) to anon, authenticated;
grant execute on function public.quest_student_home(text) to anon, authenticated;
grant execute on function public.quest_join_room(text, uuid) to anon, authenticated;
grant execute on function public.quest_student_logout(text) to anon, authenticated;

revoke all on function public.quest_admin_classes() from public, anon;
revoke all on function public.quest_admin_class(uuid) from public, anon;
revoke all on function public.quest_admin_set_class_code(uuid) from public, anon;
revoke all on function public.quest_admin_reset_pin(uuid) from public, anon;
revoke all on function public.quest_admin_create_pins(uuid, boolean) from public, anon;
grant execute on function public.quest_admin_classes() to authenticated, service_role;
grant execute on function public.quest_admin_class(uuid) to authenticated, service_role;
grant execute on function public.quest_admin_set_class_code(uuid) to authenticated, service_role;
grant execute on function public.quest_admin_reset_pin(uuid) to authenticated, service_role;
grant execute on function public.quest_admin_create_pins(uuid, boolean) to authenticated, service_role;


-- 6. Ringkasan (salin tabel ini) ---------------------------------------------------
select 'tabel akun (quest_class_codes, quest_student_tokens, quest_login_attempts)' as cek,
       count(*)::text as hasil
  from information_schema.tables
 where table_schema = 'public' and table_name in ('quest_class_codes', 'quest_student_tokens', 'quest_login_attempts')
union all
select 'fungsi baru (student/admin/class/join_room)', count(*)::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('quest_class_lookup', 'quest_student_login', 'quest_student_home', 'quest_join_room', 'quest_student_logout',
                     'quest_admin_classes', 'quest_admin_class', 'quest_admin_set_class_code', 'quest_admin_reset_pin',
                     'quest_admin_create_pins', 'quest__is_admin', 'quest__student', 'quest__open_session', 'quest__new_code', 'quest__new_pin')
union all
select 'kelas SD tahun ajaran berjalan', count(*)::text
  from public.classes c join public.academic_years y on y.id = c.academic_year_id and y.is_current
 where c.jenjang = 'SD';
