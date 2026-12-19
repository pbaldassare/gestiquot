-- Il mese del report è una competenza, non un giorno di pagamento.
-- Un filtro parziale non attribuisce l'intero incasso al primo giorno del mese.
set local lock_timeout='3s';
do $mig$
declare r record;
  corpo text:=pg_get_functiondef('gestiquot.estratto_conto(text,uuid,date,date,text,text,integer,text)'::regprocedure);
begin
  for r in select * from (values
    ('q.dal,q.data_incasso,q.premio_lordo', 'q.dal,q.data_incasso,q.mese_incasso_omnia,q.premio_lordo,q.external_id'),
    ('coalesce(b.data_incasso,b.dal)', 'coalesce(b.data_incasso,b.mese_incasso_omnia,b.dal)'),
    ($a$case when b.data_incasso is null then 'Data di rata' end$a$,
     $a$case when b.data_incasso is null then case when b.mese_incasso_omnia is not null then 'Mese Omnia' else 'Data di rata' end end$a$),
    ($a$'Incasso','Storico precedente alla cassa'$a$,
     $a$'Incasso',case when b.data_incasso is null and b.mese_incasso_omnia is not null then 'Mese Omnia' else 'Storico precedente alla cassa' end$a$),
    ($a$case when b.data_incasso is null then 'Data incasso assente' end$a$,
     $a$case when b.data_incasso is null then case when b.mese_incasso_omnia is not null then 'Giorno incasso non disponibile' else 'Data incasso assente' end end$a$),
    ($a$else case when b.saldata then 'Ricevuta' else 'Da ricevere' end end stato$a$,
     $a$else case when b.saldata then 'Ricevuta' when b.mese_incasso_omnia is not null then 'Da verificare' else 'Da ricevere' end end stato$a$),
    ($a$from base b where (b.provv is not null or b.stato='incassata')$a$,
     $a$from base b where (b.provv is not null or b.stato='incassata') and (coalesce(b.external_id,'') not like 'OMNIA:%' or b.stato='incassata')$a$),
    ('where p_al is null or e.giorno<=p_al',
     $a$where p_al is null or case when b.mese_incasso_omnia is not null and b.data_incasso is null
       then least((b.mese_incasso_omnia+interval '1 month - 1 day')::date,current_date)<=p_al
       else e.giorno<=p_al end$a$),
    ('select e.*,s.nome, (p_dal', 'select e.*,case when b.data_incasso is null then b.mese_incasso_omnia end mese_omnia,s.nome, (p_dal')
  ) v(prima,dopo) loop
    if strpos(corpo,r.prima)=0 then raise exception 'Definizione inattesa %',r.prima; end if;
    corpo:=replace(corpo,r.prima,r.dopo);
  end loop;
  execute corpo;
end $mig$;
