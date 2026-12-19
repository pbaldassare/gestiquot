-- Registrazioni interne di bonifici già eseguiti. Nessun movimento di cassa generato.
set local lock_timeout='3s';
create table gestiquot.riversamenti (
  id uuid primary key default gen_random_uuid(),
  agenzia_id uuid not null default gestiquot.mia_agenzia(),
  compagnia_id uuid not null,
  giorno date not null check (isfinite(giorno)),
  importo numeric(14,2) not null check (abs(importo) between 0.01 and 999999999999.99),
  riferimento text not null check (length(btrim(riferimento)) between 1 and 120),
  nota text not null default '' check (length(nota)<=500),
  storno_di uuid unique,
  autore uuid not null default auth.uid(),
  creato_il timestamptz not null default clock_timestamp(),
  unique (agenzia_id,compagnia_id,id),
  foreign key (agenzia_id,compagnia_id) references gestiquot.compagnie(agenzia_id,id),
  foreign key (agenzia_id,compagnia_id,storno_di) references gestiquot.riversamenti(agenzia_id,compagnia_id,id),
  check ((storno_di is null and importo>0) or (storno_di is not null and importo<0 and length(trim(nota))>0))
);
create index riversamenti_giorno on gestiquot.riversamenti(agenzia_id,compagnia_id,giorno);
create unique index riversamenti_riferimento on gestiquot.riversamenti
 (agenzia_id,compagnia_id,lower(regexp_replace(riferimento,'[[:space:]]+','','g'))) where storno_di is null;
alter table gestiquot.riversamenti enable row level security;
revoke all on gestiquot.riversamenti from public,anon,authenticated;
grant select,insert(compagnia_id,giorno,importo,riferimento,nota,storno_di) on gestiquot.riversamenti to authenticated;
create policy riversamenti_staff on gestiquot.riversamenti for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy riversamenti_nuovi on gestiquot.riversamenti for insert to authenticated
 with check (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()) and autore=(select auth.uid()));

create function gestiquot.controlla_riversamento() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare orig gestiquot.riversamenti;
begin
  if not gestiquot.is_staff() or new.agenzia_id is distinct from gestiquot.mia_agenzia()
    then raise exception 'Operazione riservata all’ufficio'; end if;
  if new.giorno>(clock_timestamp() at time zone 'Europe/Rome')::date then raise exception 'Data futura'; end if;
  new.riferimento:=btrim(new.riferimento);
  new.nota:=btrim(new.nota);
  if new.storno_di is not null then
    select * into orig from gestiquot.riversamenti where id=new.storno_di
      and compagnia_id=new.compagnia_id and storno_di is null;
    if not found or new.giorno<orig.giorno then raise exception 'Storno non valido'; end if;
    new.importo:=-orig.importo;
    new.riferimento:=orig.riferimento;
  end if;
  return new;
end $$;
revoke all on function gestiquot.controlla_riversamento() from public,anon;
create trigger riversamenti_verifica before insert on gestiquot.riversamenti
 for each row execute function gestiquot.controlla_riversamento();

-- La fatturazione è presente in produzione, ma non negli ambienti di sola gestione portafoglio.
do $$
begin
  if to_regclass('gestiquot.fatture') is not null then
    execute $v$create view gestiquot.ec_fatture with (security_invoker=true) as
      select id,agenzia_id,numero::text||'/'||anno::text as documento,stato::text
      from gestiquot.fatture where (select gestiquot.is_staff())$v$;
  else
    execute $v$create view gestiquot.ec_fatture with (security_invoker=true) as
      select null::uuid id,null::uuid agenzia_id,null::text documento,null::text stato where false$v$;
  end if;
end $$;
revoke all on gestiquot.ec_fatture from public,anon;
grant select on gestiquot.ec_fatture to authenticated;

