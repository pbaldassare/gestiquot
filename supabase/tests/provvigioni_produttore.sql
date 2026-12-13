-- Il produttore vede le proprie provvigioni solo dalla vista, senza importi della compagnia.
-- Dati finti sempre annullati (rollback dall'eccezione finale). Esito 2026-12-13: tutti i 12 casi come atteso.
do $$
declare
  a uuid := gen_random_uuid();
  st uuid := gen_random_uuid(); p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid();
  comp uuid; cli uuid; pol1 uuid; pol2 uuid; q1 uuid; q2 uuid;
  esito text := ''; n int; x numeric;
begin
  insert into auth.users (id, email, aud, role)
  select u, u::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[st, p1, p2]) u;
  insert into gestiquot.agenzie (id, nome) values (a, 'Test A');
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (st, a, 'st', 'ufficio'), (p1, a, 'p1', 'produttore'), (p2, a, 'p2', 'produttore');
  insert into gestiquot.compagnie (agenzia_id, ragione_sociale) values (a, 'Comp A') returning id into comp;
  insert into gestiquot.compagnie_provvigioni (agenzia_id, compagnia_id, ramo_id, percentuale) values (a, comp, 1, 10);
  insert into gestiquot.clienti (agenzia_id, tipo, nome, produttore_id) values (a, 'privato', 'Uno', p1) returning id into cli;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza)
    values (a, 'P1', cli, comp, 1, p1, '2026-01-01', '2027-01-01') returning id into pol1;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza)
    values (a, 'P2', cli, comp, 1, p2, '2026-01-01', '2027-01-01') returning id into pol2;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol1, 1, '2026-01-01', '2027-01-01', 500) returning id into q1;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol2, 1, '2026-01-01', '2027-01-01', 700) returning id into q2;
  insert into gestiquot.provvigioni (agenzia_id, quietanza_id, produttore_id, importo_compagnia, percentuale_produttore, importo_produttore)
    values (a, q1, p1, 50, 30, 15), (a, q2, p2, 70, 30, 21);

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.provvigioni; esito := esito || format('p1 tabella provvigioni=%s(att 0) ', n);
  select count(*) into n from gestiquot.compagnie_provvigioni; esito := esito || format('p1 percentuali compagnie=%s(att 0) ', n);
  select count(*), max(importo_compagnia) into n, x from gestiquot.provvigioni_polizza;
  esito := esito || format('p1 vista=%s(att 1) importo compagnia=%s(att null) ', n, coalesce(x::text, 'null'));
  select importo_produttore into x from gestiquot.provvigioni_polizza where polizza_id = pol1; esito := esito || format('p1 suo importo=%s(att 15.00) ', x);
  begin update gestiquot.provvigioni_polizza set importo_produttore = 999; esito := esito || 'p1 upd vista=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'p1 upd vista=bloccato ok '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', st, 'role', 'authenticated')::text, true);
  select count(*), sum(importo_compagnia) into n, x from gestiquot.provvigioni_polizza; esito := esito || format('st vista=%s(att 2) compagnia=%s(att 120.00) ', n, x);
  select count(*) into n from gestiquot.provvigioni; esito := esito || format('st tabella=%s(att 2) ', n);
  select count(*) into n from gestiquot.compagnie_provvigioni; esito := esito || format('st percentuali=%s(att 1) ', n);

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.provvigioni_polizza; esito := esito || format('estraneo vista=%s(att 0) ', n);

  execute 'set local role anon';
  begin select count(*) into n from gestiquot.provvigioni_polizza; esito := esito || 'anon=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'anon=bloccato ok '; end;

  raise exception 'ESITO (rollback): %', esito;
end $$;
