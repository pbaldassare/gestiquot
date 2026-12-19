set local lock_timeout='3s';
-- Nessuna riscrittura di incassi storici. L'acconto è valorizzato solo sulle rate aperte.
alter table gestiquot.quietanze add column acconto numeric(12,2) not null default 0
 check (acconto=0 or (acconto>0 and acconto<premio_lordo and stato<>'incassata'));

create or replace function gestiquot.panoramica() returns jsonb
language sql stable set search_path = '' as $$
  with pol as (
    select p.premio_lordo, p.scadenza, p.decorrenza, p.tipo, p.stato,
           r.nome as ramo, c.ragione_sociale as compagnia, coalesce(pr.nome, 'Diretto agenzia') as produttore
    from gestiquot.polizze p
    join gestiquot.rami r on r.id = p.ramo_id
    join gestiquot.compagnie c on c.id = p.compagnia_id
    left join gestiquot.produttori pr on pr.id = p.produttore_id
  ),
  att as (select * from pol where stato = 'attiva'),
  mesi as (select generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month')::date as mese)
  select jsonb_build_object(
    'premi_in_vigore', (select coalesce(sum(premio_lordo), 0) from att),
    'polizze_attive', (select count(*) from att),
    'in_scadenza_30', (select count(*) from att where scadenza between current_date and current_date + 30),
    'in_scadenza_60', (select count(*) from att where scadenza between current_date and current_date + 60),
    'rate_da_incassare', (select jsonb_build_object('n', count(*), 'importo', coalesce(sum(premio_lordo-acconto), 0)) from gestiquot.quietanze where stato = 'da_incassare'),
    'rate_in_ritardo', (select jsonb_build_object('n', count(*), 'importo', coalesce(sum(premio_lordo-acconto), 0)) from gestiquot.quietanze where stato = 'da_incassare' and dal < current_date),
    'sinistri_aperti', (select count(*) from gestiquot.sinistri where stato in ('aperto', 'in_istruttoria')),
    'provvigioni_da_pagare', (select coalesce(sum(importo_produttore), 0) from gestiquot.provvigioni_polizza where stato_produttore = 'da_pagare'),
    'per_ramo', (select coalesce(jsonb_agg(x order by x.premi desc), '[]') from (select ramo as nome, sum(premio_lordo) as premi, count(*) as polizze from att group by 1) x),
    'per_compagnia', (select coalesce(jsonb_agg(x order by x.premi desc), '[]') from (select compagnia as nome, sum(premio_lordo) as premi, count(*) as polizze from att group by 1) x),
    'per_produttore', (select coalesce(jsonb_agg(x order by x.premi desc), '[]') from (select produttore as nome, sum(premio_lordo) as premi, count(*) as polizze from att group by 1) x),
    'andamento', (select jsonb_agg(jsonb_build_object(
        'mese', m.mese,
        'nuove', (select count(*) from pol where tipo = 'nuova' and date_trunc('month', decorrenza) = m.mese),
        'rinnovi', (select count(*) from pol where tipo = 'rinnovo' and date_trunc('month', decorrenza) = m.mese)) order by m.mese) from mesi m)
  );
$$;

create or replace view gestiquot.scadenze with (security_invoker=true) as
select t.*,d.fase,d.richiamo,d.incaricato,d.nota,
 coalesce(d.richiamo<=current_date,false) da_richiamare,t.termine-current_date giorni
from (
 select p.id,p.id polizza_id,null::uuid quietanza_id,p.scadenza termine,p.premio_lordo importo,
 p.numero,p.targa,p.cliente,p.produttore,p.ramo,p.compagnia,p.ricerca,p.produttore_id,p.ramo_id,p.compagnia_id,
 null::integer numero_rata,'polizze' categoria
 from gestiquot.elenco_polizze p where p.stato in ('attiva','scaduta') and (p.stato='attiva' or p.scadenza<current_date)
 union all
 select q.id,p.id,q.id,q.dal,(q.premio_lordo-q.acconto)::numeric(12,2),p.numero,p.targa,p.cliente,p.produttore,p.ramo,p.compagnia,
 p.ricerca,p.produttore_id,p.ramo_id,p.compagnia_id,q.numero_rata,'rate'
 from gestiquot.quietanze q join gestiquot.elenco_polizze p on p.id=q.polizza_id where q.stato='da_incassare'
) t left join lateral (
 select * from gestiquot.diario x where x.polizza_id=t.polizza_id and x.quietanza_id is not distinct from t.quietanza_id
 order by x.creato_il desc,x.id desc limit 1
) d on true;

create table gestiquot.prima_nota (
 id uuid primary key default gen_random_uuid(),
 agenzia_id uuid not null references gestiquot.agenzie(id),
 progressivo bigint not null,
 giorno date not null, creato_il timestamptz not null default clock_timestamp(),
 operatore uuid not null, operatore_nome text not null,
 intestazione jsonb not null, cliente_id uuid, cliente text,
 tipo text not null check(tipo in ('Incasso','Entrata','Uscita','Storno')),
 metodo text not null check(metodo in ('Contanti','POS','Bonifico')),
 importo numeric(14,2) not null check(importo<>0),
 causale text not null, dettagli jsonb not null,
 movimento_id uuid, storno_di uuid unique references gestiquot.prima_nota(id),
 richiesta uuid not null, dati_richiesta jsonb not null,
 unique(agenzia_id,progressivo), unique(agenzia_id,richiesta),
 foreign key(agenzia_id,cliente_id) references gestiquot.clienti(agenzia_id,id),
 foreign key(agenzia_id,movimento_id) references gestiquot.movimenti_bancari(agenzia_id,id)
);
create index prima_nota_giorno on gestiquot.prima_nota(agenzia_id,giorno,progressivo);
create index prima_nota_banca on gestiquot.prima_nota(agenzia_id,movimento_id) where movimento_id is not null;
create index prima_nota_cliente on gestiquot.prima_nota(agenzia_id,cliente_id);
create table gestiquot.chiusure_cassa (
 agenzia_id uuid not null references gestiquot.agenzie(id), giorno date not null,
 operatore uuid not null, operatore_nome text not null, creato_il timestamptz not null default clock_timestamp(),
 fondo numeric(14,2) not null, contanti numeric(14,2) not null, pos numeric(14,2) not null,
 bonifici numeric(14,2) not null, contato numeric(14,2) not null, pos_verificato numeric(14,2) not null,
 nota text not null, ultimo bigint not null, primary key(agenzia_id,giorno)
);
alter table gestiquot.prima_nota enable row level security;
alter table gestiquot.chiusure_cassa enable row level security;
revoke all on gestiquot.prima_nota,gestiquot.chiusure_cassa from public,anon,authenticated;
grant select on gestiquot.prima_nota,gestiquot.chiusure_cassa to authenticated;
create policy lettura_nota on gestiquot.prima_nota for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy lettura_chiusure on gestiquot.chiusure_cassa for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));

