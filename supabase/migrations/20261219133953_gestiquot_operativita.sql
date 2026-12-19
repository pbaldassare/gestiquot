-- Abbinamento di un movimento bancario alle rate che copre: tutto o niente.
-- Girano con i diritti di chi chiama: la RLS lascia scrivere solo lo staff dell'agenzia.

create or replace function gestiquot.abbina_movimento(p_movimento uuid, p_cliente uuid, p_quietanze uuid[]) returns void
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

  -- Il precedente UPDATE blocca le rate. Un errore annulla l'intera transazione.
  if m.importo <= 0 or m.importo is distinct from
      (select sum(premio_lordo) from gestiquot.quietanze where id = any(p_quietanze)) then
    raise exception 'Il totale delle rate deve coincidere con il movimento';
  end if;

  insert into gestiquot.movimenti_quietanze (agenzia_id, movimento_id, quietanza_id, importo)
  select m.agenzia_id, m.id, q.id, q.premio_lordo from gestiquot.quietanze q where q.id = any (p_quietanze);
  update gestiquot.movimenti_bancari set stato = 'abbinato', cliente_id = p_cliente where id = m.id;
end $$;


-- Elenchi paginati. Conservare le regole di accesso delle tabelle di origine.
create view gestiquot.elenco_polizze with (security_invoker=true) as
select p.id,p.numero,p.targa,p.decorrenza,p.scadenza,p.premio_lordo,p.frazionamento,p.stato,p.tipo,
 p.compagnia_id,p.ramo_id,p.produttore_id,c.denominazione cliente_nome,r.nome ramo_nome,
 jsonb_build_object('id',c.id,'denominazione',c.denominazione,'email',c.email,'telefono',c.telefono) cliente,
 jsonb_build_object('ragione_sociale',a.ragione_sociale) compagnia,
 jsonb_build_object('nome',r.nome) ramo,jsonb_build_object('nome',d.nome) produttore,
 concat_ws(' ',p.numero,p.targa,c.denominazione,a.ragione_sociale,r.nome,d.nome) ricerca,
 p.stato='attiva' and p.scadenza between current_date and current_date+60 imminente
from gestiquot.polizze p left join gestiquot.clienti c on c.id=p.cliente_id
left join gestiquot.compagnie a on a.id=p.compagnia_id left join gestiquot.rami r on r.id=p.ramo_id
left join gestiquot.produttori d on d.id=p.produttore_id;

create view gestiquot.elenco_clienti with (security_invoker=true) as
select c.id,c.tipo,c.denominazione,c.codice_fiscale,c.partita_iva,c.email,c.telefono,c.comune,c.provincia,
 case when a.id is not null then jsonb_build_object('nome',a.nome,'colore',a.colore) end classe,
 d.nome produttore_nome,jsonb_build_object('nome',d.nome) produttore,
 (select count(*) from gestiquot.polizze p where p.cliente_id=c.id) numero_polizze,
 concat_ws(' ',c.denominazione,c.codice_fiscale,c.partita_iva,c.email,c.telefono,c.comune) ricerca
from gestiquot.clienti c left join gestiquot.classi_clienti a on a.id=c.classe_id
left join gestiquot.produttori d on d.id=c.produttore_id;

create view gestiquot.elenco_sinistri with (security_invoker=true) as
select s.id,s.numero,s.tipo,s.stato,s.data_accadimento,s.data_denuncia,s.riserva,s.liquidato,p.cliente_nome,
 jsonb_build_object('id',p.id,'numero',p.numero,'targa',p.targa,'cliente',p.cliente) polizza,
 concat_ws(' ',s.numero,s.tipo,p.ricerca) ricerca
from gestiquot.sinistri s join gestiquot.elenco_polizze p on p.id=s.polizza_id;

create view gestiquot.elenco_movimenti_bancari with (security_invoker=true) as
select m.id,m.data_operazione,m.data_valuta,m.importo,m.ordinante,m.causale,m.stato,m.conto_id,
 case when c.id is not null then jsonb_build_object('id',c.id,'denominazione',c.denominazione) end cliente,
 jsonb_build_object('id',a.id,'nome',a.nome) conto,
 concat_ws(' ',m.ordinante,m.causale,c.denominazione) ricerca
