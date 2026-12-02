-- 팀 데이터 자동 백업. schema.sql 을 먼저 실행한 뒤,
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 을 누르면 된다. (여러 번 실행해도 괜찮음)
--
-- - 매일 새벽 4시(한국 시간)에 바뀐 팀만 저장한다.
-- - 팀을 삭제하면 지우기 직전 데이터를 남긴다.
-- - 30일이 지나면 지운다. (안 바뀐 팀은 새 백업이 없으므로 마지막 것을 남겨둔다)
-- - backup 스키마는 앱에서 접근할 수 없고, 대시보드에서만 보고 되돌릴 수 있다.

create extension if not exists pg_cron;

create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;

create table if not exists backup.teams (
  id bigint generated always as identity primary key,
  code text not null,
  name text not null,
  state jsonb not null,
  version bigint not null,
  reason text not null, -- daily: 매일, delete: 삭제 직전, restore: 되돌리기 직전
  taken_at timestamptz not null default now()
);
create index if not exists teams_code_taken_at on backup.teams (code, taken_at);
alter table backup.teams enable row level security;

-- 매일 하는 백업: 마지막 백업 뒤로 바뀐 팀만 저장하고, 오래된 것을 지운다.
create or replace function backup.run_daily()
returns void
language plpgsql set search_path = ''
as $$
declare
  cutoff timestamptz := now() - interval '30 days';
begin
  insert into backup.teams (code, name, state, version, reason)
  select t.code, t.name, t.state, t.version, 'daily'
    from public.teams t
   where not exists (
     select 1 from backup.teams b
      where b.code = t.code and b.version = t.version);

  -- 남아 있는 팀은 30일 전 시점의 데이터로도 되돌릴 수 있게, 그 시점의 마지막 백업 하나는 남긴다.
  delete from backup.teams b
   where b.taken_at < cutoff
     and (not exists (select 1 from public.teams t where t.code = b.code)
          or exists (select 1 from backup.teams n
                      where n.code = b.code and n.id > b.id and n.taken_at < cutoff));
end;
$$;

-- 팀을 지우기 직전에 남긴다.
-- 만든 지 1시간이 안 된 팀은 남기지 않는다. (만들고 지우기를 반복해서 저장 공간을 채우는 장난 막기)
create or replace function backup.before_team_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.created_at < now() - interval '1 hour' then
    insert into backup.teams (code, name, state, version, reason)
    values (old.code, old.name, old.state, old.version, 'delete');
  end if;
  return old;
end;
$$;

drop trigger if exists backup_before_delete on public.teams;
create trigger backup_before_delete before delete on public.teams
  for each row execute function backup.before_team_delete();

-- 되돌리기: 백업 번호(id)를 넣으면 그 팀을 그때 데이터로 바꾼다. 지운 팀이면 다시 만든다.
-- 지금 데이터도 먼저 백업해서, 잘못 되돌렸으면 다시 되돌릴 수 있다.
-- 버전을 올려서 팀원 폰이 새 데이터를 받아가게 한다.
create or replace function backup.restore(p_id bigint)
returns text
language plpgsql set search_path = ''
as $$
declare
  b backup.teams;
  v bigint;
begin
  select * into b from backup.teams where id = p_id;
  if not found then
    raise exception '백업 번호 %번이 없어요', p_id;
  end if;

  perform 1 from public.teams where code = b.code for update;
  insert into backup.teams (code, name, state, version, reason)
  select t.code, t.name, t.state, t.version, 'restore' from public.teams t where t.code = b.code;

  select max(version) + 1 into v from backup.teams where code = b.code;
  insert into public.teams (code, name, state, version)
  values (b.code, b.name, b.state, v)
  on conflict (code) do update
    set name = excluded.name, state = excluded.state, version = excluded.version, updated_at = now();
  return coalesce(b.state->>'teamName', b.name) || ' 팀을 되돌렸어요';
end;
$$;

-- 백업 목록 (최신이 위)
create or replace view backup.list as
select b.id,
       coalesce(b.state->>'teamName', b.name) as "팀",
       to_char(b.taken_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') as "백업한 때",
       case b.reason when 'daily' then '매일' when 'delete' then '삭제 직전' else '되돌리기 직전' end as "이유",
       jsonb_array_length(coalesce(b.state->'players', '[]')) as "회원",
       jsonb_array_length(coalesce(b.state->'sessionHistory', '[]')) as "지난 모임",
       b.code as "팀 코드"
  from backup.teams b
 order by b.id desc;

revoke all on all tables in schema backup from public, anon, authenticated;
revoke all on all functions in schema backup from public, anon, authenticated;

-- 매일 새벽 4시 (한국 시간. 서버는 UTC 라 19시)
select cron.schedule('kokmate-backup', '0 19 * * *', 'select backup.run_daily()');

-- 첫 백업은 지금 바로 하고, 결과를 보여준다.
select backup.run_daily();
select * from backup.list;
