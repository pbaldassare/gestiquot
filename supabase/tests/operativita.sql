begin;
-- Prove transazionali su dati sintetici.
do $$
declare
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

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  begin perform gestiquot.abbina_movimento(mov,c1,array[q1,q2]);
    raise exception 'produttore autorizzato';
  exception when others then if sqlerrm not like 'Movimento non trovato%' then raise; end if; end;

  perform set_config('request.jwt.claims', json_build_object('sub', st, 'role', 'authenticated')::text, true);

  insert into gestiquot.diario(polizza_id,quietanza_id,fase,nota,incaricato,richiamo)
   values(pol1,q1,'Sollecitato','Test',st,current_date);
  if not exists(select from gestiquot.scadenze where id=q1 and da_richiamare and fase='Sollecitato') then raise exception 'diario'; end if;
  if (select count(*) from gestiquot.elenco_polizze)<>2 then raise exception 'elenco'; end if;
  if (gestiquot.agenda('rate','tutte','','{}',0)->>'totale')::int<>3 then raise exception 'totale'; end if;
  if (gestiquot.agenda('rate','richiami','','{}',0)->>'totale')::int<>1 then raise exception 'richiami'; end if;
  perform gestiquot.agenda('polizze','30','','{}',0);
  insert into gestiquot.sinistri(numero,polizza_id,data_accadimento,data_denuncia,tipo)
  values ('S',pol1,current_date,current_date,'Test') returning id into comp;
  insert into storage.objects(bucket_id,name) values('gestiquot-sinistri',comp::text||'/esempio.pdf');
  if not exists(select from storage.objects where bucket_id='gestiquot-sinistri' and name=comp::text||'/esempio.pdf') then raise exception 'allegato non leggibile'; end if;
  begin
   insert into storage.objects(bucket_id,name) values('gestiquot-sinistri',gen_random_uuid()::text||'/esempio.pdf');
   raise exception 'allegato estraneo';
  exception when insufficient_privilege then null; end;
  insert into gestiquot.produttori(nome) values ('Capienza') returning id into c2;
  insert into gestiquot.polizze(numero,cliente_id,compagnia_id,ramo_id,decorrenza,scadenza,premio_lordo,produttore_id)
    select 'prova-'||i,c1,p.compagnia_id,1,current_date-300,current_date+30,10,c2
    from generate_series(1,1001) i cross join gestiquot.polizze p where p.id=pol1;
  if (select premi from gestiquot.totali_produttori where id=c2) is distinct from 10010::numeric then raise exception 'totale 1001'; end if;
  if (gestiquot.agenda('polizze','30','prova-','{}',0)->>'totale')::int<>1001 then raise exception 'scadenze'; end if;
  if jsonb_array_length(gestiquot.agenda('polizze','30','prova-','{}',33)->'righe')<>11 then raise exception 'pagina'; end if;
  perform * from gestiquot.totali_compagnie;
  perform * from gestiquot.elenco_clienti;
  perform * from gestiquot.elenco_sinistri;
  perform * from gestiquot.elenco_movimenti_bancari;
  foreach n in array array[599,601] loop
   update gestiquot.movimenti_bancari set importo=n where id=mov;
   begin
    perform gestiquot.abbina_movimento(mov,c1,array[q1,q2]);
    raise exception 'differenza accettata';
   exception when others then if sqlerrm not like 'Il totale%' then raise; end if; end;
   if (select count(*) from gestiquot.scadenze where categoria='rate')<>3 then raise exception 'rate alterate'; end if;
  end loop;
  update gestiquot.movimenti_bancari set importo=600 where id=mov;
  perform gestiquot.abbina_movimento(mov,c1,array[q1,q2]);
  if (select count(*) from gestiquot.scadenze where categoria='rate')<>1 then raise exception 'incasso'; end if;
  perform gestiquot.annulla_abbinamento(mov);
  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  if exists(select from storage.objects where bucket_id='gestiquot-sinistri') then raise exception 'allegato visibile'; end if;
  if exists(select from gestiquot.diario) then raise exception 'diario visibile'; end if;
end $$;
rollback;
