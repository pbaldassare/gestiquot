-- Riferimento del conto bancario nel piano dei conti Omnia dell'agenzia.
set local lock_timeout = '4s';
alter table gestiquot.conti_correnti
  add column codice_omnia text
    check (codice_omnia = btrim(codice_omnia) and length(codice_omnia) between 1 and 60);
create unique index conti_correnti_codice_omnia
  on gestiquot.conti_correnti (agenzia_id, upper(codice_omnia))
  where codice_omnia is not null;
