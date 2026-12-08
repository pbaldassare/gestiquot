-- Prova di impostazioni agenzia e conti correnti. Dati finti sempre annullati (rollback dall'eccezione finale).
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  adm_a uuid := gen_random_uuid(); uff_a uuid := gen_random_uuid(); prod_a uuid := gen_random_uuid(); adm_b uuid := gen_random_uuid();
  iban1 text := 'IT60X0542811101000000123456'; iban2 text := 'IT42L1234512345123456789012';
  c1 uuid; c2 uuid; esito text := ''; n int; t text;
begin
  insert into auth.users (id, email, aud, role)
  select x, x::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[adm_a, uff_a, prod_a, adm_b]) x;
  insert into gestiquot.agenzie (id, nome) values (a, 'Test A'), (b, 'Test B');
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values
    (adm_a, a, 'adm_a', 'admin_agenzia'), (uff_a, a, 'uff_a', 'ufficio'), (prod_a, a, 'prod_a', 'produttore'), (adm_b, b, 'adm_b', 'admin_agenzia');
  esito := esito || format('iban ok=%s(att t) iban errato=%s(att f) ', gestiquot.iban_valido(iban1), gestiquot.iban_valido('IT61X0542811101000000123456'));

  execute 'set local role authenticated';

  -- admin A: crea conti, uno solo predefinito, IBAN normalizzato
  perform set_config('request.jwt.claims', json_build_object('sub', adm_a, 'role', 'authenticated')::text, true);
  insert into gestiquot.conti_correnti (nome, iban, predefinito) values ('Primo', 'it60 x054 2811 1010 0000 0123 456', true) returning id into c1;
  insert into gestiquot.conti_correnti (nome, iban, predefinito) values ('Secondo', iban2, true) returning id into c2;
  select count(*) into n from gestiquot.conti_correnti where predefinito; esito := esito || format('adm_a predefiniti=%s(att 1) ', n);
  select iban into t from gestiquot.conti_correnti where id = c1; esito := esito || format('adm_a iban normalizzato=%s ', t = iban1);
  begin insert into gestiquot.conti_correnti (nome, iban) values ('Errato', 'IT00X0000000000000000000000'); esito := esito || 'adm_a iban errato=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'adm_a iban errato=bloccato ok '; end;
  begin insert into gestiquot.conti_correnti (nome, iban) values ('Doppio', iban2); esito := esito || 'adm_a iban doppio=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'adm_a iban doppio=bloccato ok '; end;
  insert into gestiquot.movimenti_bancari (data_operazione, importo, conto_id) values (current_date, 100, c1);
  begin delete from gestiquot.conti_correnti where id = c1; esito := esito || 'adm_a cancella conto usato=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'adm_a cancella conto usato=bloccato ok '; end;
  perform gestiquot.aggiorna_dati_agenzia('{"nome":"Test A Nuovo","comune":"Roma","provincia":"rm"}');
  select nome || '/' || provincia into t from gestiquot.agenzie where id = a; esito := esito || format('adm_a dati=%s(att Test A Nuovo/RM) ', t);
  update gestiquot.agenzie set attiva = false where id = a; get diagnostics n = row_count; esito := esito || format('adm_a disattiva agenzia=%s(att 0) ', n);

  -- ufficio A: legge i conti ma non li cambia, non cambia i dati agenzia
  perform set_config('request.jwt.claims', json_build_object('sub', uff_a, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.conti_correnti; esito := esito || format('uff_a conti=%s(att 2) ', n);
  begin insert into gestiquot.conti_correnti (nome, iban) values ('X', 'IT20Z9876598765000000000777'); esito := esito || 'uff_a ins conto=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'uff_a ins conto=bloccato ok '; end;
  update gestiquot.conti_correnti set nome = 'Hack' where id = c1; get diagnostics n = row_count; esito := esito || format('uff_a upd conto=%s(att 0) ', n);
  begin perform gestiquot.aggiorna_dati_agenzia('{"nome":"Hack"}'); esito := esito || 'uff_a dati agenzia=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'uff_a dati agenzia=bloccato ok '; end;

  -- produttore A: niente conti
  perform set_config('request.jwt.claims', json_build_object('sub', prod_a, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.conti_correnti; esito := esito || format('prod_a conti=%s(att 0) ', n);

  -- admin B: non vede né tocca i conti di A
  perform set_config('request.jwt.claims', json_build_object('sub', adm_b, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.conti_correnti; esito := esito || format('adm_b conti=%s(att 0) ', n);
  update gestiquot.conti_correnti set nome = 'Hack' where id = c1; get diagnostics n = row_count; esito := esito || format('adm_b upd conto A=%s(att 0) ', n);
  perform gestiquot.aggiorna_dati_agenzia('{"nome":"Solo B"}');
  select count(*) into n from gestiquot.agenzie where nome = 'Solo B' and id = b; esito := esito || format('adm_b aggiorna solo B=%s(att 1) ', n);

  raise exception 'ESITO (rollback): %', esito;
end $$;
