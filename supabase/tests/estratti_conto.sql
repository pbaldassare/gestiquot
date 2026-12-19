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
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol1, 1, '2026-01-01', '2026-07-01', 300) returning id into q1;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol1, 2, '2026-07-01', '2027-01-01', 300) returning id into q2;
  insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo) values (a, pol2, 1, '2026-01-01', '2027-01-01', 500) returning id into q3;
  insert into gestiquot.movimenti_bancari (agenzia_id, data_operazione, importo, ordinante, external_id) values (a, '2026-12-01', 600, 'UNO', 'x1') returning id into mov;

  insert into gestiquot.produttori(agenzia_id,nome) values(a,'Rete') returning id into d;
  update gestiquot.polizze set produttore_id=d where id=pol1;
  update gestiquot.quietanze set stato='incassata',data_incasso='2026-03-03' where id=q1;
  insert into gestiquot.provvigioni(agenzia_id,quietanza_id,produttore_id,importo_compagnia,incassata_da_compagnia,importo_produttore,stato_produttore,data_pagamento)
    values(a,q1,d,35,true,15,'pagata','2026-04-04');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub',st,'role','authenticated')::text,true);
  j:=gestiquot.estratto_conto('compagnie',comp);
  if (j#>>'{soggetti,0,premi}')::numeric is distinct from 300 or (j#>>'{soggetti,0,saldato}')::numeric is distinct from 35 then raise exception 'totali %',j; end if;
  j:=gestiquot.estratto_conto('produttori',d,'2026-04-01','2026-04-30','pagamenti');
  if (j#>>'{soggetti,0,iniziale}')::numeric is distinct from 15 or (j#>>'{soggetti,0,pagamenti}')::numeric is distinct from 15 then raise exception 'competenza %',j; end if;
  insert into gestiquot.riversamenti(compagnia_id,giorno,riferimento,importo) values(comp,'2026-03-04','ABC',213.42) returning id into reg;
  begin
    insert into gestiquot.riversamenti(compagnia_id,giorno,riferimento,importo) values(comp,'2026-03-04',' a bc ',213.42);
    raise exception 'duplicato';
  exception when unique_violation then null; end;
  insert into gestiquot.riversamenti(compagnia_id,giorno,storno_di,nota) values(comp,'2026-04-04',reg,'Errore');
  j:=gestiquot.estratto_conto('compagnie',comp,'2026-03-01','2026-03-31','riversamenti');
  if (j#>>'{soggetti,0,riversato}')::numeric is distinct from 213.42 then raise exception 'rimessa'; end if;
  j:=gestiquot.estratto_conto('compagnie',comp,null,null,'esporta');
  if (j#>>'{soggetti,0,riversato}')::numeric is distinct from 0 or jsonb_array_length(j->'righe')<>4 then raise exception 'storno %',j; end if;
  begin
    insert into gestiquot.riversamenti(compagnia_id,giorno,storno_di,nota) values(comp,'2026-04-04',reg,'Errore');
    raise exception 'storno doppio';
  exception when unique_violation then null; end;
  perform gestiquot.registra_cassa(jsonb_build_object('tipo','Incasso','metodo','Contanti','richiesta',gen_random_uuid(),'cliente',c1,
    'rate',jsonb_build_array(jsonb_build_object('id',q2,'quota',50.22,'residuo',300))));
  j:=gestiquot.estratto_conto('compagnie',comp);
  if (j#>>'{soggetti,0,premi}')::numeric is distinct from 350.22 then raise exception 'acconto'; end if;
  reg:=gestiquot.registra_cassa(jsonb_build_object('tipo','Incasso','metodo','POS','richiesta',gen_random_uuid(),'cliente',c1,
    'rate',jsonb_build_array(jsonb_build_object('id',q2,'quota',249.78,'residuo',249.78))));
  j:=gestiquot.estratto_conto('compagnie',comp);
  if (j#>>'{soggetti,0,premi}')::numeric is distinct from 600 or (j#>>'{soggetti,0,mancanti}')::int<>1 then raise exception 'doppio conteggio'; end if;
  perform gestiquot.registra_cassa(jsonb_build_object('tipo','Storno','richiesta',gen_random_uuid(),'originale',reg,'causale','Test'));
  j:=gestiquot.estratto_conto('compagnie',comp);
  if (j#>>'{soggetti,0,premi}')::numeric is distinct from 350.22 then raise exception 'storno prima nota'; end if;
  insert into gestiquot.riversamenti(compagnia_id,giorno,riferimento,importo)
    select comp,'2026-04-10','Test-'||i,0.01 from generate_series(1,1001) i;
  j:=gestiquot.estratto_conto('compagnie',comp,null,null,'riversamenti','',25);
  if jsonb_array_length(j->'righe')<>3 or (j#>>'{soggetti,0,riversato}')::numeric<>10.01 then raise exception 'paginazione'; end if;
  j:=gestiquot.estratto_conto('compagnie',comp,null,null,'esporta');
  if jsonb_array_length(j->'righe')<>1008 then raise exception 'export %',j->'totale'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub',pr,'role','authenticated')::text,true);
  if exists(select from gestiquot.riversamenti) then raise exception 'rimessa visibile'; end if;
  begin
    perform gestiquot.estratto_conto('compagnie');
    raise exception 'accesso produttore';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
