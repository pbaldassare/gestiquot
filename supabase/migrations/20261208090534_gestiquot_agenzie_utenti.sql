-- Fondamenta multi-tenant: agenzie e utenti (unica tabella dei ruoli).
-- L'agenzia corrente si ricava SOLO dall'utente loggato; agenzia o utente disattivati = nessun accesso.

create table gestiquot.agenzie (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (length(trim(nome)) > 0),
  partita_iva text,
  email       text,
  attiva      boolean not null default true,
  creata_il   timestamptz not null default now()
);

create table gestiquot.utenti (
  id          uuid primary key references auth.users (id) on delete cascade,
  agenzia_id  uuid references gestiquot.agenzie (id) on delete restrict,
  nome        text not null default '',
  email       text not null,
  ruolo       text not null check (ruolo in ('super_admin', 'admin_agenzia', 'ufficio', 'produttore')),
  attivo      boolean not null default true,
  creato_il   timestamptz not null default now(),
  -- il super-admin sta fuori dalle agenzie; tutti gli altri dentro una
  constraint utenti_livello_coerente check ((ruolo = 'super_admin') = (agenzia_id is null))
);
create index utenti_agenzia_id_idx on gestiquot.utenti (agenzia_id);

-- Helper per le policy: security definer per non ricadere nella RLS di utenti.
create function gestiquot.mio_ruolo() returns text
language sql stable security definer set search_path = '' as $$
  select u.ruolo
  from gestiquot.utenti u
  left join gestiquot.agenzie a on a.id = u.agenzia_id
  where u.id = (select auth.uid())
    and u.attivo
    and (u.agenzia_id is null or a.attiva);
$$;

-- null se l'utente o la sua agenzia sono disattivati: tutte le policy di agenzia falliscono.
create function gestiquot.mia_agenzia() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.agenzia_id
  from gestiquot.utenti u
  join gestiquot.agenzie a on a.id = u.agenzia_id
  where u.id = (select auth.uid()) and u.attivo and a.attiva;
$$;

create function gestiquot.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select gestiquot.mio_ruolo()) = 'super_admin', false);
$$;

revoke execute on function gestiquot.mio_ruolo(), gestiquot.mia_agenzia(), gestiquot.is_super_admin() from public, anon;
grant execute on function gestiquot.mio_ruolo(), gestiquot.mia_agenzia(), gestiquot.is_super_admin() to authenticated;

-- RLS: agenzie
alter table gestiquot.agenzie enable row level security;

create policy agenzie_select on gestiquot.agenzie for select to authenticated
  using ((select gestiquot.is_super_admin()) or id = (select gestiquot.mia_agenzia()));
create policy agenzie_insert on gestiquot.agenzie for insert to authenticated
  with check ((select gestiquot.is_super_admin()));
create policy agenzie_update on gestiquot.agenzie for update to authenticated
  using ((select gestiquot.is_super_admin()))
  with check ((select gestiquot.is_super_admin()));
create policy agenzie_delete on gestiquot.agenzie for delete to authenticated
  using ((select gestiquot.is_super_admin()));

-- RLS: utenti
alter table gestiquot.utenti enable row level security;

create policy utenti_select on gestiquot.utenti for select to authenticated
  using (
    (select gestiquot.is_super_admin())
    or (id = (select auth.uid()) and (select gestiquot.mio_ruolo()) is not null)
    or (agenzia_id = (select gestiquot.mia_agenzia())
        and (select gestiquot.mio_ruolo()) in ('admin_agenzia', 'ufficio'))
  );
create policy utenti_insert on gestiquot.utenti for insert to authenticated
  with check (
    (select gestiquot.is_super_admin())
    or (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia')
  );
create policy utenti_update on gestiquot.utenti for update to authenticated
  using (
    (select gestiquot.is_super_admin())
    or (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia')
  )
  with check (
    (select gestiquot.is_super_admin())
    or (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia')
  );
create policy utenti_delete on gestiquot.utenti for delete to authenticated
  using (
    (select gestiquot.is_super_admin())
    or (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia')
  );
