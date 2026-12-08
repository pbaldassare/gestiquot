-- Impostazioni agenzia (dati anagrafici modificabili dall'admin), conti correnti, collegamento dei rinnovi.

-- 1. Dati dell'agenzia: l'admin li cambia solo tramite aggiorna_dati_agenzia(); «attiva» resta del super-admin.
alter table gestiquot.agenzie
  add column codice_fiscale text,
  add column indirizzo      text,
  add column cap            text,
  add column comune         text,
  add column provincia      text,
  add column telefono       text,
  add column pec            text;

create function gestiquot.aggiorna_dati_agenzia(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nome text := nullif(trim(p ->> 'nome'), '');
  v_piva text := nullif(trim(p ->> 'partita_iva'), '');
begin
  if gestiquot.mio_ruolo() is distinct from 'admin_agenzia' then
    raise exception 'Solo l''admin dell''agenzia può modificarne i dati.' using errcode = '42501';
  end if;
  if v_nome is null then raise exception 'Il nome dell''agenzia è obbligatorio.' using errcode = '22023'; end if;
  if v_piva is not null and v_piva !~ '^\d{11}$' then raise exception 'La partita IVA deve avere 11 cifre.' using errcode = '22023'; end if;
  update gestiquot.agenzie set
    nome           = v_nome,
    partita_iva    = v_piva,
    codice_fiscale = nullif(upper(trim(p ->> 'codice_fiscale')), ''),
    email          = nullif(trim(p ->> 'email'), ''),
    pec            = nullif(trim(p ->> 'pec'), ''),
    telefono       = nullif(trim(p ->> 'telefono'), ''),
    indirizzo      = nullif(trim(p ->> 'indirizzo'), ''),
    cap            = nullif(trim(p ->> 'cap'), ''),
    comune         = nullif(trim(p ->> 'comune'), ''),
    provincia      = nullif(upper(trim(p ->> 'provincia')), '')
  where id = gestiquot.mia_agenzia();
end;
$$;
revoke execute on function gestiquot.aggiorna_dati_agenzia(jsonb) from public, anon;
grant execute on function gestiquot.aggiorna_dati_agenzia(jsonb) to authenticated;

-- 2. Conti correnti dell'agenzia.
create function gestiquot.iban_valido(p text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare s text; r int := 0; c text;
begin
  if p is null or p !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' then return false; end if;
  if left(p, 2) = 'IT' and length(p) <> 27 then return false; end if;
  s := substr(p, 5) || left(p, 4);
  foreach c in array regexp_split_to_array(s, '') loop
    r := ((r::text || case when c ~ '[0-9]' then c else (ascii(c) - 55)::text end)::bigint % 97)::int;
  end loop;
  return r = 1;
end;
$$;

create table gestiquot.conti_correnti (
  id           uuid primary key default gen_random_uuid(),
  agenzia_id   uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  nome         text not null check (length(trim(nome)) > 0),
  banca        text,
  iban         text not null check (gestiquot.iban_valido(iban)),
  intestatario text,
  attivo       boolean not null default true,
  predefinito  boolean not null default false,
  creato_il    timestamptz not null default now(),
  unique (agenzia_id, id),
  unique (agenzia_id, iban)
);
create unique index conti_correnti_un_predefinito on gestiquot.conti_correnti (agenzia_id) where predefinito;

-- IBAN senza spazi e maiuscolo; un solo conto predefinito per agenzia.
create function gestiquot.conti_correnti_normalizza() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.iban := upper(regexp_replace(coalesce(new.iban, ''), '\s', '', 'g'));
  if new.predefinito then
    update gestiquot.conti_correnti set predefinito = false
    where agenzia_id = new.agenzia_id and predefinito and id <> new.id;
  end if;
  return new;
end;
$$;
create trigger conti_correnti_normalizza before insert or update on gestiquot.conti_correnti
  for each row execute function gestiquot.conti_correnti_normalizza();

alter table gestiquot.conti_correnti enable row level security;
create policy conti_correnti_select on gestiquot.conti_correnti for select to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy conti_correnti_insert on gestiquot.conti_correnti for insert to authenticated
  with check (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia');
create policy conti_correnti_update on gestiquot.conti_correnti for update to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia')
  with check (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia');
create policy conti_correnti_delete on gestiquot.conti_correnti for delete to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.mio_ruolo()) = 'admin_agenzia');

-- Ogni movimento appartiene a un conto; un conto usato non si cancella (si disattiva).
alter table gestiquot.movimenti_bancari
  add column conto_id uuid,
  add foreign key (agenzia_id, conto_id) references gestiquot.conti_correnti (agenzia_id, id);  -- no action: blocca la cancellazione di un conto usato, non quella dell agenzia
create index movimenti_bancari_conto_id_idx on gestiquot.movimenti_bancari (conto_id);

-- 3. Rinnovi: la polizza rinnovata punta all'annualità precedente.
alter table gestiquot.polizze
  add column rinnova_id uuid,
  add foreign key (agenzia_id, rinnova_id) references gestiquot.polizze (agenzia_id, id);
create index polizze_rinnova_id_idx on gestiquot.polizze (rinnova_id);
create index if not exists polizze_sostituisce_id_idx on gestiquot.polizze (sostituisce_id);
