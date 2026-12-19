-- I riepiloghi per P.V. non sono pagamenti né condizioni per singola polizza.
set local lock_timeout='3s';
alter table gestiquot.produttori add column codice_pv_omnia text;
create unique index produttore_pv_omnia on gestiquot.produttori (agenzia_id,codice_pv_omnia)
  where codice_pv_omnia is not null;
create table gestiquot.omnia_rete (
  id uuid primary key default gen_random_uuid(),
  agenzia_id uuid not null references gestiquot.agenzie(id) on delete cascade,
  periodo date not null check (extract(day from periodo)=1),
  fonte text not null check (fonte in ('incassati','insoluti')),
  produttore_id uuid,
  punto_vendita text not null,
  premi numeric(14,2) not null,
  provvigioni numeric(14,2) not null,
  quota_pv numeric(14,2) not null,
  unique (agenzia_id,periodo,fonte,punto_vendita),
  foreign key (agenzia_id,produttore_id) references gestiquot.produttori(agenzia_id,id)
);
create index omnia_rete_produttore on gestiquot.omnia_rete(agenzia_id,produttore_id,periodo);
alter table gestiquot.omnia_rete enable row level security;
create policy lettura_ufficio on gestiquot.omnia_rete for select to authenticated
  using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create view gestiquot.elenco_omnia_rete with (security_invoker=true) as
 select r.*,p.nome,p.codice_pv_omnia codice,p.attivo,
   concat_ws(' ',p.nome,p.codice_pv_omnia,r.punto_vendita) ricerca
 from gestiquot.omnia_rete r left join gestiquot.produttori p
   on p.agenzia_id=r.agenzia_id and p.id=r.produttore_id;
create view gestiquot.riepilogo_omnia_rete with (security_invoker=true) as
 select agenzia_id,periodo,fonte,count(produttore_id) produttori,
   sum(premi) premi,sum(provvigioni) provvigioni,sum(quota_pv) quota_pv,
   coalesce(sum(premi) filter(where produttore_id is null),0) senza_pv
 from gestiquot.omnia_rete group by agenzia_id,periodo,fonte;
-- Il campo Intermediario del titolo ha significato distinto dal P.V. del contratto.
create view gestiquot.elenco_omnia_intermediari with (security_invoker=true) as
 select agenzia_id,periodo,intermediario as id,intermediario as nome,intermediario as ricerca,
   count(*) titoli,count(distinct polizza_id) polizze,count(*) filter(where polizza_id is null) senza_polizza,
   sum(premio) premi,sum(provvigione) provvigioni
 from gestiquot.omnia_titoli where intermediario is not null and intermediario<>'-'
 group by agenzia_id,periodo,intermediario;
revoke all on gestiquot.omnia_rete,gestiquot.elenco_omnia_rete,gestiquot.riepilogo_omnia_rete,
 gestiquot.elenco_omnia_intermediari from public,anon,authenticated;
grant select on gestiquot.omnia_rete,gestiquot.elenco_omnia_rete,gestiquot.riepilogo_omnia_rete,
 gestiquot.elenco_omnia_intermediari to authenticated;
