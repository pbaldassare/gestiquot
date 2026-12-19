-- Un'unica lettura per pagina, conteggi per stato e premi sul totale filtrato.
-- Le policy dell'utente si applicano sia alla vista sia a polizze.
set local lock_timeout='3s';
create function gestiquot.cerca_polizze(
  filtri jsonb, scheda text default '', cerca text default '', pagina integer default 1,
  ordine text default 'scadenza', crescente boolean default true
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  campo text := coalesce(filtri->>'data','inserimento');
  dal date := (filtri->>'dal')::date;
  al date := (filtri->>'al')::date;
  oggi date := (now() at time zone 'Europe/Rome')::date;
  risultato jsonb;
begin
  if campo not in ('inserimento','decorrenza','scadenza') or dal>al or pagina is null or pagina not between 1 and 1000000
    or ordine is null or ordine not in ('scadenza','numero','cliente_nome','ramo_nome','premio_lordo','inserimento','decorrenza')
    then raise exception 'Parametri di ricerca non validi'; end if;
  -- Solo il nome della colonna già validato e la direzione sono variabili nella sintassi SQL.
  execute format($query$
    with base as materialized (
      select e.id,e.numero,e.targa,e.decorrenza,e.scadenza,e.premio_lordo,e.stato,e.tipo,
        e.cliente_nome,e.ramo_nome,jsonb_build_object('id',p.cliente_id,'denominazione',e.cliente_nome) cliente,
        e.ramo,e.produttore,e.compagnia,(p.creata_il at time zone 'Europe/Rome')::date inserimento,
        e.stato='attiva' and e.scadenza between $7 and $7+60 imminente
      from gestiquot.elenco_polizze e join gestiquot.polizze p on p.id=e.id
      where (not ($1 ? 'compagnia') or e.compagnia_id=($1->>'compagnia')::uuid)
        and (not ($1 ? 'ramo') or e.ramo_id=($1->>'ramo')::int)
        and (not ($1 ? 'produttore') or case when $1->>'produttore'='diretto' then e.produttore_id is null
          else e.produttore_id=nullif($1->>'produttore','diretto')::uuid end)
        and (not ($1 ? 'tipo') or e.tipo=$1->>'tipo')
        and (not ($1 ? 'min') or e.premio_lordo>=($1->>'min')::numeric)
        and (not ($1 ? 'max') or e.premio_lordo<=($1->>'max')::numeric)
        and ($2='' or strpos(lower(e.ricerca),lower($2))>0)
        and ($3 is null or case $5 when 'inserimento' then p.creata_il>=($3::timestamp at time zone 'Europe/Rome')
          when 'decorrenza' then e.decorrenza>=$3 else e.scadenza>=$3 end)
        and ($4 is null or case $5 when 'inserimento' then p.creata_il<(($4+1)::timestamp at time zone 'Europe/Rome')
          when 'decorrenza' then e.decorrenza<=$4 else e.scadenza<=$4 end)
    ), scelte as materialized (
      select * from base where $6='' or stato=$6 or ($6='imminente' and imminente)
    ), righe as (
      select * from scelte order by %1$I %2$s,id limit 40 offset ($8-1)*40
    )
    select jsonb_build_object(
      'righe',coalesce((select jsonb_agg(r order by %1$I %2$s,id) from righe r),'[]'::jsonb),
      'totale',count(*),'premi',coalesce(sum(premio_lordo),0),
      'conteggi',jsonb_build_object('',(select count(*) from base),'imminente',(select count(*) from base where imminente))
        || coalesce((select jsonb_object_agg(stato,n) from (select stato,count(*) n from base group by stato) c),'{}'::jsonb)
    ) from scelte
  $query$,ordine,case when crescente then 'asc' else 'desc' end)
  into risultato using filtri,cerca,dal,al,campo,scheda,oggi,pagina;
  return risultato;
end $$;
revoke all on function gestiquot.cerca_polizze(jsonb,text,text,integer,text,boolean) from public,anon;
grant execute on function gestiquot.cerca_polizze(jsonb,text,text,integer,text,boolean) to authenticated;