from gestiquot.movimenti_bancari m left join gestiquot.clienti c on c.id=m.cliente_id
left join gestiquot.conti_correnti a on a.id=m.conto_id;

create view gestiquot.totali_compagnie with (security_invoker=true) as
select p.compagnia_id id,sum(v.importo_compagnia) atteso,
 coalesce(sum(v.importo_compagnia) filter(where v.incassata_da_compagnia),0) ricevuto
from gestiquot.provvigioni v join gestiquot.quietanze q on q.id=v.quietanza_id
join gestiquot.polizze p on p.id=q.polizza_id where gestiquot.is_staff() group by 1;

create view gestiquot.totali_produttori with (security_invoker=true) as
select d.id,d.nome,d.email,d.provvigione_pct,
 coalesce(v.n,0) quietanze,coalesce(v.maturato,0) maturato,coalesce(v.pagato,0) pagato,
 coalesce(p.premi,0) premi
from gestiquot.produttori d
left join (select produttore_id,count(*) n,sum(importo_produttore) maturato,
 sum(importo_produttore) filter(where stato_produttore='pagata') pagato
 from gestiquot.provvigioni_polizza group by 1) v on v.produttore_id=d.id
left join (select produttore_id,sum(premio_lordo) premi from gestiquot.polizze where stato='attiva' group by 1) p on p.produttore_id=d.id;

-- Diario interno. I dati contrattuali e gli incassi restano indipendenti.
create table gestiquot.diario (
 id uuid primary key default gen_random_uuid(),
 agenzia_id uuid not null default gestiquot.mia_agenzia(),
 polizza_id uuid not null, quietanza_id uuid,
 autore uuid not null default auth.uid(), creato_il timestamptz not null default now(),
 fase text not null, nota text not null default '' check(length(nota)<=1500),
 richiamo date, incaricato uuid,
 foreign key (agenzia_id,polizza_id) references gestiquot.polizze(agenzia_id,id),
 foreign key (agenzia_id,quietanza_id) references gestiquot.quietanze(agenzia_id,id),
 foreign key (agenzia_id,incaricato) references gestiquot.utenti(agenzia_id,id),
 check (case when quietanza_id is null then fase in ('Da contattare','Contattato','Preventivo inviato','In attesa','Rinnovato','Perso')
 else fase in ('Da sollecitare','Sollecitato','Promessa di pagamento','In verifica') end),
 check(fase<>'Perso' or length(trim(nota))>0)
);
create index diario_pratica on gestiquot.diario(polizza_id,quietanza_id,creato_il desc);
alter table gestiquot.diario enable row level security;
revoke all on gestiquot.diario from public,anon,authenticated;
grant select,insert(polizza_id,quietanza_id,fase,nota,richiamo,incaricato) on gestiquot.diario to authenticated;
create policy diario_lettura on gestiquot.diario for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy diario_scrittura on gestiquot.diario for insert to authenticated
 with check (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff())
 and autore=(select auth.uid())
 and (quietanza_id is null or exists(select from gestiquot.quietanze q where q.id=diario.quietanza_id and q.polizza_id=diario.polizza_id)));

create view gestiquot.scadenze with (security_invoker=true) as
select t.*,d.fase,d.richiamo,d.incaricato,d.nota,
 coalesce(d.richiamo<=current_date,false) da_richiamare,t.termine-current_date giorni
from (
 select p.id,p.id polizza_id,null::uuid quietanza_id,p.scadenza termine,p.premio_lordo importo,
 p.numero,p.targa,p.cliente,p.produttore,p.ramo,p.compagnia,p.ricerca,p.produttore_id,p.ramo_id,p.compagnia_id,
 null::integer numero_rata,'polizze' categoria
 from gestiquot.elenco_polizze p where p.stato in ('attiva','scaduta') and (p.stato='attiva' or p.scadenza<current_date)
 union all
 select q.id,p.id,q.id,q.dal,q.premio_lordo,p.numero,p.targa,p.cliente,p.produttore,p.ramo,p.compagnia,
 p.ricerca,p.produttore_id,p.ramo_id,p.compagnia_id,q.numero_rata,'rate'
 from gestiquot.quietanze q join gestiquot.elenco_polizze p on p.id=q.polizza_id where q.stato='da_incassare'
) t left join lateral (
 select * from gestiquot.diario x where x.polizza_id=t.polizza_id and x.quietanza_id is not distinct from t.quietanza_id
 order by x.creato_il desc,x.id desc limit 1
) d on true;