-- Un solo punto di scrittura, fuori dagli schemi esposti. Nessun parametro per scegliere l'agenzia.
create schema gestiquot_cassa;
revoke all on schema gestiquot_cassa from public,anon;
grant usage on schema gestiquot_cassa to authenticated;

create function gestiquot_cassa.scrivi(d jsonb) returns uuid
 language plpgsql security definer set search_path='' as $$
declare
 a uuid:=gestiquot.mia_agenzia(); u uuid:=auth.uid(); oper text;
 oggi date:=(clock_timestamp() at time zone 'Europe/Rome')::date;
 g date:=coalesce((d->>'giorno')::date,oggi);
 az text:=d->>'tipo'; mezzo text:=d->>'metodo'; motivo text:=trim(coalesce(d->>'causale',''));
 rid uuid:=(d->>'richiesta')::uuid; risultato uuid;
 cid uuid:=(d->>'cliente')::uuid; nome text; intest jsonb;
 mid uuid:=(d->>'movimento')::uuid; m gestiquot.movimenti_bancari;
 orig gestiquot.prima_nota; q gestiquot.quietanze; p gestiquot.polizze;
 n bigint; voce jsonb; righe jsonb:=d->'rate'; dettaglio jsonb:='[]'; gia uuid[]:='{}';
 quota numeric; versato numeric; totale numeric:=0; residuo numeric; data_pag date;
 fondo numeric; contato numeric; pos_v numeric; cash numeric; pos numeric; banca numeric; prec date;
