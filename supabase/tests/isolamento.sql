-- Prova di isolamento tra agenzie. Crea dati finti e li annulla sempre (l'eccezione finale fa rollback).
-- Esegui l'intero blocco: il messaggio d'errore "ESITO (rollback): ..." riporta ogni caso con il valore atteso.
-- Esito 2026-12-08: tutti i 15 casi come atteso.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  sa uuid := gen_random_uuid(); adm_a uuid := gen_random_uuid(); uff_a uuid := gen_random_uuid();
  prod_a uuid := gen_random_uuid(); adm_b uuid := gen_random_uuid(); adm_c uuid := gen_random_uuid();
  esito text := ''; n int;
begin
  insert into auth.users (id, email, aud, role)
  select x, x::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[sa, adm_a, uff_a, prod_a, adm_b, adm_c]) x;
  insert into gestiquot.agenzie (id, nome, attiva) values (a, 'Test A', true), (b, 'Test B', true), (c, 'Test C', false);
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values
    (sa, null, 'sa', 'super_admin'), (adm_a, a, 'adm_a', 'admin_agenzia'), (uff_a, a, 'uff_a', 'ufficio'),
    (prod_a, a, 'prod_a', 'produttore'), (adm_b, b, 'adm_b', 'admin_agenzia'), (adm_c, c, 'adm_c', 'admin_agenzia');

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', adm_a, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.agenzie; esito := esito || format('adm_a agenzie=%s(att 1) ', n);
  select count(*) into n from gestiquot.utenti; esito := esito || format('adm_a utenti=%s(att 3) ', n);
  update gestiquot.agenzie set nome = 'x' where id = a; get diagnostics n = row_count; esito := esito || format('adm_a upd agenzia=%s(att 0) ', n);
  begin insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (adm_c, b, 'x', 'ufficio'); esito := esito || 'adm_a ins in B=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'adm_a ins in B=bloccato ok '; end;
  begin update gestiquot.utenti set agenzia_id = b where id = uff_a; get diagnostics n = row_count; esito := esito || format('adm_a sposta in B=%s(ERRORE) ', n);
  exception when others then esito := esito || 'adm_a sposta in B=bloccato ok '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', prod_a, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.utenti; esito := esito || format('prod_a utenti=%s(att 1) ', n);

  perform set_config('request.jwt.claims', json_build_object('sub', uff_a, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.utenti; esito := esito || format('uff_a utenti=%s(att 3) ', n);
  begin insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (adm_c, a, 'x', 'ufficio'); esito := esito || 'uff_a ins=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'uff_a ins=bloccato ok '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', adm_b, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.utenti where agenzia_id = a; esito := esito || format('adm_b vede utenti A=%s(att 0) ', n);
  select count(*) into n from gestiquot.agenzie; esito := esito || format('adm_b agenzie=%s(att 1) ', n);

  perform set_config('request.jwt.claims', json_build_object('sub', adm_c, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.agenzie; esito := esito || format('adm_c(disatt) agenzie=%s(att 0) ', n);
  select count(*) into n from gestiquot.utenti; esito := esito || format('adm_c(disatt) utenti=%s(att 0) ', n);

  perform set_config('request.jwt.claims', json_build_object('sub', sa, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.agenzie where id in (a, b, c); esito := esito || format('sa agenzie test=%s(att 3) ', n);
  select count(*) into n from gestiquot.utenti where id in (sa, adm_a, uff_a, prod_a, adm_b, adm_c); esito := esito || format('sa utenti test=%s(att 6) ', n);

  execute 'set local role anon';
  begin select count(*) into n from gestiquot.agenzie; esito := esito || format('anon agenzie=%s(ERRORE) ', n);
  exception when others then esito := esito || 'anon=bloccato ok '; end;

  raise exception 'ESITO (rollback): %', esito;
end $$;
