-- Diario interno per singola rata e sezione. Nessuna modifica alle scritture.
set local lock_timeout='3s';
create table gestiquot.verifiche_estratto (
  agenzia_id uuid not null default gestiquot.mia_agenzia(),
  tipo text not null check (tipo in ('compagnie','produttori')),
  soggetto uuid not null,
  sezione text not null check (sezione in ('provvigioni','premi')),
  quietanza_id uuid not null,
  revisione integer not null check (revisione>0),
  dati text not null,
  avviso text not null,
  esito text not null check (esito in ('In verifica','Verificata','Da verificare')),
  nota text not null check (nota ~ '[^[:space:]]' and length(nota)<=500),
  autore uuid not null default auth.uid(),
  operatore text not null,
  creato_il timestamptz not null default clock_timestamp(),
  primary key (agenzia_id,tipo,soggetto,sezione,quietanza_id,revisione)
);
alter table gestiquot.verifiche_estratto enable row level security;
revoke all on gestiquot.verifiche_estratto from public,anon,authenticated;
grant select,insert(tipo,soggetto,sezione,quietanza_id,revisione,dati,esito,nota)
 on gestiquot.verifiche_estratto to authenticated;
create policy verifiche_lettura on gestiquot.verifiche_estratto for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy verifiche_scrittura on gestiquot.verifiche_estratto for insert to authenticated
 with check (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()) and autore=(select auth.uid()));

