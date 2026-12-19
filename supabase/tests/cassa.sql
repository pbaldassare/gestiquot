begin;
-- Prove transazionali su dati sintetici.
do $$
declare
  op jsonb; reg uuid; reg2 uuid; j jsonb;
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


  begin
    perform gestiquot.abbina_movimento(mov,c1,array[q1]);
    raise exception 'importo eccedente accettato';
  exception when others then if sqlerrm not like 'Il totale%' then raise; end if; end;
  perform gestiquot.abbina_movimento(mov,c1,array[q1,q2]);
  perform gestiquot.annulla_abbinamento(mov);
  if (gestiquot.giornale()->>'incassi')::numeric<>0 then raise exception 'annullo banca'; end if;
  op:=jsonb_build_object('tipo','Incasso','metodo','Contanti','richiesta',gen_random_uuid(),'cliente',c1,
       'rate',jsonb_build_array(jsonb_build_object('id',q1,'quota',100.55,'residuo',300)));
  reg:=gestiquot.registra_cassa(op);
  if gestiquot.registra_cassa(op)<>reg then raise exception 'ritentativo'; end if;
  if (select importo from gestiquot.scadenze where id=q1) is distinct from 199.45 or
    (gestiquot.panoramica()->'rate_da_incassare'->>'importo')::numeric<>999.45 then raise exception 'residuo acconto'; end if;
  begin
    perform gestiquot.registra_cassa(op||jsonb_build_object('richiesta',gen_random_uuid()));
    raise exception 'accettato residuo superato';
  exception when others then if sqlerrm not like 'Residuo cambiato%' then raise; end if; end;
  reg2:=gestiquot.registra_cassa(jsonb_build_object('tipo','Incasso','metodo','POS','richiesta',gen_random_uuid(),'cliente',c1,
       'rate',jsonb_build_array(jsonb_build_object('id',q1,'quota',199.45,'residuo',199.45))));
  if (select stato from gestiquot.quietanze where id=q1)<>'incassata' then raise exception 'saldo'; end if;
  perform gestiquot.registra_cassa(jsonb_build_object('tipo','Storno','originale',reg,'richiesta',gen_random_uuid(),'causale','Rettifica'));
  if (select acconto from gestiquot.quietanze where id=q1)<>199.45 then raise exception 'storno parziale'; end if;
  perform gestiquot.registra_cassa(jsonb_build_object('tipo','Storno','originale',reg2,'richiesta',gen_random_uuid(),'causale','Rettifica'));
  update gestiquot.movimenti_bancari set importo=200 where id=mov;
  perform gestiquot.registra_cassa(jsonb_build_object('tipo','Incasso','movimento',mov,'richiesta',gen_random_uuid(),'cliente',c1,
       'rate',jsonb_build_array(jsonb_build_object('id',q1,'quota',150,'residuo',300),jsonb_build_object('id',q2,'quota',50,'residuo',300))));
  if (select acconto from gestiquot.quietanze where id=q2)<>50 then raise exception 'acconto banca'; end if;
  perform gestiquot.annulla_abbinamento(mov);
  perform gestiquot.registra_cassa(jsonb_build_object('tipo','Entrata','metodo','Contanti','importo',100,'richiesta',gen_random_uuid(),'causale','fondo'));
  j:=gestiquot.giornale();
  if (j->>'contanti')::numeric<>100 or (j->>'incassi')::numeric<>0 then raise exception 'quadratura'; end if;
  begin
   perform gestiquot.registra_cassa(jsonb_build_object('tipo','Chiusura','fondo',50,'contato',150,'pos_verificato',0,'ultimo',0));
   raise exception 'chiusura su dati obsoleti';
  exception when others then if sqlerrm not like 'Il registro%' then raise; end if; end;
  op:=jsonb_build_object('tipo','Chiusura','fondo',50,'contato',148,'pos_verificato',0,'ultimo',j->'ultimo');
  begin
    perform gestiquot.registra_cassa(op);
    raise exception 'chiusura senza motivo';
  exception when others then if sqlerrm not like 'Specifica la causa%' then raise; end if; end;
  perform gestiquot.registra_cassa(op||jsonb_build_object('causale','differenza test'));
  if (gestiquot.giornale()->'chiusura'->>'contato')::numeric is distinct from 148 then raise exception 'chiusura'; end if;
  begin
   perform gestiquot.registra_cassa(jsonb_build_object('tipo','Uscita','metodo','Contanti','importo',1,'richiesta',gen_random_uuid(),'causale','test'));
   raise exception 'scrittura dopo chiusura';
  exception when others then if sqlerrm not like 'Giornata già chiusa%' then raise; end if; end;
  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  if exists(select from gestiquot.prima_nota) or exists(select from gestiquot.chiusure_cassa) or gestiquot.giornale() is not null then
   raise exception 'dati visibili al produttore'; end if;
  begin
    perform gestiquot.registra_cassa(op);
    raise exception 'movimento produttore';
  exception when others then if sqlerrm not like 'Accesso riservato%' then raise; end if; end;
end $$;
rollback;
