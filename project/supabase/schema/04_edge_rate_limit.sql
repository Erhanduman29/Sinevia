-- Edge Function rate limiting tablosu ve RPC.
-- Durable rate limiting: IP/bucket bazlı sayaç, pencere bazlı sıfırlama.
-- Bu dosya kanonik şemanın 4. parçasıdır (01_core, 02_functions, 03_security sonrası).

create table if not exists public.edge_rate_limits (
  bucket text not null,
  identifier text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (bucket, identifier)
);

alter table public.edge_rate_limits enable row level security;

-- Sadece service_role okuyup yazabilir; anonim/authenticated erişim yok.
revoke all on table public.edge_rate_limits from public;
revoke all on table public.edge_rate_limits from anon;
revoke all on table public.edge_rate_limits from authenticated;
grant select, insert, update on table public.edge_rate_limits to service_role;

create or replace function public.bump_rate_limit(
  p_bucket text,
  p_identifier text,
  p_window_seconds integer,
  p_limit integer
)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window_start timestamptz := date_trunc('second', v_now) - (extract(epoch from v_now)::int % p_window_seconds) * interval '1 second';
  v_window_end timestamptz := v_window_start + (p_window_seconds || ' seconds')::interval;
  v_count integer;
begin
  -- Mevcut pencere kaydını bul veya sıfırla
  update public.edge_rate_limits
  set count = 0, window_start = v_window_start
  where bucket = p_bucket
    and identifier = p_identifier
    and window_start < v_window_start;

  insert into public.edge_rate_limits (bucket, identifier, window_start, count)
  values (p_bucket, p_identifier, v_window_start, 0)
  on conflict (bucket, identifier) do nothing;

  select count into v_count
  from public.edge_rate_limits
  where bucket = p_bucket
    and identifier = p_identifier
    and window_start = v_window_start;

  update public.edge_rate_limits
  set count = count + 1
  where bucket = p_bucket
    and identifier = p_identifier
    and window_start = v_window_start;

  if v_count + 1 <= p_limit then
    allowed := true;
    retry_after := 0;
  else
    allowed := false;
    retry_after := extract(epoch from v_window_end - v_now)::int;
    if retry_after < 0 then retry_after := 0; end if;
  end if;

  return;
end;
$$;

revoke all on function public.bump_rate_limit(text, text, integer, integer) from public;
revoke all on function public.bump_rate_limit(text, text, integer, integer) from anon;
revoke all on function public.bump_rate_limit(text, text, integer, integer) from authenticated;
grant execute on function public.bump_rate_limit(text, text, integer, integer) to service_role;
