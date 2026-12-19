-- Preparazione locale del portafoglio. Nessuna comunicazione con Omnia.
set local lock_timeout = '4s';
alter table gestiquot.agenzie add column numero_rui text;

-- Registro append-only. I riferimenti sono quelli verificati dall'operatore,
-- mai identificativi esterni assunti come chiavi Omnia.
create table gestiquot.omnia_verifiche (
  id uuid primary key default gen_random_uuid(),
  agenzia_id uuid not null default gestiquot.mia_agenzia(),
  polizza_id uuid not null,
  demo boolean not null,
  autore uuid not null default auth.uid(),
  creato_il timestamptz not null default clock_timestamp(),
  esito text not null check (esito in ('da_verificare','assente','presente','discordanza')),
  chiave text check (length(btrim(chiave)) between 1 and 80),
  cod_compagnia text check (length(btrim(cod_compagnia)) between 1 and 60),
  cod_produttore text check (length(btrim(cod_produttore)) between 1 and 60),
  punto_vendita text check (length(btrim(punto_vendita)) between 1 and 60),
  prodotto text check (length(btrim(prodotto)) between 1 and 60),
  rischio text check (length(btrim(rischio)) between 1 and 60),
  nota text check (length(btrim(nota)) between 1 and 500),
  check (esito <> 'presente' or chiave is not null),
  check (esito <> 'discordanza' or nota is not null),
  foreign key (agenzia_id,polizza_id) references gestiquot.polizze(agenzia_id,id) on delete cascade
);
create index omnia_ultima on gestiquot.omnia_verifiche (agenzia_id,polizza_id,demo,creato_il desc,id desc);
alter table gestiquot.omnia_verifiche enable row level security;
revoke all on gestiquot.omnia_verifiche from public,anon,authenticated;
grant select,insert(polizza_id,demo,esito,chiave,cod_compagnia,cod_produttore,punto_vendita,prodotto,rischio,nota)
 on gestiquot.omnia_verifiche to authenticated;
create policy lettura_staff on gestiquot.omnia_verifiche for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy registra_staff on gestiquot.omnia_verifiche for insert to authenticated
 with check (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff())
 and autore=(select auth.uid()) and exists (
   select 1 from gestiquot.polizze p join gestiquot.clienti c on c.id=p.cliente_id
   where p.id=omnia_verifiche.polizza_id and p.agenzia_id=omnia_verifiche.agenzia_id
     and omnia_verifiche.demo=(coalesce(p.external_id,'') ilike 'DEMO-%' or coalesce(c.external_id,'') ilike 'DEMO-%')
 ));

