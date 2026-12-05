-- ================================================================
-- Salamdeha Quest 004 — perpanjang waktu ujian yang sedang dibuka
--
-- Panel /admin bisa membuka ujian (quest_open_room, sudah ada di 001) dan
-- menutupnya (quest_close_room). File ini menambah tombol "+ waktu": menggeser
-- closes_at ruang ujian, dan membuka lagi ruang yang sudah lewat waktunya/ditutup.
-- Jawaban siswa yang sudah tersimpan tidak berubah.
--
-- Idempotent. Jalankan di Supabase SQL Editor.
-- ================================================================

create or replace function public.quest_extend_room(p_room_id uuid, p_minutes integer)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r public.quest_rooms;
begin
  if not public.quest__is_operator() then raise exception 'QUEST_FORBIDDEN' using errcode = '42501'; end if;
  if p_minutes is null or p_minutes < 5 or p_minutes > 60 * 24 * 14 then
    raise exception 'QUEST_BAD_MINUTES' using errcode = 'P0001';
  end if;
  update public.quest_rooms
     set closes_at = greatest(closes_at, now()) + make_interval(mins => p_minutes),
         status = 'open'
   where id = p_room_id
  returning * into r;
  if not found then raise exception 'QUEST_ROOM_NOT_FOUND' using errcode = 'P0001'; end if;
  return jsonb_build_object('room_id', r.id, 'closes_at', r.closes_at);
end;
$$;

revoke all on function public.quest_extend_room(uuid, integer) from public, anon;
grant execute on function public.quest_extend_room(uuid, integer) to authenticated, service_role;