-- Un evento per movimento. La data di maturazione è l'incasso della rata,
-- con decorrenza di rata come ripiego esplicito quando non è disponibile.
create or replace function gestiquot.estratto_conto(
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
     or p_sezione not in ('premi','riversamenti','provvigioni','pagamenti','esporta','verifica') or p_pagina<0 then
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
      f.documento, f.stato fattura, f.id fattura_id
    from gestiquot.quietanze q
    join gestiquot.polizze p on p.id=q.polizza_id
    join gestiquot.clienti c on c.id=p.cliente_id
    join gestiquot.rami ra on ra.id=p.ramo_id
    join gestiquot.compagnie co on co.id=p.compagnia_id
    left join gestiquot.provvigioni v on v.quietanza_id=q.id
    left join gestiquot.produttori pr on pr.id=(case when v.id is null then p.produttore_id else v.produttore_id end)
    left join gestiquot.ec_fatture f on not prod and f.agenzia_id=v.agenzia_id and f.id=(to_jsonb(v)->>'fattura_id')::uuid
    where (p_sezione<>'verifica' or q.id::text=p_ricerca)
      and (p_soggetto is null or p_soggetto=case when prod then (case when v.id is null then p.produttore_id else v.produttore_id end) else p.compagnia_id end)
  ), cassa as materialized (
    select n.id,n.giorno,n.progressivo,n.tipo,n.metodo,(x->>'id')::uuid qid,
       (x->>'quota')::numeric*(case when n.tipo='Storno' then -1 else 1 end) quota
    from gestiquot.prima_nota n cross join lateral jsonb_array_elements(n.dettagli) x
    where (p_sezione<>'verifica' or x->>'id'=p_ricerca) and not prod and n.tipo in ('Incasso','Storno')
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
    where p_sezione<>'verifica' and not prod and (p_soggetto is null or r.compagnia_id=p_soggetto)
  ), voci as (
    select e.*,s.nome, (p_dal is null or e.giorno>=p_dal) corrente,
      case when e.avviso is not null then
        jsonb_build_array(e.avviso,e.importo,e.stato,e.giorno,e.riferimento,e.premio,e.pagamento,e.percentuale,
          e.polizza_id,e.numero_rata,b.provv,b.fattura_id,b.stato,b.acconto)::text end dati
    from eventi e join soggetti s on s.id=e.soggetto
    left join base b on e.avviso is not null and b.id::text=e.chiave
    where p_al is null or e.giorno<=p_al
  ), periodo as materialized (
    select e.*,coalesce(v.revisione,0) revisione,
      case when e.avviso is null then null when v.dati=e.dati then v.esito else 'Da verificare' end verifica,
      coalesce(v.dati<>e.dati,false) cambiata
    from voci e left join lateral (
      select h.dati,h.revisione,h.esito from gestiquot.verifiche_estratto h
      where h.agenzia_id=(select gestiquot.mia_agenzia()) and h.tipo=p_tipo and h.soggetto=e.soggetto
        and h.sezione=e.sezione and h.quietanza_id=case when e.sezione in ('premi','provvigioni')
          and length(e.chiave)=36 then e.chiave::uuid end
      order by h.revisione desc limit 1
    ) v on true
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
      count(*) filter(where e.corrente and e.verifica='Verificata') verificate,
      count(*) filter(where e.corrente and e.verifica='In verifica') in_verifica,
      count(*) filter(where e.corrente and e.verifica<>'Verificata' and e.avviso like '%Verificare fattura%') fatture,
      count(*) filter(where e.corrente and e.verifica<>'Verificata' and e.sezione='provvigioni' and e.importo is null) assenti,
      count(*) filter(where e.corrente and e.sezione='provvigioni' and e.importo is not null and not e.saldata) aperte,
      count(*) filter(where e.corrente and e.sezione='provvigioni' and e.importo is null) mancanti,
      count(*) filter(where prod and e.sezione='provvigioni' and e.saldata and e.pagamento is null) senza_data
    from soggetti s left join periodo e on e.soggetto=s.id
    group by s.id,s.nome,s.codice
  ), filtrate as (
    select e.*,r.nota,coalesce(u.nome,case when e.movimento is not null then 'Ufficio' end) operatore
    from periodo e left join gestiquot.riversamenti r on r.id=e.movimento
    left join gestiquot.utenti u on u.id=r.autore
    where e.corrente and (p_sezione='esporta' or
      (p_sezione='verifica' and e.chiave=p_ricerca and e.avviso is not null) or (
      (case p_filtro
        when 'anomalie' then e.verifica<>'Verificata'
        when 'in_verifica' then e.verifica='In verifica'
        when 'verificate' then e.verifica='Verificata'
        when 'fatture' then e.verifica<>'Verificata' and e.avviso like '%Verificare fattura%'
        when 'assenti' then e.verifica<>'Verificata' and e.sezione='provvigioni' and e.importo is null
        else e.sezione=p_sezione end)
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


-- Il client deve confermare la stessa segnalazione e revisione che ha letto.
-- La chiave primaria impedisce due conferme simultanee della stessa revisione.
create function gestiquot.controlla_verifica_estratto() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare voce jsonb;
begin
  if gestiquot.is_staff() is not true or new.agenzia_id is distinct from gestiquot.mia_agenzia()
    then raise exception 'Operazione riservata all’ufficio' using errcode='42501'; end if;
  select r into voce from jsonb_array_elements(gestiquot.estratto_conto(
      new.tipo,new.soggetto,null,null,'verifica','',0,new.quietanza_id::text)->'righe') r
    where r->>'sezione'=new.sezione and r->>'chiave'=new.quietanza_id::text;
  if voce->>'avviso' is null or new.dati is distinct from voce->>'dati'
     or new.revisione is distinct from (voce->>'revisione')::int+1 then
    raise exception 'Segnalazione cambiata. Ricaricare.' using errcode='40001';
  end if;
  new.avviso:=voce->>'avviso';
  new.operatore:=coalesce((select nullif(btrim(nome),'') from gestiquot.utenti where id=auth.uid()),'Ufficio');
  new.nota:=btrim(new.nota);
  return new;
end $$;
revoke all on function gestiquot.controlla_verifica_estratto() from public,anon;
create trigger verifica_estratto before insert on gestiquot.verifiche_estratto
 for each row execute function gestiquot.controlla_verifica_estratto();
