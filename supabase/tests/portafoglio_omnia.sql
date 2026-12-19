-- Eseguire come amministratore su uno schema migrato. Nessuna modifica persistente.
begin;
do $test$
declare
  ag uuid := gen_random_uuid();
  libera uuid := gen_random_uuid();
  cliente uuid;
  comp uuid;
  pol uuid;
  rata uuid;
begin
  insert into gestiquot.agenzie(id,nome) values (ag,'Test importazione'),(libera,'Test ordinario');
  insert into gestiquot.portafogli_omnia(agenzia_id) values (ag);
  insert into gestiquot.clienti(agenzia_id,tipo,nome) values (libera,'privato','Test');
  begin
    insert into gestiquot.clienti(agenzia_id,tipo,nome,external_id) values (ag,'privato','Test','DEMO-CLI');
    raise exception 'Cliente demo accettato';
  exception when check_violation then
    if sqlerrm <> 'Portafoglio riservato alle importazioni Omnia' then raise; end if;
  end;
  insert into gestiquot.clienti(agenzia_id,tipo,nome,external_id)
    values (ag,'privato','Test','OMNIA:C:test') returning id into cliente;
  insert into gestiquot.compagnie(agenzia_id,ragione_sociale) values (ag,'Test') returning id into comp;
  begin
    insert into gestiquot.polizze(agenzia_id,numero,cliente_id,compagnia_id,ramo_id,decorrenza,scadenza)
      values (ag,'1',cliente,comp,1,current_date,current_date+365);
    raise exception 'Polizza senza origine accettata';
  exception when check_violation then
    if sqlerrm <> 'Portafoglio riservato alle importazioni Omnia' then raise; end if;
  end;
  insert into gestiquot.polizze(agenzia_id,numero,cliente_id,compagnia_id,ramo_id,decorrenza,scadenza,external_id)
    values (ag,'1',cliente,comp,1,current_date,current_date+365,'OMNIA:P:test') returning id into pol;
  begin
    update gestiquot.polizze set external_id='DEMO-POL' where id=pol;
    raise exception 'Origine modificata';
  exception when check_violation then
    if sqlerrm <> 'Il riferimento di origine Omnia è immutabile' then raise; end if;
  end;
  begin
    insert into gestiquot.quietanze(agenzia_id,polizza_id,dal,premio_lordo,external_id)
      values (ag,pol,current_date,100,'OMNIA:non-valido');
    raise exception 'Rata senza riferimento al report accettata';
  exception when check_violation then
    if sqlerrm <> 'Portafoglio riservato alle importazioni Omnia' then raise; end if;
  end;
  insert into gestiquot.quietanze(agenzia_id,polizza_id,dal,premio_lordo,external_id)
    values (ag,pol,current_date,100,'OMNIA:202612:insoluti:2') returning id into rata;
  update gestiquot.quietanze set acconto=10 where id=rata;
  if not exists(select from gestiquot.quietanze where id=rata and acconto=10) then
    raise exception 'Aggiornamento operativo non riuscito';
  end if;
end $test$;
select true as controlli_superati;
rollback;
