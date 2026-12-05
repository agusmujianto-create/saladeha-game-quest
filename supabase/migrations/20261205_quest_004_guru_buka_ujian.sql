-- ================================================================
-- Salamdeha Quest 004 — guru bisa membuka ujian & menambah waktu
--
-- 1. quest__can_run_class(kelas): siapa yang boleh membuka/menutup/menambah
--    waktu ujian sebuah kelas:
--      * super admin / admin  → semua kelas
--      * guru                 → hanya kelas yang ia ampu (teachers.assignments
--                               berisi kelas itu, atau wali kelasnya)
--      * service role / SQL Editor
--    Sebelumnya quest_open_room/close_room membolehkan guru mana pun untuk kelas
--    mana pun; kini dibatasi ke kelas ampuannya.
-- 2. quest_extend_room: tambah waktu ujian yang sedang/sudah dibuka.
-- 3. quest_staff_classes(): daftar kelas SD tahun berjalan yang boleh dikelola
--    pemanggil (admin: semua, guru: kelas ampuannya) + flag can_manage_accounts.
-- 4. quest_admin_class (detail kelas) boleh dibaca guru kelas itu (nama siswa &
--    status PIN saja). Membuat/mengganti PIN dan kode kelas TETAP khusus admin.
--
-- Idempotent. Jalankan di Supabase SQL Editor.
-- ================================================================

create or replace function public.quest__can_run_class(p_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.quest__is_admin()
      or (public.quest_has_any_role(array['guru']) and public.quest_staff_can_see_class(p_class_id));
$$;
revoke all on function public.quest__can_run_class(uuid) from public, anon;
grant execute on function public.quest__can_run_class(uuid) to authenticated, service_role;

-- Buka ujian ---------------------------------------------------------------------------
create or replace function public.quest_open_room(p_package_id text, p_class_id uuid, p_minutes integer default 90, p_require_pin boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_code text; r public.quest_rooms;
begin
  if not public.quest__can_run_class(p_class_id) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.quest_packages where id = p_package_id and status = 'published') then
    raise exception 'QUEST_PACKAGE_NOT_PUBLISHED' using errcode = 'P0001';
  end if;
  loop
    v_code := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from public.quest_rooms where code = v_code);
  end loop;
  insert into public.quest_rooms (code, package_id, class_id, require_pin, closes_at, created_by)
  values (v_code, p_package_id, p_class_id, p_require_pin, now() + make_interval(mins => greatest(p_minutes, 10)), auth.uid())
  returning * into r;
  return jsonb_build_object('room_id', r.id, 'code', r.code, 'closes_at', r.closes_at);
end;
$$;

-- Tutup ujian --------------------------------------------------------------------------
create or replace function public.quest_close_room(p_room_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_class uuid;
begin
  select class_id into v_class from public.quest_rooms where id = p_room_id;
  if v_class is null then raise exception 'QUEST_ROOM_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.quest__can_run_class(v_class) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  update public.quest_rooms set status = 'closed' where id = p_room_id;
end;
$$;

-- Tambah waktu (juga membuka lagi ujian yang sudah lewat/ditutup) ---------------------
create or replace function public.quest_extend_room(p_room_id uuid, p_minutes integer)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r public.quest_rooms;
begin
  select * into r from public.quest_rooms where id = p_room_id;
  if not found then raise exception 'QUEST_ROOM_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.quest__can_run_class(r.class_id) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if p_minutes is null or p_minutes < 5 or p_minutes > 60 * 24 * 14 then
    raise exception 'QUEST_BAD_MINUTES' using errcode = 'P0001';
  end if;
  update public.quest_rooms
     set closes_at = greatest(closes_at, now()) + make_interval(mins => p_minutes),
         status = 'open'
   where id = p_room_id
  returning * into r;
  return jsonb_build_object('room_id', r.id, 'closes_at', r.closes_at);
end;
$$;

-- Daftar kelas yang boleh dikelola pemanggil --------------------------------------------
create or replace function public.quest_staff_classes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_admin boolean := public.quest__is_admin();
begin
  if not v_admin and not public.quest_has_any_role(array['guru']) then
    raise exception 'QUEST_FORBIDDEN' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'can_manage_accounts', v_admin,
    'classes', coalesce((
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
      where c.jenjang = 'SD' and (v_admin or public.quest_staff_can_see_class(c.id))
    ), '[]'));
end;
$$;

-- Detail kelas: admin, atau guru kelas itu (hanya baca) --------------------------------
create or replace function public.quest_admin_class(p_class_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.quest__can_run_class(p_class_id) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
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

revoke all on function public.quest_extend_room(uuid, integer) from public, anon;
revoke all on function public.quest_staff_classes() from public, anon;
grant execute on function public.quest_extend_room(uuid, integer) to authenticated, service_role;
grant execute on function public.quest_staff_classes() to authenticated, service_role;
