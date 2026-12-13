-- Abbinamento di un movimento bancario alle rate che copre: tutto o niente.
-- Girano con i diritti di chi chiama: la RLS lascia scrivere solo lo staff dell'agenzia.

create function gestiquot.abbina_movimento(p_movimento uuid, p_cliente uuid, p_quietanze uuid[]) returns void
language plpgsql set search_path = '' as $$
declare
  m gestiquot.movimenti_bancari;
  n int;
begin
  select * into m from gestiquot.movimenti_bancari where id = p_movimento and stato = 'importato' for update;
  if not found then raise exception 'Movimento non trovato o già abbinato'; end if;
  if coalesce(cardinality(p_quietanze), 0) = 0 then raise exception 'Scegli almeno una rata'; end if;

  update gestiquot.quietanze q set stato = 'incassata', data_incasso = m.data_operazione
  where q.id = any (p_quietanze) and q.stato = 'da_incassare'
    and exists (select 1 from gestiquot.polizze p where p.id = q.polizza_id and p.cliente_id = p_cliente);
  get diagnostics n = row_count;
  if n <> cardinality(p_quietanze) then raise exception 'Una delle rate non è più da incassare o non è di questo cliente'; end if;

  insert into gestiquot.movimenti_quietanze (agenzia_id, movimento_id, quietanza_id, importo)
  select m.agenzia_id, m.id, q.id, q.premio_lordo from gestiquot.quietanze q where q.id = any (p_quietanze);
  update gestiquot.movimenti_bancari set stato = 'abbinato', cliente_id = p_cliente where id = m.id;
end $$;

create function gestiquot.annulla_abbinamento(p_movimento uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update gestiquot.movimenti_bancari set stato = 'importato', cliente_id = null where id = p_movimento and stato = 'abbinato';
  if not found then raise exception 'Movimento non trovato o non abbinato'; end if;
  update gestiquot.quietanze set stato = 'da_incassare', data_incasso = null
  where stato = 'incassata' and id in (select quietanza_id from gestiquot.movimenti_quietanze where movimento_id = p_movimento);
  delete from gestiquot.movimenti_quietanze where movimento_id = p_movimento;
end $$;

revoke execute on function gestiquot.abbina_movimento(uuid, uuid, uuid[]), gestiquot.annulla_abbinamento(uuid) from public, anon;
grant execute on function gestiquot.abbina_movimento(uuid, uuid, uuid[]), gestiquot.annulla_abbinamento(uuid) to authenticated;
