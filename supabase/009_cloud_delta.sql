-- Cloud delta responses and document schema version.
-- Apply after 008_owner_project_name.sql in the Supabase SQL editor.

create table if not exists public.qreasee_room_revisions (
  room_id uuid not null references public.qreasee_rooms(id) on delete cascade,
  revision bigint not null,
  document jsonb not null,
  created_at timestamptz not null default now(),
  primary key (room_id, revision)
);

alter table public.qreasee_room_revisions enable row level security;
revoke all on public.qreasee_room_revisions from anon, authenticated;

-- Record the document before each edit so a client a few revisions behind can
-- receive only the changed objects. Keep a short history to bound storage.
create or replace function public.qreasee_capture_room_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.document is distinct from old.document then
    insert into public.qreasee_room_revisions (room_id, revision, document)
    values (old.id, coalesce((old.document->>'revision')::bigint, 0), old.document)
    on conflict (room_id, revision) do nothing;

    delete from public.qreasee_room_revisions
      where room_id = old.id
        and revision < coalesce((old.document->>'revision')::bigint, 0) - 8;
  end if;
  return new;
end;
$$;

drop trigger if exists qreasee_room_revision_capture on public.qreasee_rooms;
create trigger qreasee_room_revision_capture
  after update of document on public.qreasee_rooms
  for each row execute function public.qreasee_capture_room_revision();

-- Every document created through an older seed or test gets a schema version.
create or replace function public.qreasee_ensure_schema_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.document->'schema_version' is null then
    new.document := pg_catalog.jsonb_set(new.document, '{schema_version}', '2'::jsonb);
  end if;
  return new;
end;
$$;

drop trigger if exists qreasee_room_schema_version on public.qreasee_rooms;
create trigger qreasee_room_schema_version
  before insert or update of document on public.qreasee_rooms
  for each row execute function public.qreasee_ensure_schema_version();

update public.qreasee_rooms
  set document = pg_catalog.jsonb_set(document, '{schema_version}', '2'::jsonb)
  where document->'schema_version' is null;

revoke all on function public.qreasee_capture_room_revision() from public;
revoke all on function public.qreasee_ensure_schema_version() from public;

-- Same contract as qreasee_exchange, but replaces the full document with
-- object puts/removes when the requested revision is still in history.
create or replace function public.qreasee_exchange_delta(
  p_room uuid,
  p_client uuid,
  p_name text,
  p_revision bigint,
  p_edit jsonb,
  p_cursor jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '8s'
as $$
declare
  v_result jsonb;
  v_document jsonb;
  v_base jsonb;
  v_put jsonb := '[]'::jsonb;
  v_remove jsonb := '[]'::jsonb;
begin
  v_result := public.qreasee_exchange(
    p_room, p_client, p_name, p_revision, p_edit, p_cursor);
  v_document := v_result->'document';

  -- No revision change, or the caller has no previous revision to diff.
  if v_document is null or v_document = 'null'::jsonb then
    return v_result;
  end if;
  if p_revision is null or p_revision = (v_document->>'revision')::bigint then
    return v_result;
  end if;

  select document into v_base
    from public.qreasee_room_revisions
    where room_id = p_room and revision = p_revision;
  if v_base is null then
    return v_result;
  end if;

  -- A sheet edit can change cut_height and therefore every plan.
  if v_base->'sheet' is distinct from v_document->'sheet' then
    return v_result;
  end if;

  select coalesce(pg_catalog.jsonb_agg(value), '[]'::jsonb)
    into v_put
    from pg_catalog.jsonb_array_elements(
      coalesce(v_document->'objects', '[]'::jsonb)) as value
    where not exists (
      select 1
        from pg_catalog.jsonb_array_elements(
          coalesce(v_base->'objects', '[]'::jsonb)) as previous
        where previous->>'id' = value->>'id' and previous = value
    );

  select coalesce(pg_catalog.jsonb_agg(value->>'id'), '[]'::jsonb)
    into v_remove
    from pg_catalog.jsonb_array_elements(
      coalesce(v_base->'objects', '[]'::jsonb)) as value
    where not exists (
      select 1
        from pg_catalog.jsonb_array_elements(
          coalesce(v_document->'objects', '[]'::jsonb)) as present
        where present->>'id' = value->>'id'
    );

  return (v_result - 'document') || pg_catalog.jsonb_build_object(
    'delta', true,
    'revision', v_document->'revision',
    'meta', pg_catalog.jsonb_build_object(
      'sheet', coalesce(v_document->'sheet', '{}'::jsonb),
      'comments', coalesce(v_document->'comments', '[]'::jsonb),
      'sections', coalesce(v_document->'sections', '[]'::jsonb),
      'share', coalesce(v_document->'share', '{"role":"edit"}'::jsonb),
      'faces_initialized', coalesce(v_document->'faces_initialized', 'false'::jsonb),
      'schema_version', coalesce(v_document->'schema_version', '2'::jsonb)
    ),
    'objects', pg_catalog.jsonb_build_object('put', v_put, 'remove', v_remove)
  );
end;
$$;

revoke all on function public.qreasee_exchange_delta(uuid, uuid, text, bigint, jsonb, jsonb)
  from public;
revoke execute on function public.qreasee_exchange_delta(uuid, uuid, text, bigint, jsonb, jsonb)
  from anon;
grant execute on function public.qreasee_exchange_delta(uuid, uuid, text, bigint, jsonb, jsonb)
  to authenticated;
