begin;
-- Prove transazionali su dati sintetici.
do $$
declare
  reg uuid; j jsonb; d uuid;
  a uuid := gen_random_uuid(); st uuid := gen_random_uuid(); pr uuid := gen_random_uuid();
  comp uuid; c1 uuid; c2 uuid; pol1 uuid; pol2 uuid; q1 uuid; q2 uuid; q3 uuid; mov uuid;
  n int;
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
  select id into d from gestiquot.produttori where utente_id=pr;
  if d is null then insert into gestiquot.produttori(agenzia_id,nome,utente_id) values(a,'Rete',pr) returning id into d; end if;
  update gestiquot.polizze set produttore_id=d,creata_il='2026-03-28 23:00:00+00',premio_lordo=500.01 where id=pol1;
  update gestiquot.polizze set creata_il='2026-03-29 22:00:00+00',premio_lordo=500,stato='annullata' where id=pol2;
  insert into gestiquot.polizze(agenzia_id,numero,cliente_id,compagnia_id,ramo_id,decorrenza,scadenza,premio_lordo,creata_il,tipo)
    select a,'Test-'||i,c2,comp,1,'2026-12-01','2027-12-01',0.01,'2026-06-01','rinnovo' from generate_series(1,1001) i;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub',st,'role','authenticated')::text,true);
  j:=gestiquot.cerca_polizze('{"dal":"2026-03-29","al":"2026-03-29"}');
  if (j->>'totale')::integer is distinct from 1 or (j#>>'{righe,0,numero}') is distinct from 'P1' then raise exception 'ora legale %',j; end if;
  j:=gestiquot.cerca_polizze('{"produttore":"diretto","tipo":"rinnovo"}','attiva','',26);
  if jsonb_array_length(j->'righe')<>1 or (j->>'premi')::numeric is distinct from 10.01 then raise exception 'paginazione'; end if;
  j:=gestiquot.cerca_polizze(jsonb_build_object('data','scadenza','al','2027-01-01','ramo','1','compagnia',comp),'','',1,'premio_lordo',false);
  if (j->>'premi')::numeric is distinct from 1000.01 or j#>>'{righe,0,numero}'<>'P1' or j#>>'{conteggi,annullata}'<>'1' then raise exception 'ordini'; end if;
  j:=gestiquot.cerca_polizze('{"data":"decorrenza","dal":"2026-01-01","min":"500.01"}','','uno');
  if (j->>'totale')::int is distinct from 1 then raise exception 'intervallo'; end if;
  j:=gestiquot.cerca_polizze('{"min":"501"}');
  if (j->>'totale')::int<>0 or (j->>'premi')::numeric<>0 then raise exception 'vuoto'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',pr,'role','authenticated')::text,true);
  j:=gestiquot.cerca_polizze('{}');
  if (j->>'totale')::int is distinct from 1 or (j->>'premi')::numeric is distinct from 500.01 then raise exception 'produttore'; end if;
end $$;
rollback;
