-- In un database di test con lo schema GestiQuot migrato. Nessun dato resta salvato.
begin;
do $$
declare
  ag uuid := gen_random_uuid(); staff uuid := gen_random_uuid(); prod uuid := gen_random_uuid();
  comp uuid; cliente uuid; primo uuid; secondo uuid;
begin
  insert into auth.users(id,email,aud,role)
    select u,u::text||'@test.invalid','authenticated','authenticated' from unnest(array[staff,prod]) u;
  insert into gestiquot.agenzie(id,nome) values(ag,'Test integrazione');
  insert into gestiquot.utenti(id,agenzia_id,email,ruolo)
    values(staff,ag,staff::text||'@test.invalid','ufficio'),(prod,ag,prod::text||'@test.invalid','produttore');
  insert into gestiquot.compagnie(agenzia_id,ragione_sociale) values(ag,'Compagnia test') returning id into comp;
  insert into gestiquot.clienti(agenzia_id,tipo,nome,codice_fiscale,external_id)
    values(ag,'privato','Test','AAAAAAAAAAAAAAAA','DEMO-CLI-1') returning id into cliente;
  -- Anche le nuove polizze di un cliente demo sono di prova.
  insert into gestiquot.polizze(agenzia_id,numero,cliente_id,compagnia_id,ramo_id,decorrenza,scadenza,premio_lordo)
    select ag,'P'||n,cliente,comp,1,current_date,current_date+365,500 from generate_series(1,2) n;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',staff::text,true);
  if gestiquot.mio_ruolo() is distinct from 'ufficio' then raise exception 'Profilo errato'; end if;
  select id into strict primo from gestiquot.elenco_omnia where demo and stato='incompleta' order by id limit 1;
  select id into strict secondo from gestiquot.elenco_omnia where demo and stato='incompleta' and id<>primo order by id limit 1;
  begin
    insert into gestiquot.omnia_verifiche(polizza_id,demo,esito) values(primo,false,'da_verificare');
    raise exception 'Contaminazione demo';
  exception when insufficient_privilege then null;
  end;
  insert into gestiquot.omnia_verifiche(polizza_id,demo,esito,cod_compagnia,cod_produttore,punto_vendita,prodotto,rischio)
    values(primo,true,'assente','C','P','V','T','R');
  if (select stato from gestiquot.elenco_omnia where id=primo) is distinct from 'pronta' then raise exception 'Stato incompleto'; end if;
  insert into gestiquot.omnia_verifiche(polizza_id,demo,esito,chiave) values(primo,true,'presente','TEST-CHIAVE');
  if (select stato from gestiquot.elenco_omnia where id=primo) is distinct from 'presente' then raise exception 'Stato presente'; end if;
  insert into gestiquot.omnia_verifiche(polizza_id,demo,esito,chiave) values(secondo,true,'presente','test-chiave');
  if (select count(*) from gestiquot.elenco_omnia where id in (primo,secondo) and stato='discordanza')<>2 then raise exception 'Duplicato non rilevato'; end if;
  if (select count(*) from gestiquot.elenco_omnia_storico where polizza_id in (primo,secondo) and demo) < 3 then raise exception 'Storico incompleto'; end if;
  perform set_config('request.jwt.claim.sub',prod::text,true);
  if exists(select from gestiquot.elenco_omnia) or exists(select from gestiquot.omnia_verifiche)
    then raise exception 'Lettura produttore consentita'; end if;
  begin
    insert into gestiquot.omnia_verifiche(polizza_id,demo,esito) values(primo,true,'da_verificare');
    raise exception 'Scrittura produttore consentita';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
