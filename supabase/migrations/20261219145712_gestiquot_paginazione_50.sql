-- Aggiorna solo i limiti delle quattro funzioni già installate.
-- Interrompi la migrazione se la definizione non coincide con quella attesa.
set local lock_timeout='3s';
do $mig$
declare r record; corpo text;
begin
  for r in select * from (values
    ('gestiquot.agenda(text,text,text,jsonb,integer)', 'limit 30 offset greatest(0,least(p_pagina,100000))*30', 'limit 50 offset greatest(0,least(p_pagina,100000))*50'),
    ('gestiquot.giornale(date,integer,text)', 'limit 40 offset greatest(0,least(p_pagina,100000))*40', 'limit 50 offset greatest(0,least(p_pagina,100000))*50'),
    ('gestiquot.cerca_polizze(jsonb,text,text,integer,text,boolean)', 'limit 40 offset ($8-1)*40', 'limit 50 offset ($8-1)*50'),
    ('gestiquot.estratto_conto(text,uuid,date,date,text,text,integer,text)',
      $bloc$limit case when p_sezione='esporta' then null else 40 end
    offset case when p_sezione='esporta' then 0 else least(p_pagina,1000000)*40 end$bloc$,
      $bloc$limit case when p_sezione='esporta' then null else 50 end
    offset case when p_sezione='esporta' then 0 else least(p_pagina,1000000)*50 end$bloc$)
  ) v(firma,prima,dopo) loop
    corpo:=replace(pg_get_functiondef(r.firma::regprocedure),chr(13),'');
    if strpos(corpo,r.prima)=0 then raise exception 'Definizione inattesa: %',r.firma; end if;
    execute replace(corpo,r.prima,r.dopo);
  end loop;
end $mig$;

create view gestiquot.elenco_compagnie with (security_invoker=true) as
select c.id,c.ragione_sociale,c.codice,c.partita_iva,c.email,c.telefono,c.attiva,
 concat_ws(' ',c.ragione_sociale,c.codice,c.partita_iva) ricerca,
 (select count(*) from gestiquot.polizze p where p.compagnia_id=c.id) numero_polizze
 from gestiquot.compagnie c where (select gestiquot.is_staff());

create view gestiquot.elenco_produttori with (security_invoker=true) as
select p.id,p.nome,p.codice,p.email,p.telefono,p.provvigione_pct,p.utente_id,p.attivo,
 concat_ws(' ',p.nome,p.codice,p.email,p.numero_rui) ricerca,
 (select count(*) from gestiquot.clienti c where c.produttore_id=p.id) numero_clienti,
 (select count(*) from gestiquot.polizze z where z.produttore_id=p.id) numero_polizze
 from gestiquot.produttori p where (select gestiquot.is_staff());

create view gestiquot.elenco_classi_clienti with (security_invoker=true) as
select a.id,a.nome,a.colore,a.regola,a.soglia,a.ordine,a.nome ricerca,
 (select count(*) from gestiquot.clienti c where c.classe_id=a.id) numero_clienti
 from gestiquot.classi_clienti a where (select gestiquot.is_staff());

create view gestiquot.elenco_totali_produttori with (security_invoker=true) as
select t.*,t.maturato-t.pagato residuo,concat_ws(' ',t.nome,t.email) ricerca
 from gestiquot.totali_produttori t where (select gestiquot.is_staff());

create view gestiquot.elenco_totali_compagnie with (security_invoker=true) as
select c.id,c.ragione_sociale,c.ragione_sociale ricerca,coalesce(t.atteso,0) atteso,
 coalesce(t.ricevuto,0) ricevuto,coalesce(t.atteso,0)-coalesce(t.ricevuto,0) residuo,
 coalesce((select jsonb_agg(jsonb_build_object('ramo_id',v.ramo_id,'percentuale',v.percentuale))
    from gestiquot.compagnie_provvigioni v where v.compagnia_id=c.id),'[]'::jsonb) compagnie_provvigioni
 from gestiquot.compagnie c left join gestiquot.totali_compagnie t on t.id=c.id
 where (select gestiquot.is_staff());

