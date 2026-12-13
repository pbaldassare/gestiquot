-- Anagrafica produttori, collegamento all'utente e statistiche.
-- Dati finti sempre annullati (rollback dall'eccezione finale).
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  st uuid := gen_random_uuid(); p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); sa uuid := gen_random_uuid();
  senza uuid; comp uuid; cli uuid; cli2 uuid; pol uuid; q uuid;
  esito text := ''; n int; j jsonb;
begin
  insert into auth.users (id, email, aud, role)
  select u, u::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[st, p1, p2, sa]) u;
  insert into gestiquot.agenzie (id, nome) values (a, 'Test A'), (b, 'Test B');
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (st, a, 'st', 'ufficio'), (p1, a, 'p1', 'produttore'), (sa, null, 'sa', 'super_admin');
  select count(*) into n from gestiquot.produttori where utente_id = p1; esito := esito || format('invito crea anagrafica=%s(att 1) ', n);

  -- produttore registrato senza account, poi invitato con la stessa email: si aggancia, non si duplica
  insert into gestiquot.produttori (agenzia_id, nome, email) values (a, 'Senza Account', 'P2@x.test') returning id into senza;
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (p2, a, 'p2@x.test', 'produttore');
  select count(*) into n from gestiquot.produttori where agenzia_id = a; esito := esito || format('produttori=%s(att 2) ', n);
  select count(*) into n from gestiquot.produttori where id = senza and utente_id = p2; esito := esito || format('agganciato=%s(att 1) ', n);

  insert into gestiquot.compagnie (agenzia_id, ragione_sociale) values (a, 'Comp A') returning id into comp;
  insert into gestiquot.clienti (agenzia_id, tipo, nome, produttore_id) values (a, 'privato', 'Uno', p1) returning id into cli;
  insert into gestiquot.clienti (agenzia_id, tipo, nome, produttore_id) values (a, 'privato', 'Due', senza) returning id into cli2;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza, premio_lordo)
    values (a, 'P1', cli, comp, 1, p1, current_date - 10, current_date + 20, 100) returning id into pol;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza, premio_lordo)
    values (a, 'P2', cli2, comp, 1, senza, current_date - 10, current_date + 300, 250);
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol, 1, current_date - 10, current_date + 20, 100) returning id into q;
  insert into gestiquot.provvigioni (agenzia_id, quietanza_id, produttore_id, importo_compagnia, percentuale_produttore, importo_produttore) values (a, q, p1, 50, 30, 15);
  begin insert into gestiquot.clienti (agenzia_id, tipo, nome, produttore_id) values (b, 'privato', 'X', p1); esito := esito || 'produttore di altra agenzia=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'produttore di altra agenzia=bloccato ok '; end;

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.produttori; esito := esito || format('p1 vede produttori=%s(att 1) ', n);
  select count(*) into n from gestiquot.polizze; esito := esito || format('p1 polizze=%s(att 1) ', n);
  select count(*) into n from gestiquot.provvigioni_polizza; esito := esito || format('p1 provvigioni=%s(att 1) ', n);
  j := gestiquot.panoramica();
  esito := esito || format('p1 panoramica premi=%s(att 100.00) scad30=%s(att 1) ritardo=%s(att 1) da pagare=%s(att 15.00) ', j->>'premi_in_vigore', j->>'in_scadenza_30', j->'rate_in_ritardo'->>'n', j->>'provvigioni_da_pagare');
  begin update gestiquot.produttori set provvigione_pct = 99 where id = p1; get diagnostics n = row_count; esito := esito || format('p1 si alza la percentuale=%s righe(att 0) ', n);
  exception when others then esito := esito || 'p1 si alza la percentuale=bloccato ok '; end;
  begin perform * from gestiquot.statistiche_piattaforma(); esito := esito || 'p1 statistiche piattaforma=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'p1 statistiche piattaforma=bloccato ok '; end;

  -- l'ex «senza account» ora vede il portafoglio che gli era stato assegnato
  perform set_config('request.jwt.claims', json_build_object('sub', p2, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.clienti; esito := esito || format('p2 clienti=%s(att 1) ', n);
  select count(*) into n from gestiquot.provvigioni_polizza; esito := esito || format('p2 provvigioni=%s(att 0) ', n);

  perform set_config('request.jwt.claims', json_build_object('sub', st, 'role', 'authenticated')::text, true);
  j := gestiquot.panoramica();
  esito := esito || format('st panoramica premi=%s(att 350.00) polizze=%s(att 2) produttori=%s(att 2) mesi=%s(att 12) ', j->>'premi_in_vigore', j->>'polizze_attive', jsonb_array_length(j->'per_produttore'), jsonb_array_length(j->'andamento'));
  select count(*) into n from gestiquot.produttori; esito := esito || format('st produttori=%s(att 2) ', n);

  perform set_config('request.jwt.claims', json_build_object('sub', sa, 'role', 'authenticated')::text, true);
  select polizze_attive into n from gestiquot.statistiche_piattaforma() where id = a; esito := esito || format('sa statistiche polizze A=%s(att 2) ', n);

  execute 'set local role anon';
  begin select count(*) into n from gestiquot.produttori; esito := esito || format('anon produttori=%s(att 0 o bloccato) ', n);
  exception when others then esito := esito || 'anon=bloccato ok '; end;
  begin j := gestiquot.panoramica(); esito := esito || 'anon panoramica=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'anon panoramica=bloccato ok '; end;

  raise exception 'ESITO (rollback): %', esito;
end $$;
