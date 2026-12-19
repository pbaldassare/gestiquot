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
  insert into gestiquot.quietanze(agenzia_id,polizza_id,numero_rata,dal,al,premio_lordo)
    select a,id,1,'2026-12-01','2027-12-01',case when numero='Test-500' then 189 else 200 end from gestiquot.polizze where agenzia_id=a and tipo='rinnovo';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub',st,'role','authenticated')::text,true);
  j:=gestiquot.rate_incasso(c2,1,null,189);
  if (j->>'totale')::int<>1001 or (j#>>'{righe,0,polizza,numero}') is distinct from 'Test-500' or jsonb_array_length(j->'righe')<>50 then raise exception 'rate suggerite'; end if;
  j:=gestiquot.rate_incasso(c2,21,null,200);
  if jsonb_array_length(j->'righe')<>1 or (j#>>'{righe,0,suggerita}')::boolean then raise exception 'rate ultima'; end if;
  j:=gestiquot.rate_incasso(c2,1,(j#>>'{righe,0,id}')::uuid,null);
  if not (j#>>'{righe,0,suggerita}')::boolean then raise exception 'rata manuale'; end if;
  if (select numero_polizze from gestiquot.elenco_compagnie where id=comp) is distinct from 1003 then raise exception 'compagnia'; end if;
  if (select numero_polizze from gestiquot.elenco_produttori where id=d) is distinct from 1 then raise exception 'produttore'; end if;
  if (gestiquot.riepilogo_cliente(c2)->>'attive')::int is distinct from 1001 then raise exception 'cliente'; end if;
  if (select count(*) from gestiquot.polizze_cliente where cliente_id=c2)<>1002 then raise exception 'portafoglio'; end if;
  if (select count(*) from gestiquot.elenco_totali_compagnie)<>1 then raise exception 'provvigioni'; end if;
  if jsonb_array_length(gestiquot.agenda('polizze','tutte','Test-','{}',0)->'righe')<>50 or
     jsonb_array_length(gestiquot.agenda('polizze','tutte','Test-','{}',20)->'righe')<>1 then raise exception 'agenda'; end if;
  if (select count(distinct voce->>'id') from generate_series(1,21) indice
    cross join lateral jsonb_array_elements(gestiquot.cerca_polizze('{"tipo":"rinnovo"}','attiva','',indice)->'righe') voce)<>1001
    then raise exception 'salti o duplicati'; end if;
  j:=gestiquot.cerca_polizze('{"dal":"2026-03-29","al":"2026-03-29"}');
  if (j->>'totale')::integer is distinct from 1 or (j#>>'{righe,0,numero}') is distinct from 'P1' then raise exception 'ora legale %',j; end if;
  j:=gestiquot.cerca_polizze('{"produttore":"diretto","tipo":"rinnovo"}','attiva','',21);
  if jsonb_array_length(j->'righe')<>1 or (j->>'premi')::numeric is distinct from 10.01 then raise exception 'paginazione'; end if;
  j:=gestiquot.cerca_polizze(jsonb_build_object('data','scadenza','al','2027-01-01','ramo','1','compagnia',comp),'','',1,'premio_lordo',false);
  if (j->>'premi')::numeric is distinct from 1000.01 or j#>>'{righe,0,numero}'<>'P1' or j#>>'{conteggi,annullata}'<>'1' then raise exception 'ordini'; end if;
  j:=gestiquot.cerca_polizze('{"data":"decorrenza","dal":"2026-01-01","min":"500.01"}','','uno');
  if (j->>'totale')::int is distinct from 1 then raise exception 'intervallo'; end if;
  j:=gestiquot.cerca_polizze('{"min":"501"}');
  if (j->>'totale')::int<>0 or (j->>'premi')::numeric<>0 then raise exception 'vuoto'; end if;
  execute 'reset role';
  insert into gestiquot.compagnie(agenzia_id,ragione_sociale) select a,'Test-'||i from generate_series(1,51) i;
  insert into gestiquot.quietanze (agenzia_id,polizza_id,numero_rata,dal,al,premio_lordo,stato,data_incasso)
    values(a,pol1,1,'2026-01-01','2027-01-01',500.01,'incassata','2026-01-01');
  execute 'set local role authenticated';
  j:=gestiquot.pagina_estratto('compagnie',null,null,null,'premi','',0,'',2,-2);
  if (j->>'numero_soggetti')::int is distinct from 52 or jsonb_array_length(j->'soggetti')<>2 or
    (j#>>'{totali,premi}')::numeric is distinct from 500.01 then raise exception 'pagine estratto'; end if;
  j:=gestiquot.pagina_estratto('compagnie',null,null,null,'premi','',0,'',1,-2);
  if (j#>>'{soggetti,0,premi}')::numeric is distinct from 500.01 then raise exception 'ordine estratto'; end if;
  if (gestiquot.riepilogo_polizza(pol1)->>'incassato')::numeric is distinct from 500.01 then raise exception 'incassi polizza'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',pr,'role','authenticated')::text,true);
  if exists(select from gestiquot.elenco_totali_compagnie) or exists(select from gestiquot.elenco_produttori)
    or (gestiquot.riepilogo_cliente(c2)->>'attive')::int<>0 then raise exception 'visibilita'; end if;
  j:=gestiquot.cerca_polizze('{}');
  if (j->>'totale')::int is distinct from 1 or (j->>'premi')::numeric is distinct from 500.01 then raise exception 'produttore'; end if;
end $$;
rollback;
