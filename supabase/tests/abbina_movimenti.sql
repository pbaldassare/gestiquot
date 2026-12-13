-- Abbinamento dei movimenti alle rate e doppioni al caricamento.
-- Dati finti sempre annullati (rollback dall'eccezione finale).
do $$
declare
  a uuid := gen_random_uuid(); st uuid := gen_random_uuid(); pr uuid := gen_random_uuid();
  comp uuid; c1 uuid; c2 uuid; pol1 uuid; pol2 uuid; q1 uuid; q2 uuid; q3 uuid; mov uuid;
  esito text := ''; n int; t text;
begin
  insert into auth.users (id, email, aud, role)
  select u, u::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[st, pr]) u;
  insert into gestiquot.agenzie (id, nome) values (a, 'Test A');
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (st, a, 'st', 'ufficio'), (pr, a, 'pr', 'produttore');
  insert into gestiquot.compagnie (agenzia_id, ragione_sociale) values (a, 'Comp') returning id into comp;
  insert into gestiquot.clienti (agenzia_id, tipo, nome) values (a, 'privato', 'Uno') returning id into c1;
  insert into gestiquot.clienti (agenzia_id, tipo, nome) values (a, 'privato', 'Due') returning id into c2;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, decorrenza, scadenza) values (a, 'P1', c1, comp, 1, '2026-01-01', '2027-01-01') returning id into pol1;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, decorrenza, scadenza) values (a, 'P2', c2, comp, 1, '2026-01-01', '2027-01-01') returning id into pol2;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol1, 1, '2026-01-01', '2026-07-01', 300) returning id into q1;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol1, 2, '2026-07-01', '2027-01-01', 300) returning id into q2;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol2, 1, '2026-01-01', '2027-01-01', 500) returning id into q3;
  insert into gestiquot.movimenti_bancari (agenzia_id, data_operazione, importo, ordinante, external_id) values (a, '2026-12-01', 600, 'UNO', 'x1') returning id into mov;

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  begin perform gestiquot.abbina_movimento(mov, c1, array[q1]); esito := esito || 'produttore abbina=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'produttore abbina=bloccato ok '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', st, 'role', 'authenticated')::text, true);
  -- stesso movimento ricaricato: il doppione viene ignorato
  insert into gestiquot.movimenti_bancari (data_operazione, importo, external_id) values ('2026-12-01', 600, 'x1') on conflict (agenzia_id, external_id) do nothing;
  get diagnostics n = row_count; esito := esito || format('doppione inserito=%s(att 0) ', n);

  begin perform gestiquot.abbina_movimento(mov, c1, array[q1, q3]); esito := esito || 'rata di altro cliente=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'rata di altro cliente=bloccato ok '; end;
  select stato into t from gestiquot.quietanze where id = q1; esito := esito || format('dopo errore q1=%s(att da_incassare) ', t);

  perform gestiquot.abbina_movimento(mov, c1, array[q1, q2]);
  select count(*) into n from gestiquot.quietanze where id in (q1, q2) and stato = 'incassata' and data_incasso = '2026-12-01'; esito := esito || format('rate incassate=%s(att 2) ', n);
  select count(*) into n from gestiquot.movimenti_quietanze where movimento_id = mov; esito := esito || format('collegamenti=%s(att 2) ', n);
  select stato || '/' || (cliente_id = c1)::text into t from gestiquot.movimenti_bancari where id = mov; esito := esito || format('movimento=%s(att abbinato/true) ', t);
  begin perform gestiquot.abbina_movimento(mov, c1, array[q1]); esito := esito || 'secondo abbinamento=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'secondo abbinamento=bloccato ok '; end;

  perform gestiquot.annulla_abbinamento(mov);
  select count(*) into n from gestiquot.quietanze where id in (q1, q2) and stato = 'da_incassare' and data_incasso is null; esito := esito || format('annullato: rate tornate=%s(att 2) ', n);
  select count(*) into n from gestiquot.movimenti_quietanze where movimento_id = mov; esito := esito || format('collegamenti=%s(att 0) ', n);
  select stato into t from gestiquot.movimenti_bancari where id = mov; esito := esito || format('movimento=%s(att importato) ', t);

  raise exception 'ESITO (rollback): %', esito;
end $$;