revoke all on gestiquot.elenco_polizze,gestiquot.elenco_clienti,gestiquot.elenco_sinistri,
 gestiquot.elenco_movimenti_bancari,gestiquot.totali_compagnie,gestiquot.totali_produttori,gestiquot.scadenze from public,anon;
grant select on gestiquot.elenco_polizze,gestiquot.elenco_clienti,gestiquot.elenco_sinistri,
 gestiquot.elenco_movimenti_bancari,gestiquot.totali_compagnie,gestiquot.totali_produttori,gestiquot.scadenze to authenticated;

create function gestiquot.agenda(p_categoria text,p_periodo text,p_ricerca text,p_filtri jsonb,p_pagina int)
returns jsonb language sql stable security invoker set search_path='' as $$
 with filtrate as materialized (
  select s.* from gestiquot.scadenze s where categoria=p_categoria
   and (coalesce(p_ricerca,'')='' or strpos(lower(ricerca),lower(p_ricerca))>0)
   and (not (p_filtri ? 'compagnia') or compagnia_id::text=p_filtri->>'compagnia')
   and (not (p_filtri ? 'ramo') or ramo_id::text=p_filtri->>'ramo')
   and (not (p_filtri ? 'produttore') or coalesce(produttore_id::text,'diretto')=p_filtri->>'produttore')
   and (not (p_filtri ? 'incaricato') or incaricato::text=p_filtri->>'incaricato')
   and (not (p_filtri ? 'fase') or coalesce(fase,case when categoria='rate' then 'Da sollecitare' else 'Da contattare' end)=p_filtri->>'fase')
 ), selezione as (
  select * from filtrate where case p_periodo
    when 'tutte' then true when 'ritardo' then giorni<0 when 'richiami' then da_richiamare
    else giorni between 0 and p_periodo::integer end
 ), pagina as (
  select * from selezione order by case when p_periodo='richiami' then richiamo end,termine,id
  limit 30 offset greatest(0,least(p_pagina,100000))*30
 )
 select jsonb_build_object('totale',(select count(*) from selezione),
 'importo',(select coalesce(sum(importo),0) from selezione),
 'ritardo',(select count(*) from filtrate where giorni<0),
 'richiami',(select count(*) from filtrate where da_richiamare),
 'righe',coalesce((select jsonb_agg(pagina) from pagina),'[]'::jsonb))
$$;
revoke all on function gestiquot.agenda(text,text,text,jsonb,int) from public,anon;
grant execute on function gestiquot.agenda(text,text,text,jsonb,int) to authenticated;

-- Bucket dedicato. Le regole restrittive impediscono che permessi di altre app si sommino.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('gestiquot-sinistri','gestiquot-sinistri',false,10485760,array['application/pdf','image/jpeg','image/png']);
create policy gq_documenti_limite on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'gestiquot-sinistri' or
 (gestiquot.is_staff() and exists(select from gestiquot.sinistri s where s.id::text=split_part(storage.objects.name,'/',1))))
 with check (bucket_id<>'gestiquot-sinistri' or
 (gestiquot.is_staff() and exists(select from gestiquot.sinistri s where s.id::text=split_part(storage.objects.name,'/',1))));
create policy gq_documenti_anon on storage.objects as restrictive for all to anon
 using (bucket_id<>'gestiquot-sinistri') with check (bucket_id<>'gestiquot-sinistri');
create policy gq_documenti_lettura on storage.objects for select to authenticated using (bucket_id='gestiquot-sinistri');
create policy gq_documenti_inserimento on storage.objects for insert to authenticated with check (bucket_id='gestiquot-sinistri');
create policy gq_documenti_immutabili on storage.objects as restrictive for update to public
 using (bucket_id<>'gestiquot-sinistri') with check (bucket_id<>'gestiquot-sinistri');
create policy gq_documenti_conserva on storage.objects as restrictive for delete to public using (bucket_id<>'gestiquot-sinistri');
