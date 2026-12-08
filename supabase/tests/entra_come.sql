-- Prova di «Entra come». Dati finti sempre annullati (rollback dall'eccezione finale).
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  sa uuid := gen_random_uuid(); adm_a uuid := gen_random_uuid();
  esito text := ''; n int; t text;
begin
  insert into auth.users (id, email, aud, role)
  select x, x::text || '@test.invalid', 'authenticated', 'authenticated' from unnest(array[sa, adm_a]) x;
  insert into gestiquot.agenzie (id, nome) values (a, 'Test A'), (b, 'Test B');
  insert into gestiquot.utenti (id, agenzia_id, email, ruolo) values (sa, null, 'sa', 'super_admin'), (adm_a, a, 'adm_a', 'admin_agenzia');
  insert into gestiquot.clienti (agenzia_id, tipo, nome) values (a, 'privato', 'Cliente A'), (b, 'privato', 'Cliente B1'), (b, 'privato', 'Cliente B2');

  execute 'set local role authenticated';

  -- super-admin fuori dalle agenzie: nessun dato di dominio
  perform set_config('request.jwt.claims', json_build_object('sub', sa, 'role', 'authenticated')::text, true);
  select count(*) into n from gestiquot.clienti; esito := esito || format('sa fuori clienti=%s(att 0) ', n);
  select count(*) into n from gestiquot.agenzie where id in (a, b); esito := esito || format('sa fuori agenzie=%s(att 2) ', n);

  -- entra in B: vede solo B, scrive in B per default
  perform gestiquot.entra_in_agenzia(b);
  esito := esito || format('sa dentro ruolo=%s(att admin_agenzia) ', gestiquot.mio_ruolo());
  select count(*) into n from gestiquot.clienti; esito := esito || format('sa dentro clienti=%s(att 2) ', n);
  insert into gestiquot.clienti (tipo, nome) values ('privato', 'Nuovo');
  select count(*) into n from gestiquot.clienti where nome = 'Nuovo' and agenzia_id = b; esito := esito || format('sa ins default B=%s(att 1) ', n);
  begin insert into gestiquot.clienti (agenzia_id, tipo, nome) values (a, 'privato', 'Intruso'); esito := esito || 'sa ins in A=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'sa ins in A=bloccato ok '; end;
  begin insert into gestiquot.impersonazioni (super_admin_id, agenzia_id) values (sa, a); esito := esito || 'sa scrive impers diretta=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'sa scrive impers diretta=bloccato ok '; end;

  -- cambia agenzia ed esce
  perform gestiquot.entra_in_agenzia(a);
  select count(*) into n from gestiquot.clienti; esito := esito || format('sa in A clienti=%s(att 1) ', n);
  perform gestiquot.esci_da_agenzia();
  select count(*) into n from gestiquot.clienti; esito := esito || format('sa uscito clienti=%s(att 0) ', n);
  esito := esito || format('sa uscito ruolo=%s(att super_admin) ', gestiquot.mio_ruolo());
  select count(*) into n from gestiquot.impersonazioni_log where uscito_il is not null; esito := esito || format('log chiusi=%s(att 2) ', n);

  -- un admin d'agenzia non può entrare altrove
  perform set_config('request.jwt.claims', json_build_object('sub', adm_a, 'role', 'authenticated')::text, true);
  begin perform gestiquot.entra_in_agenzia(b); esito := esito || 'adm_a entra in B=PASSATO(ERRORE) ';
  exception when others then esito := esito || 'adm_a entra in B=bloccato ok '; end;
  select count(*) into n from gestiquot.clienti; esito := esito || format('adm_a clienti=%s(att 1) ', n);

  raise exception 'ESITO: %', esito;
end $$;