begin
 if u is null or a is null or not gestiquot.is_staff() then raise exception 'Accesso riservato all’ufficio'; end if;
 if g>oggi or not isfinite(g) or length(motivo)>500 then raise exception 'Data o causale non valida'; end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text, 491));
 select coalesce(nullif(nome_utente.nome,''),nome_utente.email,'Ufficio') into oper from gestiquot.utenti nome_utente where id=u;
 if rid is not null then
   select id into risultato from gestiquot.prima_nota where agenzia_id=a and richiesta=rid;
   if found then
     if exists(select from gestiquot.prima_nota where id=risultato and (dati_richiesta<>d or operatore<>u)) then
       raise exception 'Richiesta già registrata con altri dati. Controlla la prima nota'; end if;
     return risultato;
   end if;
 end if;
 select max(giorno) into prec from gestiquot.chiusure_cassa where agenzia_id=a;
 if g<=prec then raise exception 'Giornata già chiusa'; end if;
 if az='Chiusura' then
   if exists(select from gestiquot.prima_nota where agenzia_id=a and giorno<g and (prec is null or giorno>prec)) then
     raise exception 'Chiudi prima le giornate precedenti con movimenti'; end if;
   select coalesce(sum(importo) filter(where metodo='Contanti'),0),
          coalesce(sum(importo) filter(where metodo='POS'),0),
          coalesce(sum(importo) filter(where metodo='Bonifico'),0),coalesce(max(progressivo),0)
     into cash,pos,banca,n from gestiquot.prima_nota where agenzia_id=a and giorno=g;
   if n is distinct from (d->>'ultimo')::bigint or prec is distinct from (d->>'precedente')::date then
     raise exception 'Il registro è cambiato. Aggiorna i totali'; end if;
   select cc.contato into fondo from gestiquot.chiusure_cassa cc where agenzia_id=a and giorno=prec;
   fondo:=coalesce(fondo,(d->>'fondo')::numeric);
   contato:=(d->>'contato')::numeric; pos_v:=(d->>'pos_verificato')::numeric;
   if fondo is null or contato is null or pos_v is null or fondo<0 or contato<0 or
     exists(select from unnest(array[fondo,contato,pos_v]) x where x<>round(x,2) or abs(x)>999999999999.99)
     then raise exception 'Importi di chiusura non validi'; end if;
   if (contato<>fondo+cash or pos_v<>pos) and motivo='' then raise exception 'Specifica la causa delle differenze'; end if;
   insert into gestiquot.chiusure_cassa(agenzia_id,giorno,operatore,operatore_nome,fondo,contanti,pos,bonifici,contato,pos_verificato,nota,ultimo)
    values(a,g,u,oper,fondo,cash,pos,banca,contato,pos_v,motivo,n);
   return null;
 end if;
 if g<>oggi then raise exception 'La data operativa è cambiata. Aggiorna la pagina'; end if;
 if rid is null then raise exception 'Richiesta mancante'; end if;
 if az='Storno' then
   if motivo='' then raise exception 'Indica la motivazione'; end if;
   select * into orig from gestiquot.prima_nota where agenzia_id=a and id=(d->>'originale')::uuid and tipo<>'Storno';
   if not found or exists(select from gestiquot.prima_nota where storno_di=orig.id) then raise exception 'Operazione assente o già stornata'; end if;
   mezzo:=orig.metodo; cid:=orig.cliente_id; mid:=orig.movimento_id; righe:=orig.dettagli;
   motivo:='Storno n. '||orig.progressivo||' · '||motivo;
 elsif az in ('Entrata','Uscita') then
   if motivo='' or mezzo is distinct from 'Contanti' then raise exception 'Causale e contanti obbligatori'; end if;
   totale:=(d->>'importo')::numeric; cid:=null; mid:=null;
   if totale is null or totale<=0 or totale<>round(totale,2) or totale>999999999999.99 then raise exception 'Importo non valido'; end if;
   if az='Uscita' then totale:=-totale; end if;
 elsif az is distinct from 'Incasso' then raise exception 'Operazione non valida';
 end if;
 if (az='Incasso' or orig.tipo='Incasso') then
   if mid is not null then
     select * into m from gestiquot.movimenti_bancari where agenzia_id=a and id=mid for update;
     if not found or m.importo<=0 or m.stato<> (case when az='Storno' then 'abbinato' else 'importato' end)
       then raise exception 'Movimento non disponibile'; end if;
     mezzo:='Bonifico'; data_pag:=m.data_operazione;
     if az='Incasso' then motivo:='Bonifico del '||to_char(m.data_operazione,'DD/MM/YYYY'); end if;
   elsif mezzo is null or mezzo not in ('POS','Contanti') then raise exception 'Metodo non valido';
   else data_pag:=oggi; end if;
   select denominazione into nome from gestiquot.clienti where agenzia_id=a and id=cid;
   if not found or jsonb_typeof(righe) is distinct from 'array' or jsonb_array_length(righe) not between 1 and 200
     then raise exception 'Verifica cliente e rate'; end if;
   for voce in select value from jsonb_array_elements(righe) order by value->>'id' loop
     select * into q from gestiquot.quietanze where agenzia_id=a and id=(voce->>'id')::uuid for update;
     if not found or q.id=any(gia) or q.stato not in ('da_incassare','incassata') then raise exception 'Rata assente, sospesa o duplicata'; end if;
     gia:=array_append(gia,q.id);
     select * into p from gestiquot.polizze where agenzia_id=a and id=q.polizza_id and cliente_id=cid;
     if not found then raise exception 'Cliente non corrispondente'; end if;
     versato:=case when q.stato='incassata' then q.premio_lordo else q.acconto end;
     quota:=(voce->>'quota')::numeric;
     if quota is null or quota<=0 or quota<>round(quota,2) or quota>q.premio_lordo then raise exception 'Importo rata non valido'; end if;
     if az='Storno' then
       if versato<quota or q.premio_lordo is distinct from (voce->>'premio')::numeric then raise exception 'Rata modificata. Verificare lo storico'; end if;
       versato:=versato-quota;
     else
       if q.stato<>'da_incassare' or quota>q.premio_lordo-versato or
          (voce->>'residuo')::numeric is distinct from q.premio_lordo-versato then
         raise exception 'Residuo cambiato o superato. Aggiorna le rate'; end if;
       versato:=versato+quota;
     end if;
     residuo:=q.premio_lordo-versato;
     update gestiquot.quietanze set stato=case when residuo=0 then 'incassata' else 'da_incassare' end,
       data_incasso=case when residuo=0 then data_pag end, acconto=case when residuo=0 then 0 else versato end
       where agenzia_id=a and id=q.id;
     dettaglio:=dettaglio||jsonb_build_array(jsonb_build_object('id',q.id,'polizza',p.numero,'numero',q.numero_rata,
       'quota',quota,'residuo',residuo,'premio',q.premio_lordo,'scadenza',q.dal));
     totale:=totale+quota;
     if mid is not null and az='Incasso' then
       insert into gestiquot.movimenti_quietanze(agenzia_id,movimento_id,quietanza_id,importo) values(a,mid,q.id,quota);
     end if;
   end loop;
   if mid is not null then
     if totale<>m.importo then raise exception 'Il totale delle rate deve coincidere con il movimento'; end if;
     if az='Storno' then
       delete from gestiquot.movimenti_quietanze where agenzia_id=a and movimento_id=mid;
       update gestiquot.movimenti_bancari set stato='importato',cliente_id=null where agenzia_id=a and id=mid;
     else
       update gestiquot.movimenti_bancari set stato='abbinato',cliente_id=cid where agenzia_id=a and id=mid;
     end if;
   end if;
 end if;
 if az='Storno' then totale:=-orig.importo; end if;
 select coalesce(max(progressivo),0)+1 into n from gestiquot.prima_nota where agenzia_id=a;
 select jsonb_build_object('nome',ag.nome,'piva',ag.partita_iva,'indirizzo',ag.indirizzo,'comune',ag.comune)
  into intest from gestiquot.agenzie ag where ag.id=a;
 insert into gestiquot.prima_nota(agenzia_id,progressivo,giorno,operatore,operatore_nome,intestazione,cliente_id,cliente,
   tipo,metodo,importo,causale,dettagli,movimento_id,storno_di,richiesta,dati_richiesta)
 values(a,n,g,u,oper,intest,cid,nome,az,mezzo,totale,motivo,dettaglio,mid,orig.id,rid,d)
 returning id into risultato;
 return risultato;
