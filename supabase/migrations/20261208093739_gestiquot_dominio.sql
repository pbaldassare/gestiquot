-- Tabelle di dominio Gestiquot (design/PROGETTO.md).
-- Regole: ogni tabella d'agenzia ha agenzia_id con default = agenzia di chi è loggato;
-- i riferimenti tra tabelle sono chiavi composte (agenzia_id, id) così un record non può puntare a un'altra agenzia.

-- Helper: staff d'agenzia (admin o ufficio) attivo.
create function gestiquot.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select gestiquot.mio_ruolo()) in ('admin_agenzia', 'ufficio'), false);
$$;
revoke execute on function gestiquot.is_staff() from public, anon;
grant execute on function gestiquot.is_staff() to authenticated;

-- Utenti: chiave composta per i riferimenti ai produttori + percentuale del produttore.
alter table gestiquot.utenti add constraint utenti_agenzia_id_id_key unique (agenzia_id, id);
alter table gestiquot.utenti add column provvigione_pct numeric(5,2) check (provvigione_pct between 0 and 100);

-- Rami: elenco unico per tutte le agenzie (sola lettura dall'app).
create table gestiquot.rami (
  id     smallint primary key,
  codice text not null unique,
  nome   text not null
);
insert into gestiquot.rami (id, codice, nome) values
  (1, 'RCA', 'RC Auto'), (2, 'ARD', 'Incendio e furto auto'), (3, 'INF', 'Infortuni'), (4, 'MAL', 'Malattia'),
  (5, 'INC', 'Incendio'), (6, 'RCG', 'RC Generale'), (7, 'FUR', 'Furto'), (8, 'TUT', 'Tutela legale'),
  (9, 'CAU', 'Cauzioni'), (10, 'MUL', 'Multirischi abitazione'), (11, 'VIT', 'Vita'), (12, 'TRA', 'Trasporti');

create table gestiquot.compagnie (
  id              uuid primary key default gen_random_uuid(),
  agenzia_id      uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  ragione_sociale text not null,
  codice          text,
  partita_iva     text,
  email           text,
  telefono        text,
  attiva          boolean not null default true,
  unique (agenzia_id, id)
);

create table gestiquot.compagnie_provvigioni (
  id           uuid primary key default gen_random_uuid(),
  agenzia_id   uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  compagnia_id uuid not null,
  ramo_id      smallint not null references gestiquot.rami (id),
  percentuale  numeric(5,2) not null check (percentuale between 0 and 100),
  unique (compagnia_id, ramo_id),
  foreign key (agenzia_id, compagnia_id) references gestiquot.compagnie (agenzia_id, id) on delete cascade
);

create table gestiquot.classi_clienti (
  id         uuid primary key default gen_random_uuid(),
  agenzia_id uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  nome       text not null,
  colore     text not null default '#64748b',
  regola     text not null default 'manuale' check (regola in ('manuale', 'premio', 'numero_polizze')),
  soglia     numeric(12,2),
  ordine     smallint not null default 0,
  unique (agenzia_id, id)
);

create table gestiquot.clienti (
  id              uuid primary key default gen_random_uuid(),
  agenzia_id      uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  tipo            text not null check (tipo in ('privato', 'azienda', 'ente')),
  nome            text,
  cognome         text,
  ragione_sociale text,
  denominazione   text generated always as (coalesce(ragione_sociale, trim(coalesce(cognome, '') || ' ' || coalesce(nome, '')))) stored,
  codice_fiscale  text,
  partita_iva     text,
  email           text,
  telefono        text,
  indirizzo       text,
  cap             text,
  comune          text,
  provincia       text,
  produttore_id   uuid,
  classe_id       uuid,
  external_id     text,
  creato_il       timestamptz not null default now(),
  unique (agenzia_id, id),
  unique (agenzia_id, external_id),
  foreign key (agenzia_id, produttore_id) references gestiquot.utenti (agenzia_id, id),
  foreign key (agenzia_id, classe_id) references gestiquot.classi_clienti (agenzia_id, id)
);

create table gestiquot.polizze (
  id              uuid primary key default gen_random_uuid(),
  agenzia_id      uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  numero          text not null,
  cliente_id      uuid not null,
  compagnia_id    uuid not null,
  ramo_id         smallint not null references gestiquot.rami (id),
  produttore_id   uuid,
  decorrenza      date not null,
  scadenza        date not null,
  premio_lordo    numeric(12,2) not null default 0,
  premio_netto    numeric(12,2) not null default 0,
  frazionamento   text not null default 'annuale' check (frazionamento in ('annuale', 'semestrale', 'quadrimestrale', 'trimestrale', 'mensile', 'unico')),
  stato           text not null default 'attiva' check (stato in ('attiva', 'scaduta', 'annullata', 'sospesa', 'sostituita')),
  tipo            text not null default 'nuova' check (tipo in ('nuova', 'rinnovo')),
  targa           text,
  note            text,
  sostituisce_id  uuid,            -- sostituzione: questa polizza sostituisce ed estingue l'altra
  external_id     text,
  creata_il       timestamptz not null default now(),
  check (scadenza >= decorrenza),
  unique (agenzia_id, id),
  unique (agenzia_id, numero, compagnia_id),
  unique (agenzia_id, external_id),
  foreign key (agenzia_id, cliente_id) references gestiquot.clienti (agenzia_id, id),
  foreign key (agenzia_id, compagnia_id) references gestiquot.compagnie (agenzia_id, id),
  foreign key (agenzia_id, produttore_id) references gestiquot.utenti (agenzia_id, id),
  foreign key (agenzia_id, sostituisce_id) references gestiquot.polizze (agenzia_id, id)
);

create table gestiquot.quietanze (
  id           uuid primary key default gen_random_uuid(),
  agenzia_id   uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  polizza_id   uuid not null,
  numero_rata  smallint not null,
  dal          date not null,
  al           date not null,
  premio_lordo numeric(12,2) not null,
  stato        text not null default 'da_incassare' check (stato in ('da_incassare', 'incassata', 'annullata', 'sospesa')),
  data_incasso date,
  external_id  text,
  unique (agenzia_id, id),
  unique (polizza_id, numero_rata),
  unique (agenzia_id, external_id),
  foreign key (agenzia_id, polizza_id) references gestiquot.polizze (agenzia_id, id) on delete cascade
);

create table gestiquot.sospensioni (
  id                 uuid primary key default gen_random_uuid(),
  agenzia_id         uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  polizza_id         uuid not null,
  data_sospensione   date not null,
  data_riattivazione date,
  motivo             text,
  quietanze_congelate jsonb not null default '[]',  -- periodi, premi e stati al momento della sospensione
  foreign key (agenzia_id, polizza_id) references gestiquot.polizze (agenzia_id, id) on delete cascade
);

create table gestiquot.storni (
  id                 uuid primary key default gen_random_uuid(),
  agenzia_id         uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  polizza_id         uuid not null,
  quietanza_id       uuid,
  data               date not null,
  causale            text not null,
  motivo             text,
  importo_rimborsato numeric(12,2) not null default 0,
  gia_incassata      boolean not null default false,
  foreign key (agenzia_id, polizza_id) references gestiquot.polizze (agenzia_id, id) on delete cascade,
  foreign key (agenzia_id, quietanza_id) references gestiquot.quietanze (agenzia_id, id)
);

create table gestiquot.sinistri (
  id               uuid primary key default gen_random_uuid(),
  agenzia_id       uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  numero           text not null,
  polizza_id       uuid not null,
  data_accadimento date not null,
  data_denuncia    date not null,
  tipo             text not null,
  stato            text not null default 'aperto' check (stato in ('aperto', 'in_istruttoria', 'liquidato', 'respinto', 'chiuso_senza_seguito')),
  riserva          numeric(12,2) not null default 0,
  liquidato        numeric(12,2) not null default 0,
  descrizione      text,
  unique (agenzia_id, id),
  unique (agenzia_id, numero),
  foreign key (agenzia_id, polizza_id) references gestiquot.polizze (agenzia_id, id)
);

create table gestiquot.sinistri_eventi (
  id          uuid primary key default gen_random_uuid(),
  agenzia_id  uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  sinistro_id uuid not null,
  data        date not null,
  descrizione text not null,
  foreign key (agenzia_id, sinistro_id) references gestiquot.sinistri (agenzia_id, id) on delete cascade
);

create table gestiquot.provvigioni (
  id                      uuid primary key default gen_random_uuid(),
  agenzia_id              uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  quietanza_id            uuid not null,
  produttore_id           uuid,
  importo_compagnia       numeric(12,2) not null,   -- provvigione attesa dalla compagnia
  incassata_da_compagnia  boolean not null default false,
  percentuale_produttore  numeric(5,2),
  importo_produttore      numeric(12,2) not null default 0,
  stato_produttore        text not null default 'da_pagare' check (stato_produttore in ('da_pagare', 'pagata')),
  data_pagamento          date,
  unique (quietanza_id),
  foreign key (agenzia_id, quietanza_id) references gestiquot.quietanze (agenzia_id, id) on delete cascade,
  foreign key (agenzia_id, produttore_id) references gestiquot.utenti (agenzia_id, id)
);

create table gestiquot.movimenti_bancari (
  id             uuid primary key default gen_random_uuid(),
  agenzia_id     uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  data_operazione date not null,
  data_valuta    date,
  importo        numeric(12,2) not null,
  ordinante      text,
  causale        text,
  stato          text not null default 'importato' check (stato in ('importato', 'abbinato', 'ricongiunto', 'contabilizzato')),
  cliente_id     uuid,
  external_id    text,
  unique (agenzia_id, id),
  unique (agenzia_id, external_id),
  foreign key (agenzia_id, cliente_id) references gestiquot.clienti (agenzia_id, id)
);

-- Un movimento può coprire più quietanze.
create table gestiquot.movimenti_quietanze (
  id           uuid primary key default gen_random_uuid(),
  agenzia_id   uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  movimento_id uuid not null,
  quietanza_id uuid not null,
  importo      numeric(12,2) not null,
  unique (movimento_id, quietanza_id),
  foreign key (agenzia_id, movimento_id) references gestiquot.movimenti_bancari (agenzia_id, id) on delete cascade,
  foreign key (agenzia_id, quietanza_id) references gestiquot.quietanze (agenzia_id, id) on delete cascade
);

-- Indici per policy e collegamenti.
create index on gestiquot.compagnie (agenzia_id);
create index on gestiquot.compagnie_provvigioni (agenzia_id);
create index on gestiquot.classi_clienti (agenzia_id);
create index on gestiquot.clienti (agenzia_id, produttore_id);
create index on gestiquot.clienti (agenzia_id, denominazione);
create index on gestiquot.polizze (agenzia_id, produttore_id);
create index on gestiquot.polizze (agenzia_id, cliente_id);
create index on gestiquot.polizze (agenzia_id, scadenza);
create index on gestiquot.quietanze (agenzia_id, polizza_id);
create index on gestiquot.sospensioni (agenzia_id, polizza_id);
create index on gestiquot.storni (agenzia_id, polizza_id);
create index on gestiquot.sinistri (agenzia_id, polizza_id);
create index on gestiquot.sinistri_eventi (agenzia_id, sinistro_id);
create index on gestiquot.provvigioni (agenzia_id, produttore_id);
create index on gestiquot.movimenti_bancari (agenzia_id, stato);
create index on gestiquot.movimenti_quietanze (agenzia_id, movimento_id);

-- RLS: rami in sola lettura per chi è abilitato.
alter table gestiquot.rami enable row level security;
create policy rami_select on gestiquot.rami for select to authenticated using ((select gestiquot.mio_ruolo()) is not null);

-- RLS: tabelle d'agenzia. Lo staff scrive; la lettura del produttore dipende dalla tabella.
do $$
declare
  t text;
  lettura text;
  -- condizione di lettura aggiuntiva per il produttore (oltre allo staff)
  produttore jsonb := jsonb_build_object(
    'compagnie',             'true',
    'compagnie_provvigioni', 'true',
    'classi_clienti',        'true',
    'clienti',               'produttore_id = (select auth.uid())',
    'polizze',               'produttore_id = (select auth.uid())',
    'quietanze',             'exists (select 1 from gestiquot.polizze p where p.id = polizza_id)',
    'sinistri',              'exists (select 1 from gestiquot.polizze p where p.id = polizza_id)',
    'sinistri_eventi',       'exists (select 1 from gestiquot.sinistri s where s.id = sinistro_id)',
    'provvigioni',           'produttore_id = (select auth.uid())',
    'sospensioni',           'false',
    'storni',                'false',
    'movimenti_bancari',     'false',
    'movimenti_quietanze',   'false'
  );
begin
  for t in select jsonb_object_keys(produttore) loop
    lettura := format('agenzia_id = (select gestiquot.mia_agenzia()) and ((select gestiquot.is_staff()) or (%s))', produttore ->> t);
    execute format('alter table gestiquot.%I enable row level security', t);
    execute format('create policy %I on gestiquot.%I for select to authenticated using (%s)', t || '_select', t, lettura);
    execute format('create policy %I on gestiquot.%I for insert to authenticated with check (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()))', t || '_insert', t);
    execute format('create policy %I on gestiquot.%I for update to authenticated using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff())) with check (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()))', t || '_update', t);
    execute format('create policy %I on gestiquot.%I for delete to authenticated using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()))', t || '_delete', t);
  end loop;
end $$;

-- Dotazione di partenza di ogni nuova agenzia.
create function gestiquot.dotazione_agenzia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into gestiquot.classi_clienti (agenzia_id, nome, colore, regola, soglia, ordine) values
    (new.id, 'Top', '#16a34a', 'premio', 5000, 1),
    (new.id, 'Standard', '#2563eb', 'manuale', null, 2),
    (new.id, 'Da sviluppare', '#d97706', 'manuale', null, 3);
  return new;
end $$;
revoke execute on function gestiquot.dotazione_agenzia() from public, anon, authenticated;
create trigger agenzie_dotazione after insert on gestiquot.agenzie for each row execute function gestiquot.dotazione_agenzia();
