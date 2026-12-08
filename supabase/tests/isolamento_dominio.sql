-- Prova di isolamento sulle tabelle di dominio. Dati finti sempre annullati (rollback dall'eccezione finale).
-- Esito 2026-12-08: tutti i 20 casi come atteso.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  st_a uuid := gen_random_uuid(); p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); st_b uuid := gen_random_uuid();
  comp_a uuid; comp_b uuid; cli1 uuid; cli2 uuid; cli_b uuid; pol1 uuid; pol2 uuid; sin1 uuid; mov uuid;
  esito text := ''; n int;
begin
  insert into auth.users (id, email, aud, role)
  select x, x::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[st_a, p1, p2, st_b]) x;
  insert into gestiquot.agenzie (id, nome) values (a, 'Test A'), (b, 'Test B');
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values
    (st_a, a, 'st_a', 'ufficio'), (p1, a, 'p1', 'produttore'), (p2, a, 'p2', 'produttore'), (st_b, b, 'st_b', 'admin_agenzia');
  insert into gestiquot.compagnie (agenzia_id, ragione_sociale) values (a, 'Comp A') returning id into comp_a;
  insert into gestiquot.compagnie (agenzia_id, ragione_sociale) values (b, 'Comp B') returning id into comp_b;
  insert into gestiquot.clienti (agenzia_id, tipo, nome, cognome, produttore_id) values (a, 'privato', 'Uno', 'Cliente', p1) returning id into cli1;
  insert into gestiquot.clienti (agenzia_id, tipo, nome, cognome, produttore_id) values (a, 'privato', 'Due', 'Cliente', p2) returning id into cli2;
  insert into gestiquot.clienti (agenzia_id, tipo, ragione_sociale) values (b, 'azienda', 'Cliente B Srl') returning id into cli_b;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza) values
    (a, 'P1', cli1, comp_a, 1, p1, '2026-01-01', '2027-01-01') returning id into pol1;
  insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza) values
    (a, 'P2', cli2, comp_a, 1, p2, '2026-01-01', '2027-01-01') returning id into pol2;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values
    (a, pol1, 1, '2026-01-01', '2027-01-01', 500), (a, pol2, 1, '2026-01-01', '2027-01-01', 700);
  insert into gestiquot.sinistri (agenzia_id, numero, polizza_id, data_accadimento, data_denuncia, tipo) values
    (a, 'S1', pol1, '2026-03-01', '2026-03-02', 'Urto') returning id into sin1;
  insert into gestiquot.sinistri (agenzia_id, numero, polizza_id, data_accadimento, data_denuncia, tipo) values
    (a, 'S2', pol2, '2026-03-01', '2026-03-02', 'Urto');
  insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (a, sin1, '2026-03-02', 'Denuncia');
  insert into gestiquot.movimenti_bancari (agenzia_id, data_operazione, importo, ordinante) values (a, '2026-01-05', 500, 'X') returning id into mov;
  select count(*) into n from gestiquot.classi_clienti where agenzia_id = a; esito := esito || format('classi default A=%s(att 3) ', n);

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.clienti; esito := esito || format('p1 clienti=%s(att 1) ', n);
  select count(*) into n from gestiquot.polizze; esito := esito || format('p1 polizze=%s(att 1) ', n);
  select count(*) into n from gestiquot.quietanze; esito := esito || format('p1 quietanze=%s(att 1) ', n);
  select count(*) into n from gestiquot.sinistri; esito := esito || format('p1 sinistri=%s(att 1) ', n);
  select count(*) into n from gestiquot.sinistri_eventi; esito := esito || format('p1 eventi=%s(att 1) ', n);
  select count(*) into n from gestiquot.movimenti_bancari; esito := esito || format('p1 movimenti=%s(att 0) ', n);
  select count(*) into n from gestiquot.compagnie; esito := esito || format('p1 compagnie=%s(att 1) ', n);
  select count(*) into n from gestiquot.rami; esito := esito || format('p1 rami=%s(att 12) ', n);
  begin insert into gestiquot.clienti (tipo, nome) values ('privato', 'X'); esito := esito || 'p1 ins cliente=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'p1 ins cliente=bloccato ok '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', st_a, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.clienti; esito := esito || format('st_a clienti=%s(att 2) ', n);
  select count(*) into n from gestiquot.movimenti_bancari; esito := esito || format('st_a movimenti=%s(att 1) ', n);
  insert into gestiquot.clienti (tipo, nome) values ('privato', 'Default');
  select count(*) into n from gestiquot.clienti where nome = 'Default' and agenzia_id = a; esito := esito || format('st_a default agenzia=%s(att 1) ', n);
  begin insert into gestiquot.polizze (numero, cliente_id, compagnia_id, ramo_id, decorrenza, scadenza) values ('PX', cli_b, comp_a, 1, '2026-01-01', '2027-01-01');
    esito := esito || 'st_a polizza su cliente B=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'st_a polizza su cliente B=bloccato ok '; end;
  begin insert into gestiquot.clienti (agenzia_id, tipo, nome) values (b, 'privato', 'Intruso'); esito := esito || 'st_a ins in B=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'st_a ins in B=bloccato ok '; end;

  perform set_config('request.jwt.claims', json_build_object('sub', st_b, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.clienti where agenzia_id = a; esito := esito || format('st_b clienti A=%s(att 0) ', n);
  select count(*) into n from gestiquot.polizze; esito := esito || format('st_b polizze=%s(att 0) ', n);
  select count(*) into n from gestiquot.movimenti_bancari; esito := esito || format('st_b movimenti=%s(att 0) ', n);
  update gestiquot.polizze set note = 'x' where id = pol1; get diagnostics n = row_count; esito := esito || format('st_b upd polizza A=%s(att 0) ', n);

  execute 'set local role anon';
  begin select count(*) into n from gestiquot.clienti; esito := esito || 'anon=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'anon=bloccato ok '; end;

  raise exception 'ESITO (rollback): %', esito;
end $$;
