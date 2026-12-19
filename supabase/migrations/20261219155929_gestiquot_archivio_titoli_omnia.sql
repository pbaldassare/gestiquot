-- Le righe di origine rimangono distinguibili anche senza un protocollo Omnia.
-- Solo gli utenti di ufficio possono consultare l'archivio della propria agenzia.
set local lock_timeout='4s';
create table gestiquot.omnia_titoli (
 id uuid primary key default gen_random_uuid(),
 agenzia_id uuid not null references gestiquot.agenzie(id) on delete cascade,
 periodo date not null check (extract(day from periodo)=1),
 fonte text not null check (fonte in ('incassati','insoluti')),
 riga integer not null check (riga>1),
 denominazione text not null, compagnia text not null, numero text not null,
 intermediario text, tipo text not null, stato_origine text,
 effetto date not null, premio numeric(14,2) not null, provvigione numeric(14,2) not null,
 polizza_id uuid, quietanza_id uuid,
 verifica text, creato_il timestamptz not null default now(),
 unique(agenzia_id,periodo,fonte,riga),
 foreign key(agenzia_id,polizza_id) references gestiquot.polizze(agenzia_id,id),
 foreign key(agenzia_id,quietanza_id) references gestiquot.quietanze(agenzia_id,id)
);
create index omnia_titoli_polizza on gestiquot.omnia_titoli(agenzia_id,polizza_id);
create index omnia_titoli_rata on gestiquot.omnia_titoli(agenzia_id,quietanza_id);
alter table gestiquot.omnia_titoli enable row level security;
create policy lettura_ufficio on gestiquot.omnia_titoli for select to authenticated
 using (agenzia_id=(select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));
create view gestiquot.elenco_omnia_titoli with (security_invoker=true) as
 select t.*, t.verifica is not null da_verificare,
 concat_ws(' ',t.denominazione,t.numero,t.compagnia,t.intermediario) ricerca
 from gestiquot.omnia_titoli t;
create view gestiquot.riepilogo_omnia_titoli with (security_invoker=true) as
 select agenzia_id,periodo,fonte,count(*) titoli,sum(premio) premi,sum(provvigione) provvigioni,
 count(polizza_id) collegati,count(quietanza_id) registrati,count(verifica) da_verificare
 from gestiquot.omnia_titoli group by agenzia_id,periodo,fonte;
revoke all on gestiquot.omnia_titoli,gestiquot.elenco_omnia_titoli,gestiquot.riepilogo_omnia_titoli from public,anon,authenticated;
grant select on gestiquot.omnia_titoli,gestiquot.elenco_omnia_titoli,gestiquot.riepilogo_omnia_titoli to authenticated;

-- Un valore non esposto dal report non equivale a zero, ad annuale o a nuova produzione.
insert into gestiquot.rami(id,codice,nome) values (-1,'ND','Ramo da verificare');
alter table gestiquot.clienti drop constraint clienti_tipo_check,
 add constraint clienti_tipo_check check (tipo in ('privato','azienda','ente') or
   (tipo='da_verificare' and coalesce(external_id,'') like 'OMNIA:%'));
alter table gestiquot.polizze alter column tipo drop not null, alter column frazionamento drop not null,
 alter column premio_netto drop not null,
 add column premio_imponibile_omnia numeric(14,2),
 add constraint polizze_dati_origine check (coalesce(external_id,'') like 'OMNIA:%' or
    (tipo is not null and frazionamento is not null and premio_netto is not null and ramo_id<>-1)),
 drop constraint polizze_stato_check,
 add constraint polizze_stato_check check (stato in ('attiva','sospesa','scaduta','annullata','sostituita')
   or (stato='da_verificare' and coalesce(external_id,'') like 'OMNIA:%'));
alter table gestiquot.quietanze alter column numero_rata drop not null, alter column al drop not null,
 add column mese_incasso_omnia date,
 add constraint quietanze_dati_origine check (coalesce(external_id,'') like 'OMNIA:%' or
   (numero_rata is not null and al is not null and mese_incasso_omnia is null));