-- Un evento per movimento. La data di maturazione è l'incasso della rata,
-- con decorrenza di rata come ripiego esplicito quando non è disponibile.
create function gestiquot.estratto_conto(
 p_tipo text,p_soggetto uuid default null,p_dal date default null,p_al date default null,
 p_sezione text default 'provvigioni',p_filtro text default '',p_pagina integer default 0,
 p_ricerca text default ''
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  prod boolean:=p_tipo='produttori';
  risultato jsonb;
begin
  if not gestiquot.is_staff() or gestiquot.mia_agenzia() is null then
    raise exception 'Operazione riservata all’ufficio' using errcode='42501';
  end if;
  if p_tipo is null or p_tipo not in ('compagnie','produttori') or p_al<p_dal
     or p_sezione not in ('premi','riversamenti','provvigioni','pagamenti','esporta') or p_pagina<0 then
    raise exception 'Parametri non validi'; end if;
  with soggetti as (
    select id,ragione_sociale nome,codice from gestiquot.compagnie
      where not prod and (p_soggetto is null or id=p_soggetto)
    union all
    select id,nome,codice from gestiquot.produttori
      where prod and (p_soggetto is null or id=p_soggetto)
  ), base as materialized (
    select q.id,q.numero_rata,q.dal,q.data_incasso,q.premio_lordo,q.stato,q.acconto,
      p.id polizza_id,p.numero,c.denominazione cliente,ra.nome ramo,
      case when prod then (case when v.id is null then p.produttore_id else v.produttore_id end) else p.compagnia_id end soggetto,
      case when prod then co.ragione_sociale else pr.nome end controparte,
      v.id provv,case when prod then v.importo_produttore else v.importo_compagnia end importo,
      case when prod then v.stato_produttore='pagata' else v.incassata_da_compagnia end saldata,
      case when prod then v.percentuale_produttore end percentuale,
      case when prod then v.data_pagamento end pagamento,
      f.documento, f.stato fattura
    from gestiquot.quietanze q
    join gestiquot.polizze p on p.id=q.polizza_id
    join gestiquot.clienti c on c.id=p.cliente_id
    join gestiquot.rami ra on ra.id=p.ramo_id
    join gestiquot.compagnie co on co.id=p.compagnia_id
    left join gestiquot.provvigioni v on v.quietanza_id=q.id
    left join gestiquot.produttori pr on pr.id=(case when v.id is null then p.produttore_id else v.produttore_id end)
    left join gestiquot.ec_fatture f on not prod and f.agenzia_id=v.agenzia_id and f.id=(to_jsonb(v)->>'fattura_id')::uuid
    where (p_soggetto is null or p_soggetto=case when prod then (case when v.id is null then p.produttore_id else v.produttore_id end) else p.compagnia_id end)
  ), cassa as materialized (
    select n.id,n.giorno,n.progressivo,n.tipo,n.metodo,(x->>'id')::uuid qid,
       (x->>'quota')::numeric*(case when n.tipo='Storno' then -1 else 1 end) quota
    from gestiquot.prima_nota n cross join lateral jsonb_array_elements(n.dettagli) x
    where not prod and n.tipo in ('Incasso','Storno')
  ), eventi as (
    select b.soggetto,'provvigioni' sezione,b.id::text chiave,coalesce(b.data_incasso,b.dal) giorno,
      b.polizza_id,b.numero,b.numero_rata,b.cliente,b.ramo,b.controparte,b.importo,
      b.saldata,b.pagamento,b.percentuale,b.premio_lordo premio,
      case when b.provv is null then 'Assente'
           when prod then case when b.saldata then 'Pagata' else 'Da pagare' end
           else case when b.saldata then 'Ricevuta' else 'Da ricevere' end end stato,
      concat_ws(' · ',case when b.documento is not null then 'Fattura '||b.documento||' '||b.fattura end,
        case when b.data_incasso is null then 'Data di rata' end) riferimento,
      nullif(concat_ws(' · ',
        case when b.provv is null then 'Provvigione mancante' end,
        case when b.fattura='emessa' and b.saldata or b.fattura='incassata' and not b.saldata then 'Verificare fattura' end,
        case when b.provv is not null and b.stato<>'incassata' then 'Rata non saldata' end,
        case when b.data_incasso is null then 'Data incasso assente' end,
        case when prod and b.saldata and b.pagamento is null then 'Data pagamento assente' end),'') avviso,
      null::uuid movimento,false stornabile
    from base b where (b.provv is not null or b.stato='incassata')
    union all
    select b.soggetto,'pagamenti',b.id::text,b.pagamento,b.polizza_id,b.numero,b.numero_rata,b.cliente,b.ramo,b.controparte,
      b.importo,true,b.pagamento,b.percentuale,b.premio_lordo,'Pagata',null,null,null,false
    from base b where prod and b.saldata and b.pagamento is not null
    union all
    select b.soggetto,'premi',n.id::text||b.id::text,n.giorno,b.polizza_id,b.numero,b.numero_rata,b.cliente,b.ramo,b.controparte,
      n.quota,null,null,null,b.premio_lordo,n.tipo,'Prima nota n. '||n.progressivo||' · '||n.metodo,null,null,false
    from cassa n join base b on b.id=n.qid
    union all
    select b.soggetto,'premi',b.id::text,coalesce(b.data_incasso,b.dal),b.polizza_id,b.numero,b.numero_rata,b.cliente,b.ramo,b.controparte,
      b.premio_lordo,null,null,null,b.premio_lordo,'Incasso','Storico precedente alla cassa',
      case when b.data_incasso is null then 'Data incasso assente' end,null,false
    from base b where not prod and b.stato='incassata' and not exists(select from cassa n where n.qid=b.id)
    union all
    select r.compagnia_id,'riversamenti',r.id::text,r.giorno,null,null,null,null,null,null,r.importo,null,null,null,null,
      case when r.storno_di is not null then 'Storno' when s.id is not null then 'Stornato' else 'Registrato' end,
      r.riferimento,null,r.id,(s.id is null and r.storno_di is null)
    from gestiquot.riversamenti r left join gestiquot.riversamenti s on s.storno_di=r.id
    where not prod and (p_soggetto is null or r.compagnia_id=p_soggetto)
  ), periodo as materialized (
    select e.*,s.nome, (p_dal is null or e.giorno>=p_dal) corrente
    from eventi e join soggetti s on s.id=e.soggetto where p_al is null or giorno<=p_al
  ), per_soggetto as (
    select s.id,s.nome,s.codice,
      coalesce(sum(e.importo) filter(where e.corrente and e.sezione='premi'),0) premi,
      coalesce(sum(e.importo) filter(where e.corrente and e.sezione='riversamenti'),0) riversato,
      coalesce(sum(e.importo) filter(where e.corrente and e.sezione='provvigioni'),0) maturato,
      coalesce(sum(e.importo) filter(where e.corrente and e.sezione='provvigioni' and e.saldata),0) saldato,
      coalesce(sum(e.importo) filter(where e.corrente and e.sezione='pagamenti'),0) pagamenti,
      coalesce(sum(case when e.sezione='pagamenti' then -e.importo else e.importo end)
        filter(where prod and not e.corrente and e.sezione in ('provvigioni','pagamenti')),0) iniziale,
      count(*) filter(where e.corrente and e.avviso is not null) anomalie,
      count(*) filter(where e.corrente and e.sezione='provvigioni' and e.importo is not null and not e.saldata) aperte,
      count(*) filter(where e.corrente and e.sezione='provvigioni' and e.importo is null) mancanti,
      count(*) filter(where prod and e.sezione='provvigioni' and e.saldata and e.pagamento is null) senza_data
    from soggetti s left join periodo e on e.soggetto=s.id
    group by s.id,s.nome,s.codice
  ), filtrate as (
    select e.*,r.nota,coalesce(u.nome,case when e.movimento is not null then 'Ufficio' end) operatore
    from periodo e left join gestiquot.riversamenti r on r.id=e.movimento
    left join gestiquot.utenti u on u.id=r.autore
    where e.corrente and (p_sezione='esporta' or (
      (case when p_filtro='anomalie' then e.avviso is not null else e.sezione=p_sezione end)
      and (p_filtro<>'aperte' or not e.saldata)
      and (p_ricerca='' or strpos(lower(concat_ws(' ',e.nome,e.cliente,e.numero,e.riferimento,e.ramo,e.controparte)),lower(p_ricerca))>0)
    ))
  ), pagina as (
    select * from filtrate order by giorno desc,chiave,sezione
    limit case when p_sezione='esporta' then null else 40 end
    offset case when p_sezione='esporta' then 0 else least(p_pagina,1000000)*40 end
  )
  select jsonb_build_object(
    'soggetti',coalesce((select jsonb_agg(s order by s.nome,s.id) from per_soggetto s),'[]'::jsonb),
    'righe',coalesce((select jsonb_agg(p order by giorno desc,chiave,sezione) from pagina p),'[]'::jsonb),
    'totale',(select count(*) from filtrate)
  ) into risultato;
  return risultato;
end $$;
revoke all on function gestiquot.estratto_conto(text,uuid,date,date,text,text,integer,text) from public,anon;
grant execute on function gestiquot.estratto_conto(text,uuid,date,date,text,text,integer,text) to authenticated;
