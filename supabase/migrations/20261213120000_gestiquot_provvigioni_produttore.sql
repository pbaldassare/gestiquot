-- Il produttore non deve leggere quanto la compagnia riconosce all'agenzia:
-- né le percentuali per ramo, né l'importo sulla singola provvigione.
-- La RLS filtra le righe, non le colonne: le tabelle tornano solo allo staff e il produttore legge una vista.

drop policy compagnie_provvigioni_select on gestiquot.compagnie_provvigioni;
create policy compagnie_provvigioni_select on gestiquot.compagnie_provvigioni for select to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));

drop policy provvigioni_select on gestiquot.provvigioni;
create policy provvigioni_select on gestiquot.provvigioni for select to authenticated
  using (agenzia_id = (select gestiquot.mia_agenzia()) and (select gestiquot.is_staff()));

-- Vista con i diritti del proprietario (salta la RLS): il filtro per agenzia e produttore sta qui dentro.
create view gestiquot.provvigioni_polizza as
  select q.polizza_id, v.quietanza_id, v.produttore_id, v.percentuale_produttore, v.importo_produttore, v.stato_produttore,
         case when (select gestiquot.is_staff()) then v.importo_compagnia end as importo_compagnia
  from gestiquot.provvigioni v
  join gestiquot.quietanze q on q.id = v.quietanza_id
  where v.agenzia_id = (select gestiquot.mia_agenzia())
    and ((select gestiquot.is_staff()) or v.produttore_id = (select auth.uid()));

-- I privilegi di default dello schema darebbero anche la scrittura: solo lettura.
revoke all on gestiquot.provvigioni_polizza from public, anon, authenticated;
grant select on gestiquot.provvigioni_polizza to authenticated;