end $$;
revoke all on function gestiquot_cassa.scrivi(jsonb) from public,anon;
grant execute on function gestiquot_cassa.scrivi(jsonb) to authenticated;

create function gestiquot.registra_cassa(d jsonb) returns uuid language sql security invoker set search_path='' as $$
 select gestiquot_cassa.scrivi(d);
$$;
revoke all on function gestiquot.registra_cassa(jsonb) from public,anon;
grant execute on function gestiquot.registra_cassa(jsonb) to authenticated;

-- Anche i client precedenti passano per il registro. Nessun acconto implicito.
create or replace function gestiquot.abbina_movimento(p_movimento uuid,p_cliente uuid,p_quietanze uuid[]) returns void
language plpgsql set search_path='' as $$
declare rate jsonb;
begin
 select jsonb_agg(jsonb_build_object('id',x.id,'quota',q.premio_lordo-q.acconto,'residuo',q.premio_lordo-q.acconto))
 into rate from unnest(p_quietanze) x(id) left join gestiquot.quietanze q on q.id=x.id;
 if not gestiquot.is_staff() then raise exception 'Movimento non trovato o già abbinato'; end if;
 if p_movimento is null then raise exception 'Movimento mancante'; end if;
 perform gestiquot.registra_cassa(jsonb_build_object('tipo','Incasso','movimento',p_movimento,'cliente',p_cliente,
   'richiesta',gen_random_uuid(),'rate',rate));