create view gestiquot.elenco_omnia with (security_invoker=true) as
with archivio as (
 select p.*,c.denominazione,
   (coalesce(p.external_id,'') ilike 'DEMO-%' or coalesce(c.external_id,'') ilike 'DEMO-%') demo,
   (upper(trim(coalesce(c.codice_fiscale,''))) ~ '^([A-Z0-9]{16}|[0-9]{11})$'
    or trim(coalesce(c.partita_iva,'')) ~ '^[0-9]{11}$') fiscale,
   co.ragione_sociale compagnia,pr.nome produttore,r.nome ramo,
   regexp_replace(upper(p.numero),'[^A-Z0-9]','','g') normalizzato
 from gestiquot.polizze p join gestiquot.clienti c on c.id=p.cliente_id
 join gestiquot.compagnie co on co.id=p.compagnia_id
 join gestiquot.rami r on r.id=p.ramo_id
 left join gestiquot.produttori pr on pr.id=p.produttore_id
 where (select gestiquot.is_staff()) and p.agenzia_id=(select gestiquot.mia_agenzia())
), confronti as (
 select a.*,v.esito,v.chiave,v.cod_compagnia,v.cod_produttore,v.punto_vendita,v.prodotto,v.rischio,v.nota,v.creato_il,
   count(*) over (partition by a.demo,a.compagnia_id,a.normalizzato) occorrenze,
   count(v.chiave) over (partition by a.demo,upper(trim(v.chiave))) riferimenti
 from archivio a left join lateral (
   select * from gestiquot.omnia_verifiche x
   where x.agenzia_id=a.agenzia_id and x.polizza_id=a.id and x.demo=a.demo
   order by x.creato_il desc,x.id desc limit 1
 ) v on true
), verifiche as (
 select a.id,a.agenzia_id,a.demo,a.numero,a.denominazione,a.compagnia,a.compagnia_id,a.produttore,a.produttore_id,
   a.ramo_id,a.ramo,a.targa,a.scadenza,a.decorrenza,a.premio_lordo,a.frazionamento,a.esito,a.chiave,
   a.cod_compagnia,a.cod_produttore,a.punto_vendita,a.prodotto,a.rischio,a.nota,a.creato_il,
   to_char(a.scadenza,'YYYY-MM') mese,
   concat_ws(' ',a.numero,a.denominazione,a.targa,a.compagnia,a.chiave) ricerca,
   case when exists(select 1 from gestiquot.polizze n where n.rinnova_id=a.id or n.sostituisce_id=a.id)
          then 'Rinnovata o sostituita'
        when d.fase in ('Rinnovato','Perso') then d.fase end esclusione,
   case when a.chiave is not null and a.riferimenti>1 then 'Chiave Omnia ripetuta'
        when a.occorrenze>1 then 'Numero simile nella stessa compagnia'
        when a.esito='discordanza' then a.nota end anomalia,
   array_remove(array[
     case when nullif(trim(a.denominazione),'') is null then 'Contraente' end,
     case when not a.fiscale then 'Codice fiscale o partita IVA' end,
     case when a.normalizzato='' then 'Numero polizza' end,
     case when a.decorrenza>=a.scadenza then 'Date contratto' end,
     case when coalesce(a.premio_lordo,0)<=0 then 'Premio lordo' end,
     case when a.cod_compagnia is null then 'Codice compagnia' end,
     case when a.produttore_id is not null and a.cod_produttore is null then 'Codice produttore' end,
     case when a.punto_vendita is null then 'Punto vendita' end,
     case when a.prodotto is null then 'Prodotto' end,
     case when a.rischio is null then 'Rischio' end
   ],null) mancanti
 from confronti a
 left join lateral (
   select fase from gestiquot.diario where polizza_id=a.id and quietanza_id is null order by creato_il desc,id desc limit 1
 ) d on true
 where a.stato='attiva' or (a.stato='scaduta' and a.scadenza<current_date)
)
select v.*,case when esclusione is not null then 'esclusa'
                when anomalia is not null then 'discordanza'
                when esito='presente' then 'presente'
                when cardinality(mancanti)>0 then 'incompleta'
                when esito='assente' then 'pronta'
                else 'verifica' end stato
from verifiche v;

create view gestiquot.elenco_omnia_storico with (security_invoker=true) as
 select v.*,p.numero,p.compagnia_id,p.ramo_id,p.produttore_id,co.ragione_sociale compagnia,c.denominazione,
   to_char(p.scadenza,'YYYY-MM') mese,concat_ws(' ',p.numero,c.denominazione,p.targa,co.ragione_sociale,v.chiave) ricerca
 from gestiquot.omnia_verifiche v join gestiquot.polizze p on p.id=v.polizza_id
 join gestiquot.clienti c on c.id=p.cliente_id join gestiquot.compagnie co on co.id=p.compagnia_id
 where (select gestiquot.is_staff()) and v.agenzia_id=(select gestiquot.mia_agenzia())
 and v.demo=(coalesce(p.external_id,'') ilike 'DEMO-%' or coalesce(c.external_id,'') ilike 'DEMO-%');
revoke all on gestiquot.elenco_omnia,gestiquot.elenco_omnia_storico from public,anon,authenticated;
grant select on gestiquot.elenco_omnia,gestiquot.elenco_omnia_storico to authenticated;
