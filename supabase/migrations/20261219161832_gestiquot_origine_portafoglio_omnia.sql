-- Opzione per agenzia, attivata solo dopo aver verificato il portafoglio importato.
set local lock_timeout='3s';
create table gestiquot.portafogli_omnia (
  agenzia_id uuid primary key references gestiquot.agenzie(id) on delete cascade
);
alter table gestiquot.portafogli_omnia enable row level security;
revoke all on gestiquot.portafogli_omnia from public, anon, authenticated;
grant select on gestiquot.portafogli_omnia to authenticated, service_role;
create policy propria_agenzia on gestiquot.portafogli_omnia for select to authenticated
  using (agenzia_id=(select gestiquot.mia_agenzia()));

-- Import amministrativo con chiavi di origine. Le normali operazioni su rate,
-- incassi e dati di una polizza non modificano la provenienza.
create function gestiquot.verifica_origine_portafoglio() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if old.agenzia_id=new.agenzia_id and old.external_id is not distinct from new.external_id then
      return new;
    end if;
    if exists(select from gestiquot.portafogli_omnia where agenzia_id=old.agenzia_id) then
      raise exception 'Il riferimento di origine Omnia è immutabile' using errcode='23514';
    end if;
  end if;
  if exists(select from gestiquot.portafogli_omnia where agenzia_id=new.agenzia_id) then
    if current_user in ('anon','authenticated') or coalesce(new.external_id,'') !~ tg_argv[0] then
      raise exception 'Portafoglio riservato alle importazioni Omnia' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function gestiquot.verifica_origine_portafoglio() from public, anon, authenticated;
create trigger origine_portafoglio before insert or update of agenzia_id,external_id
  on gestiquot.clienti for each row execute function gestiquot.verifica_origine_portafoglio('^OMNIA:C:.+$');
create trigger origine_portafoglio before insert or update of agenzia_id,external_id
  on gestiquot.polizze for each row execute function gestiquot.verifica_origine_portafoglio('^OMNIA:P:.+$');
create trigger origine_portafoglio before insert or update of agenzia_id,external_id
  on gestiquot.quietanze for each row execute function gestiquot.verifica_origine_portafoglio('^OMNIA:[0-9]{6}:(incassati|insoluti):[0-9]+$');