end $$;

create or replace function gestiquot.annulla_abbinamento(p_movimento uuid) returns void
language plpgsql set search_path = '' as $$
declare originale uuid;
begin
 if not gestiquot.is_staff() then raise exception 'Accesso riservato all’ufficio'; end if;
 perform pg_advisory_xact_lock(hashtextextended(gestiquot.mia_agenzia()::text,491));
 select n.id into originale from gestiquot.prima_nota n where n.movimento_id=p_movimento and n.tipo='Incasso'
 and not exists(select from gestiquot.prima_nota s where s.storno_di=n.id);
 if found then
   perform gestiquot.registra_cassa(jsonb_build_object('tipo','Storno','originale',originale,
    'richiesta',gen_random_uuid(),'causale','Annullamento abbinamento bancario'));
   return;
 end if;
 -- Vecchi abbinamenti senza prima nota, mai applicare a quietanze con acconti.
 if exists(select from gestiquot.movimenti_quietanze mq join gestiquot.quietanze q on q.id=mq.quietanza_id
    where mq.movimento_id=p_movimento and (q.acconto<>0 or q.premio_lordo<>mq.importo or q.stato<>'incassata')) then
    raise exception 'Verificare il movimento storico'; end if;
  update gestiquot.movimenti_bancari set stato = 'importato', cliente_id = null where id = p_movimento and stato = 'abbinato';
  if not found then raise exception 'Movimento non trovato o non abbinato'; end if;
  update gestiquot.quietanze set stato = 'da_incassare', data_incasso = null
  where stato = 'incassata' and id in (select quietanza_id from gestiquot.movimenti_quietanze where movimento_id = p_movimento);
  delete from gestiquot.movimenti_quietanze where movimento_id = p_movimento;
end $$;


create function gestiquot.giornale(p_giorno date default null,p_pagina int default 0,p_filtro text default '')
returns jsonb language sql stable security invoker set search_path='' as $$
 with oggi as (select (now() at time zone 'Europe/Rome')::date val),
 param as (select coalesce(p_giorno,val) g,val from oggi),
 prec as (select * from gestiquot.chiusure_cassa where giorno<(select g from param) order by giorno desc limit 1),
 righe as (select * from gestiquot.prima_nota where giorno=(select g from param)),
 filtrate as (select * from righe where coalesce(p_filtro,'')='' or
  strpos(lower(concat_ws(' ',progressivo,metodo,tipo,cliente,causale,dettagli::text)),lower(p_filtro))>0),
 pagina as (select r.*,s.progressivo stornata_da from filtrate r left join gestiquot.prima_nota s on s.storno_di=r.id
  order by r.progressivo desc limit 40 offset greatest(0,least(p_pagina,100000))*40)
 select jsonb_build_object(
 'oggi',val,'giorno',g,'chiusura',(select to_jsonb(c) from gestiquot.chiusure_cassa c where giorno=g),
 'precedente',(select giorno from prec),'fondo',(select contato from prec),
 'ultimo',(select coalesce(max(progressivo),0) from righe),
 'aperta',(select min(giorno) from gestiquot.prima_nota where giorno>coalesce((select max(giorno) from gestiquot.chiusure_cassa),'-infinity'::date)),
 'contanti',(select coalesce(sum(importo),0) from righe where metodo='Contanti'),
 'pos',(select coalesce(sum(importo),0) from righe where metodo='POS'),
 'bonifici',(select coalesce(sum(importo),0) from righe where metodo='Bonifico'),
 'incassi',(select coalesce(sum(r.importo),0) from righe r left join gestiquot.prima_nota o on o.id=r.storno_di
   where r.tipo='Incasso' or o.tipo='Incasso'),
 'totale',(select count(*) from filtrate),
 'righe',coalesce((select jsonb_agg(to_jsonb(pagina)-'dati_richiesta' order by progressivo desc) from pagina),'[]'::jsonb)
 ) from param where gestiquot.is_staff();
$$;
revoke all on function gestiquot.giornale(date,int,text) from public,anon;
grant execute on function gestiquot.giornale(date,int,text) to authenticated;
