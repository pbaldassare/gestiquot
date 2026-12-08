-- Applicata l'8/12/2026 sul progetto Supabase zbjmnnlojxprlogbnxef ("Consulbrokers e Gestiquot").
-- Spazio separato per Gestiquot: nessuna tabella in public, nessun accesso anonimo.
create schema if not exists gestiquot;
comment on schema gestiquot is 'Gestiquot: piattaforma multi-tenant agenzie/broker. Separato da Consulbrokers (public). Vedi gestiquot/design/PROGETTO.md';

revoke all on schema gestiquot from public, anon;
grant usage on schema gestiquot to authenticated, service_role;

-- Oggetti futuri: niente per anon; per authenticated decide la RLS (da attivare su ogni tabella).
alter default privileges in schema gestiquot revoke all on tables from public, anon;
alter default privileges in schema gestiquot grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema gestiquot grant all on tables to service_role;
alter default privileges in schema gestiquot revoke all on sequences from public, anon;
alter default privileges in schema gestiquot grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema gestiquot revoke execute on functions from public, anon;
alter default privileges in schema gestiquot grant execute on functions to authenticated, service_role;
