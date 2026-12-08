-- «Entra come»: il super-admin entra in un'agenzia e la vede come il suo admin, finché non esce.
-- Si scrive solo tramite entra_in_agenzia() / esci_da_agenzia(), che controllano il ruolo vero. Ogni ingresso è registrato.

create table gestiquot.impersonazioni (
  super_admin_id uuid primary key references gestiquot.utenti (id) on delete cascade,
  agenzia_id     uuid not null references gestiquot.agenzie (id) on delete cascade,
  dal            timestamptz not null default now()
);
create index impersonazioni_agenzia_id_idx on gestiquot.impersonazioni (agenzia_id);

create table gestiquot.impersonazioni_log (
  id             bigint generated always as identity primary key,
  super_admin_id uuid not null references gestiquot.utenti (id) on delete cascade,
  agenzia_id     uuid not null references gestiquot.agenzie (id) on delete cascade,
  entrato_il     timestamptz not null default now(),
  uscito_il      timestamptz
);
create index impersonazioni_log_super_admin_id_idx on gestiquot.impersonazioni_log (super_admin_id);
create index impersonazioni_log_agenzia_id_idx on gestiquot.impersonazioni_log (agenzia_id);

-- Solo lettura della propria riga; nessuna policy di scrittura: si passa dalle funzioni.
alter table gestiquot.impersonazioni enable row level security;
create policy impersonazioni_select on gestiquot.impersonazioni for select to authenticated
  using (super_admin_id = (select auth.uid()));

alter table gestiquot.impersonazioni_log enable row level security;
create policy impersonazioni_log_select on gestiquot.impersonazioni_log for select to authenticated
  using (super_admin_id = (select auth.uid()));

-- Il ruolo registrato, ignorando l'impersonificazione: serve per decidere chi può entrare e uscire.
create function gestiquot.vero_ruolo() returns text
language sql stable security definer set search_path = '' as $$
  select u.ruolo
  from gestiquot.utenti u
  left join gestiquot.agenzie a on a.id = u.agenzia_id
  where u.id = (select auth.uid()) and u.attivo and (u.agenzia_id is null or a.attiva);
$$;

-- Mentre è dentro un'agenzia attiva, il super-admin vale come admin_agenzia.
create or replace function gestiquot.mio_ruolo() returns text
language sql stable security definer set search_path = '' as $$
  select case
           when u.ruolo = 'super_admin' and exists (
             select 1 from gestiquot.impersonazioni i join gestiquot.agenzie a on a.id = i.agenzia_id
             where i.super_admin_id = u.id and a.attiva)
           then 'admin_agenzia'
           else u.ruolo
         end
  from gestiquot.utenti u
  left join gestiquot.agenzie a on a.id = u.agenzia_id
  where u.id = (select auth.uid())
    and u.attivo
    and (u.agenzia_id is null or a.attiva);
$$;

create or replace function gestiquot.mia_agenzia() returns uuid
language sql stable security definer set search_path = '' as $$
  select a.id
  from gestiquot.utenti u
  left join gestiquot.impersonazioni i on i.super_admin_id = u.id and u.ruolo = 'super_admin'
  join gestiquot.agenzie a on a.id = coalesce(u.agenzia_id, i.agenzia_id)
  where u.id = (select auth.uid()) and u.attivo and a.attiva;
$$;

create function gestiquot.entra_in_agenzia(p_agenzia uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if gestiquot.vero_ruolo() is distinct from 'super_admin' then
    raise exception 'Solo il super-admin può entrare in un''agenzia.' using errcode = '42501';
  end if;
  if not exists (select 1 from gestiquot.agenzie where id = p_agenzia and attiva) then
    raise exception 'Agenzia inesistente o disattivata.' using errcode = 'P0002';
  end if;
  perform gestiquot.esci_da_agenzia();
  insert into gestiquot.impersonazioni (super_admin_id, agenzia_id) values ((select auth.uid()), p_agenzia);
  insert into gestiquot.impersonazioni_log (super_admin_id, agenzia_id) values ((select auth.uid()), p_agenzia);
end;
$$;

create function gestiquot.esci_da_agenzia() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if gestiquot.vero_ruolo() is distinct from 'super_admin' then
    raise exception 'Solo il super-admin può uscire da un''agenzia.' using errcode = '42501';
  end if;
  update gestiquot.impersonazioni_log set uscito_il = now()
  where super_admin_id = (select auth.uid()) and uscito_il is null;
  delete from gestiquot.impersonazioni where super_admin_id = (select auth.uid());
end;
$$;

revoke execute on function gestiquot.vero_ruolo(), gestiquot.entra_in_agenzia(uuid), gestiquot.esci_da_agenzia() from public, anon;
grant execute on function gestiquot.vero_ruolo(), gestiquot.entra_in_agenzia(uuid), gestiquot.esci_da_agenzia() to authenticated;
