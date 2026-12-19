create schema if not exists gestiquot_riservato;
revoke all on schema gestiquot_riservato from public,anon,authenticated;
create table gestiquot_riservato.copie_agenzia (
 id uuid primary key default gen_random_uuid(), agenzia_id uuid not null, creato_il timestamptz not null default now(), contenuto jsonb not null
);
create table gestiquot_riservato.omnia_lotti (
 agenzia_id uuid not null, periodo date not null, fonte text not null, blocco integer not null,
 dati jsonb not null check (jsonb_typeof(dati)='array'), creato_il timestamptz not null default now(),
 primary key (agenzia_id,periodo,fonte,blocco)
);
alter table gestiquot_riservato.copie_agenzia enable row level security;
alter table gestiquot_riservato.omnia_lotti enable row level security;
revoke all on all tables in schema gestiquot_riservato from public,anon,authenticated;
