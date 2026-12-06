-- ================================================================
-- Salamdeha Quest 005 — jawaban dikumpulkan otomatis saat waktu habis
--
-- Game sudah mengumpulkan otomatis bila layar siswa masih terbuka saat waktu
-- habis. File ini menangani siswa yang menutup browser / kehabisan baterai /
-- keluar sebelum menekan "Kumpulkan":
--
-- 1. quest__finalize_session(id): penilaian satu sesi (isi sama dengan
--    quest_finalize lama); quest_finalize(token) kini memanggilnya.
-- 2. quest__collect_expired(room): menilai semua sesi yang masih berjalan di
--    ruang yang sudah ditutup guru atau sudah lewat batas waktu + 5 menit
--    (tenggang untuk jawaban yang masih dalam perjalanan). Sesi tanpa satu pun
--    jawaban dibiarkan (siswa hanya membuka, belum mengerjakan).
-- 3. quest_close_room: setelah ditutup guru, sesi di ruang itu langsung dinilai.
-- 4. quest_collect_expired(): dipanggil panel /admin setiap memuat daftar ujian,
--    untuk kelas yang boleh dikelola pemanggil.
-- 5. Bila ekstensi pg_cron aktif, dijadwalkan tiap 5 menit (tanpa pg_cron,
--    poin 3 & 4 tetap berjalan).
--
-- Nilai yang dinilai otomatis ikut masuk ke Penilaian Sumatif lewat trigger
-- sumatif_sync_quest (salamdeha.org). Idempotent. Jalankan di SQL Editor.
-- ================================================================

create or replace function public.quest__finalize_session(p_session_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions; p public.quest_packages; v_result jsonb; v_score numeric;
begin
  select * into s from public.quest_sessions where id = p_session_id for update;
  if not found then raise exception 'QUEST_SESSION_INVALID' using errcode = 'P0001'; end if;
  if s.status = 'graded' then return s.result; end if;
  if s.status <> 'in_progress' then raise exception 'QUEST_SESSION_INVALIDATED' using errcode = 'P0001'; end if;
  select * into p from public.quest_packages where id = s.package_id;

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

create or replace function public.quest_finalize(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s public.quest_sessions;
begin
  s := public.quest__session(p_token);
  return public.quest__finalize_session(s.id);
end;
$$;

-- Nilai semua sesi berjalan di ruang yang sudah selesai. p_room null = semua ruang.
create or replace function public.quest__collect_expired(p_room_id uuid default null, p_now_closed boolean default false)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid; n integer := 0;
begin
  for v_id in
    select s.id
      from public.quest_sessions s
      join public.quest_rooms r on r.id = s.room_id
     where s.status = 'in_progress'
       and (p_room_id is null or r.id = p_room_id)
       and (p_now_closed or r.status = 'closed' or now() > r.closes_at + interval '5 minutes')
       and exists (select 1 from public.quest_answers a where a.session_id = s.id)
  loop
    perform public.quest__finalize_session(v_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Tutup ujian → langsung kumpulkan jawaban siswa yang belum mengumpulkan.
create or replace function public.quest_close_room(p_room_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_class uuid;
begin
  select class_id into v_class from public.quest_rooms where id = p_room_id;
  if v_class is null then raise exception 'QUEST_ROOM_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.quest__can_run_class(v_class) then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  update public.quest_rooms set status = 'closed' where id = p_room_id;
  perform public.quest__collect_expired(p_room_id, true);
end;
$$;

-- Dipanggil panel /admin: kumpulkan sesi yang waktunya sudah habis di kelas pemanggil.
create or replace function public.quest_collect_expired()
returns integer language plpgsql volatile security definer set search_path = public as $$
declare v_room uuid; n integer := 0;
begin
  if not public.quest__is_admin() and not public.quest_has_any_role(array['guru']) then
    raise exception 'QUEST_FORBIDDEN' using errcode = '42501';
  end if;
  for v_room in
    select distinct r.id
      from public.quest_rooms r
      join public.quest_sessions s on s.room_id = r.id and s.status = 'in_progress'
     where (r.status = 'closed' or now() > r.closes_at + interval '5 minutes')
       and public.quest__can_run_class(r.class_id)
  loop
    n := n + public.quest__collect_expired(v_room);
  end loop;
  return n;
end;
$$;

revoke all on function public.quest__finalize_session(uuid) from public, anon, authenticated;
revoke all on function public.quest__collect_expired(uuid, boolean) from public, anon, authenticated;
revoke all on function public.quest_collect_expired() from public, anon;
grant execute on function public.quest_collect_expired() to authenticated, service_role;
revoke all on function public.quest_finalize(text) from public;
grant execute on function public.quest_finalize(text) to anon, authenticated;

-- Jadwal otomatis tiap 5 menit, hanya bila pg_cron sudah aktif.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.unschedule(jobid) from cron.job where jobname = 'quest-kumpul-otomatis'$q$;
    execute $q$select cron.schedule('quest-kumpul-otomatis', '*/5 * * * *', 'select public.quest__collect_expired()')$q$;
    raise notice 'pg_cron: jadwal quest-kumpul-otomatis aktif (tiap 5 menit)';
  else
    raise notice 'pg_cron tidak aktif: pengumpulan otomatis berjalan saat guru menutup ujian / membuka panel /admin';
  end if;
end;
$$;

-- Kumpulkan sekarang sesi lama yang sudah lewat waktu.
select 'sesi dikumpulkan otomatis' as cek, public.quest__collect_expired()::text as hasil;
