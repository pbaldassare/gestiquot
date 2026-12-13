-- Anagrafica produttori separata dagli utenti: un produttore può non avere un account.
-- Clienti, polizze e provvigioni puntano al produttore; l'utente collegato (se c'è) vede solo le sue righe.

create table gestiquot.produttori (
  id                    uuid primary key default gen_random_uuid(),
  agenzia_id            uuid not null default gestiquot.mia_agenzia() references gestiquot.agenzie (id) on delete cascade,
  utente_id             uuid unique,           -- account facoltativo
  nome                  text not null,
  codice                text,
  codice_fiscale        text,
  partita_iva           text,
  email                 text,
  telefono              text,
  indirizzo             text,
  cap                   text,
  comune                text,
  provincia             text,
  numero_rui            text,
  iban                  text,
  inizio_collaborazione date,
  provvigione_pct       numeric(5,2) check (provvigione_pct between 0 and 100),
  attivo                boolean not null default true,
  note                  text,
  creato_il             timestamptz not null default now(),
  unique (agenzia_id, id),
  foreign key (agenzia_id, utente_id) references gestiquot.utenti (agenzia_id, id) on delete set null (utente_id)
);
create index on gestiquot.produttori (agenzia_id);

-- I produttori di oggi sono utenti: stessa chiave, così le righe collegate non cambiano.
insert into gestiquot.produttori (id, agenzia_id, utente_id, nome, email, provvigione_pct, attivo)
select u.id, u.agenzia_id, u.id, coalesce(nullif(u.nome, ''), u.email), u.email, u.provvigione_pct, u.attivo
from gestiquot.utenti u
where u.agenzia_id is not null
  and (u.ruolo = 'produttore'
    or u.id in (select produttore_id from gestiquot.clienti union select produttore_id from gestiquot.polizze union select produttore_id from gestiquot.provvigioni));

alter table gestiquot.clienti drop constraint clienti_agenzia_id_produttore_id_fkey,
  add foreign key (agenzia_id, produttore_id) references gestiquot.produttori (agenzia_id, id);
alter table gestiquot.polizze drop constraint polizze_agenzia_id_produttore_id_fkey,
  add foreign key (agenzia_id, produttore_id) references gestiquot.produttori (agenzia_id, id);
alter table gestiquot.provvigioni drop constraint provvigioni_agenzia_id_produttore_id_fkey,
  add foreign key (agenzia_id, produttore_id) references gestiquot.produttori (agenzia_id, id);

-- La percentuale vive nell'anagrafica del produttore (copiata qui sopra).
alter table gestiquot.utenti drop column provvigione_pct;

-- Il produttore collegato a chi è connesso.
create function gestiquot.mio_produttore() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from gestiquot.produttori p where p.utente_id = (select auth.uid());
$$;
revoke execute on function gestiquot.mio_produttore() from public, anon;
grant execute on function gestiquot.mio_produttore() to authenticated;

alter table gestiquot.produttori enable row level security;
create policy produttori_select on gestiquot.produttori for select to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and ((select gestiquot.is_staff()) or utente_id = (select auth.uid())));
create policy produttori_insert on gestiquot.produttori for insert to authenticated
  with check (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy produttori_update on gestiquot.produttori for update to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()))
  with check (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create policy produttori_delete on gestiquot.produttori for delete to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));

drop policy clienti_select on gestiquot.clienti;
create policy clienti_select on gestiquot.clienti for select to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and ((select gestiquot.is_staff()) or produttore_id = (select gestiquot.mio_produttore())));
drop policy polizze_select on gestiquot.polizze;
create policy polizze_select on gestiquot.polizze for select to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and ((select gestiquot.is_staff()) or produttore_id = (select gestiquot.mio_produttore())));

create or replace view gestiquot.provvigioni_polizza as
  select q.polizza_id, v.quietanza_id, v.produttore_id, v.percentuale_produttore, v.importo_produttore, v.stato_produttore,
         case when (select gestiquot.is_staff()) then v.importo_compagnia end as importo_compagnia
  from gestiquot.provvigioni v
  join gestiquot.quietanze q on q.id = v.quietanza_id
  where v.agenzia_id = (select gestiquot.mia_agenzia())
    and ((select gestiquot.is_staff()) or v.produttore_id = (select gestiquot.mio_produttore()));

-- Un utente con ruolo produttore ha sempre la sua anagrafica: si aggancia a quella già inserita
-- con la stessa email (produttore registrato prima dell'invito), altrimenti ne nasce una nuova.
create function gestiquot.collega_produttore() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ruolo = 'produttore' and new.agenzia_id is not null
     and not exists (select 1 from gestiquot.produttori p where p.utente_id = new.id) then
    update gestiquot.produttori p set utente_id = new.id
    where p.id = (select p2.id from gestiquot.produttori p2
                  where p2.agenzia_id = new.agenzia_id and p2.utente_id is null and lower(p2.email) = lower(new.email)
                  order by p2.creato_il limit 1);
    if not found then
      insert into gestiquot.produttori (id, agenzia_id, utente_id, nome, email)
      values (new.id, new.agenzia_id, new.id, coalesce(nullif(new.nome, ''), new.email), new.email);
    end if;
  end if;
  return new;
end $$;
revoke execute on function gestiquot.collega_produttore() from public, anon, authenticated;
create trigger utenti_produttore after insert or update of ruolo on gestiquot.utenti
  for each row execute function gestiquot.collega_produttore();

-- Panoramica dell'agenzia. Gira con i diritti di chi chiama: il produttore ottiene i numeri delle sole sue righe.
create function gestiquot.panoramica() returns jsonb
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
    'rate_da_incassare', (select jsonb_build_object('n', count(*), 'importo', coalesce(sum(premio_lordo), 0)) from gestiquot.quietanze where stato = 'da_incassare'),
    'rate_in_ritardo', (select jsonb_build_object('n', count(*), 'importo', coalesce(sum(premio_lordo), 0)) from gestiquot.quietanze where stato = 'da_incassare' and dal < current_date),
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
revoke execute on function gestiquot.panoramica() from public, anon;
grant execute on function gestiquot.panoramica() to authenticated;

-- Statistiche di piattaforma: solo conteggi per agenzia, solo per il super-admin.
create function gestiquot.statistiche_piattaforma()
returns table (id uuid, nome text, attiva boolean, utenti bigint, clienti bigint, polizze_attive bigint, sinistri_aperti bigint, premi_in_vigore numeric, ultimo_accesso timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select gestiquot.vero_ruolo()) is distinct from 'super_admin' then
    raise exception 'Solo il super-admin' using errcode = '42501';
  end if;
  return query
    select a.id, a.nome, a.attiva,
      (select count(*) from gestiquot.utenti u where u.agenzia_id = a.id and u.attivo),
      (select count(*) from gestiquot.clienti c where c.agenzia_id = a.id),
      (select count(*) from gestiquot.polizze p where p.agenzia_id = a.id and p.stato = 'attiva'),
      (select count(*) from gestiquot.sinistri s where s.agenzia_id = a.id and s.stato in ('aperto', 'in_istruttoria')),
      (select coalesce(sum(p.premio_lordo), 0) from gestiquot.polizze p where p.agenzia_id = a.id and p.stato = 'attiva'),
      (select max(au.last_sign_in_at) from auth.users au join gestiquot.utenti u on u.id = au.id where u.agenzia_id = a.id)
    from gestiquot.agenzie a
    order by a.nome;
end $$;
revoke execute on function gestiquot.statistiche_piattaforma() from public, anon;
grant execute on function gestiquot.statistiche_piattaforma() to authenticated;