-- Mantiene l'ordine degli stati sull'intero portafoglio del cliente, prima della paginazione.
create view gestiquot.polizze_cliente with (security_invoker=true) as
 select e.id,p.cliente_id,e.numero,e.targa,e.stato,e.tipo,e.decorrenza,e.scadenza,e.premio_lordo,e.ramo,e.compagnia,
 case e.stato when 'attiva' then 0 when 'sospesa' then 1 when 'scaduta' then 2 when 'sostituita' then 3 else 4 end priorita
 from gestiquot.elenco_polizze e join gestiquot.polizze p on p.id=e.id;

create function gestiquot.riepilogo_cliente(p_cliente uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('attive',a.n,'premi',a.premi,'rate',r.n,'scadute',r.scadute,'residuo',r.residuo)
 from (select count(*) n,coalesce(sum(premio_lordo),0) premi from gestiquot.polizze
   where cliente_id=p_cliente and stato in ('attiva','sospesa')) a
 cross join (select count(*) n,count(*) filter(where q.dal<(now() at time zone 'Europe/Rome')::date) scadute,
   coalesce(sum(q.premio_lordo-q.acconto),0) residuo
   from gestiquot.quietanze q join gestiquot.polizze p on p.id=q.polizza_id
   where p.cliente_id=p_cliente and q.stato='da_incassare') r
$$;
revoke all on function gestiquot.riepilogo_cliente(uuid) from public,anon;
grant execute on function gestiquot.riepilogo_cliente(uuid) to authenticated;
revoke all on gestiquot.elenco_compagnie,gestiquot.elenco_produttori,gestiquot.elenco_classi_clienti,
 gestiquot.elenco_totali_produttori,gestiquot.elenco_totali_compagnie,gestiquot.polizze_cliente from public,anon;
grant select on gestiquot.elenco_compagnie,gestiquot.elenco_produttori,gestiquot.elenco_classi_clienti,
 gestiquot.elenco_totali_produttori,gestiquot.elenco_totali_compagnie,gestiquot.polizze_cliente to authenticated;

-- Viste per le pagine di amministrazione, con gli stessi permessi delle fonti.
create view gestiquot.elenco_agenzie with (security_invoker=true) as
 select a.*,concat_ws(' ',a.nome,a.partita_iva,a.email) ricerca from gestiquot.agenzie a
 where (select gestiquot.vero_ruolo())='super_admin';
create view gestiquot.elenco_statistiche with (security_invoker=true) as
 select s.*,s.nome ricerca from gestiquot.statistiche_piattaforma() s;
create view gestiquot.riepilogo_statistiche with (security_invoker=true) as
 select count(*) totale,count(*) filter(where attiva) attive,coalesce(sum(utenti),0) utenti,
 coalesce(sum(polizze_attive),0) polizze_attive,coalesce(sum(premi_in_vigore),0) premi_in_vigore
 from gestiquot.statistiche_piattaforma();
revoke all on gestiquot.elenco_agenzie,gestiquot.elenco_statistiche,gestiquot.riepilogo_statistiche from public,anon;
grant select on gestiquot.elenco_agenzie,gestiquot.elenco_statistiche,gestiquot.riepilogo_statistiche to authenticated;

-- L'eventuale rata scelta dallo scadenzario o l'unica corrispondenza del bonifico
-- resta in testa, anche se la rata è oltre la prima pagina in ordine cronologico.
create function gestiquot.rate_incasso(p_cliente uuid,p_pagina int,p_rata uuid,p_importo numeric)
returns jsonb language sql stable security invoker set search_path='' as $$
 with rate as materialized (
   select q.id,q.numero_rata,q.dal,q.premio_lordo,q.acconto,jsonb_build_object('numero',p.numero) polizza
   from gestiquot.quietanze q join gestiquot.polizze p on p.id=q.polizza_id
   where p.cliente_id=p_cliente and q.stato='da_incassare' and (select gestiquot.is_staff())
 ), suggerita as (
   select case when count(*)=1 then min(id::text)::uuid end id from rate
   where case when p_rata is not null then id=p_rata else premio_lordo-acconto=p_importo end
 ), pagina as (
   select r.*,coalesce(r.id=s.id,false) suggerita from rate r cross join suggerita s
   order by suggerita desc,r.dal,r.id limit 50 offset greatest(0,least(p_pagina-1,999999))*50
 )
 select jsonb_build_object('totale',(select count(*) from rate),
   'righe',coalesce((select jsonb_agg(p order by suggerita desc,dal,id) from pagina p),'[]'::jsonb))
$$;
revoke all on function gestiquot.rate_incasso(uuid,int,uuid,numeric) from public,anon;
grant execute on function gestiquot.rate_incasso(uuid,int,uuid,numeric) to authenticated;

-- I totali della scheda non dipendono dalla pagina di quietanze visualizzata.
create function gestiquot.riepilogo_polizza(p_polizza uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('incassato',q.incassato,'residuo',q.residuo,'numero',v.numero,
   'compagnia',v.compagnia,'produttore',v.produttore,'pagato',v.pagato,'percentuale',v.percentuale)
 from (select coalesce(sum(case when stato='incassata' then premio_lordo else acconto end),0) incassato,
   coalesce(sum(premio_lordo-acconto) filter(where stato='da_incassare'),0) residuo
   from gestiquot.quietanze where polizza_id=p_polizza) q
 cross join (select count(*) numero,coalesce(sum(importo_compagnia),0) compagnia,
   coalesce(sum(importo_produttore),0) produttore,
   coalesce(sum(importo_produttore) filter(where stato_produttore='pagata'),0) pagato,
   case when min(percentuale_produttore)=max(percentuale_produttore) then min(percentuale_produttore) end percentuale
   from gestiquot.provvigioni_polizza where polizza_id=p_polizza) v
$$;
revoke all on function gestiquot.riepilogo_polizza(uuid) from public,anon;
grant execute on function gestiquot.riepilogo_polizza(uuid) to authenticated;

-- Il riepilogo per soggetto ha pagina e ordinamento indipendenti dai movimenti.
-- Per le esportazioni complete si continua a chiamare estratto_conto.
create function gestiquot.pagina_estratto(
 p_tipo text,p_soggetto uuid,p_dal date,p_al date,p_sezione text,p_filtro text,p_pagina int,p_ricerca text,
 p_gruppo int,p_ordine int
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  dati jsonb;
  risultato jsonb;
  campo text;
begin
  if p_sezione not in ('premi','provvigioni','riversamenti','pagamenti') then raise exception 'Sezione non valida'; end if;
  dati:=gestiquot.estratto_conto(p_tipo,p_soggetto,p_dal,p_al,p_sezione,p_filtro,p_pagina,p_ricerca);
  campo:=coalesce((case when p_tipo='produttori'
    then array['nome','iniziale','maturato','pagamenti','saldo']
    else array['nome','premi','riversato','maturato','saldato','residuo'] end)[abs(p_ordine)],'nome');
  with righe as (
    select x,case when campo='nome' then x->>'nome' end nome,
      case when campo='nome' then null
           when campo in ('iniziale','saldo') and (x->>'senza_data')::int>0 then null
           when campo='saldo' then (x->>'iniziale')::numeric+(x->>'maturato')::numeric-(x->>'pagamenti')::numeric
           when campo='residuo' then (x->>'maturato')::numeric-(x->>'saldato')::numeric
           else (x->>campo)::numeric end valore
    from jsonb_array_elements(dati->'soggetti') x
  ), ordinate as (
    select x,row_number() over(order by case when p_ordine<0 then nome end desc nulls last,nome,
      case when p_ordine<0 then -valore else valore end nulls last,x->>'id') posizione from righe
  ), totali as (
    select jsonb_object_agg(k,somma) obj from (
      select k,sum(v::numeric) somma from righe cross join lateral jsonb_each_text(x) e(k,v)
      where k in ('premi','riversato','maturato','saldato','iniziale','pagamenti','anomalie','verificate','in_verifica',
        'assenti','fatture','aperte','mancanti','senza_data') group by k
    ) sommate
  )
  select jsonb_build_object('totali',(select obj from totali),'numero_soggetti',count(*),
    'soggetti',coalesce(jsonb_agg(x order by posizione) filter(where posizione between (p_gruppo-1)*50+1 and p_gruppo*50),'[]'::jsonb))
  from ordinate into risultato;
  return dati||risultato;
end $$;
revoke all on function gestiquot.pagina_estratto(text,uuid,date,date,text,text,int,text,int,int) from public,anon;
grant execute on function gestiquot.pagina_estratto(text,uuid,date,date,text,text,int,text,int,int) to authenticated;
