-- Dati DIMOSTRATIVI per l'agenzia di Kato: tutto inventato (nomi, CF, P.IVA, targhe, compagnie, importi).
-- Email solo su domini riservati (.test / example.com). Gli utenti finti non hanno password: non possono accedere.
-- Per cancellare tutto: delete from gestiquot.agenzie where nome = 'Agenzia Kato';
--                      delete from auth.users where email like '%@demo.gestiquot.test';
do $$
declare
  ag  uuid := gen_random_uuid();
  oggi date := current_date;
  uff uuid := gen_random_uuid();
  pr  uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  pr_pct numeric[] := array[30, 25, 35];

  nomi_m  text[] := array['Marco','Luca','Andrea','Giuseppe','Francesco','Alessandro','Matteo','Lorenzo','Davide','Simone','Stefano','Roberto','Paolo','Antonio','Fabio','Nicola','Riccardo','Emanuele'];
  nomi_f  text[] := array['Giulia','Francesca','Chiara','Sara','Martina','Valentina','Elena','Alessia','Federica','Laura','Silvia','Anna','Paola','Elisa','Marta','Roberta','Ilaria','Serena'];
  cognomi text[] := array['Rossi','Bianchi','Romano','Colombo','Ricci','Marino','Greco','Bruno','Gallo','Conti','De Luca','Mancini','Costa','Giordano','Rizzo','Lombardi','Moretti','Barbieri','Fontana','Santoro','Mariani','Rinaldi','Caruso','Ferrara','Galli','Martini','Leone','Longo','Gentile','Martinelli','Vitale','Serra','Coppola','De Santis','Marchetti','Parisi','Villa','Conte','Ferraro','Fabbri'];
  comuni  text[] := array['Roma|RM|00185','Milano|MI|20121','Napoli|NA|80133','Torino|TO|10121','Bologna|BO|40121','Firenze|FI|50123','Bari|BA|70121','Verona|VR|37121','Padova|PD|35121','Brescia|BS|25121','Modena|MO|41121','Parma|PR|43121','Latina|LT|04100','Frosinone|FR|03100','Viterbo|VT|01100','Pescara|PE|65121','Perugia|PG|06121','Ancona|AN|60121'];
  vie     text[] := array['Via Roma','Via Garibaldi','Corso Italia','Via Mazzini','Viale della Repubblica','Via Verdi','Piazza Cavour','Via Dante','Via Manzoni','Via XX Settembre','Via dei Mille','Viale Europa'];
  attivita text[] := array['Costruzioni','Trasporti','Impianti Elettrici','Servizi','Logistica','Alimentari','Immobiliare','Autofficina','Ristorazione','Arredamenti'];
  forme   text[] := array['Srl','Srl','Snc','Spa','Sas','Srls'];
  lettere text := 'ABCDEFGHJKLMNPRSTVWXYZ';

  comp_nomi text[] := array['Aurora Assicurazioni Spa','Tirrenia Mutua Assicuratrice','Assicurazioni del Lario Spa','Polaris Assicurazioni Spa','Meridiana Vita e Danni Spa','Faro Assicurazioni Spa'];
  comp uuid[] := '{}';
  classi uuid[];
  base numeric[] := array[550, 280, 320, 900, 1200, 1500, 400, 180, 2200, 380, 1800, 2600];  -- premio base per ramo (id 1..12)

  rami_privato int[] := array[1,1,1,1,2,2,3,4,10,10,8,11];
  rami_azienda int[] := array[1,1,2,5,6,6,7,9,12,5];
  rami_ente    int[] := array[6,6,5,8,9,3];

  i int; k int; n int; nrate int; mesi int;
  v_nome text; v_cognome text; rs text; com text[]; cli uuid; cli_tipo text; prod uuid;
  ramo int; comp_id uuid; dec date; sca date; lordo numeric; netto numeric; fraz text; pol uuid; pol_prec uuid;
  targa text; v_dal date; v_al date; st text; dinc date; v_q uuid; pct numeric; ppct numeric; imp numeric;
  sin uuid; sin_stato text; ris numeric; liq numeric; dacc date; dden date; tipi text[];
  r record; mov uuid; seq int := 0; nsin int := 0;
begin
  perform setseed(0.42);

  -- Agenzia (le classi Top / Standard / Da sviluppare le crea il trigger di dotazione)
  insert into gestiquot.agenzie (id, nome, partita_iva, email) values (ag, 'Agenzia Kato', '09876543210', 'info@agenzia-kato.example.com');
  select array_agg(id order by ordine) into classi from gestiquot.classi_clienti where agenzia_id = ag;

  -- Utenti finti: account senza password (non possono accedere), servono come ufficio e produttori.
  insert into auth.users (id, email, aud, role, raw_app_meta_data, created_at, updated_at) values
    (uff,   'ufficio@demo.gestiquot.test',     'authenticated', 'authenticated', '{"provider":"email","providers":["email"]}', now(), now()),
    (pr[1], 'produttore1@demo.gestiquot.test', 'authenticated', 'authenticated', '{"provider":"email","providers":["email"]}', now(), now()),
    (pr[2], 'produttore2@demo.gestiquot.test', 'authenticated', 'authenticated', '{"provider":"email","providers":["email"]}', now(), now()),
    (pr[3], 'produttore3@demo.gestiquot.test', 'authenticated', 'authenticated', '{"provider":"email","providers":["email"]}', now(), now());
  insert into gestiquot.utenti (id, agenzia_id, nome, email, ruolo) values
    (uff,   ag, 'Giulia Ferri',   'ufficio@demo.gestiquot.test',     'ufficio'),
    (pr[1], ag, 'Marco Lenzi',    'produttore1@demo.gestiquot.test', 'produttore'),
    (pr[2], ag, 'Sara Benedetti', 'produttore2@demo.gestiquot.test', 'produttore'),
    (pr[3], ag, 'Davide Orsini',  'produttore3@demo.gestiquot.test', 'produttore');
  -- l'anagrafica del produttore nasce dal trigger, con la stessa chiave dell'utente
  for i in 1..3 loop
    update gestiquot.produttori set provvigione_pct = pr_pct[i] where id = pr[i];
  end loop;

  -- Compagnie inventate, con provvigione per ramo
  for i in 1..array_length(comp_nomi, 1) loop
    insert into gestiquot.compagnie (agenzia_id, ragione_sociale, codice, partita_iva, email, telefono)
    values (ag, comp_nomi[i], 'C' || lpad(i::text, 3, '0'), lpad((10000000000 + floor(random()::numeric * 89999999999))::bigint::text, 11, '0'),
            'agenzie@' || lower(split_part(comp_nomi[i], ' ', 1)) || '.example.com', '06 ' || (4000000 + floor(random()::numeric * 5999999))::int)
    returning id into comp_id;
    comp := comp || comp_id;
    insert into gestiquot.compagnie_provvigioni (agenzia_id, compagnia_id, ramo_id, percentuale)
    select ag, comp_id, r_id, case when r_id = 11 then round((2 + random()::numeric * 3)::numeric, 2)
                                   when r_id = 1 then round((6 + random()::numeric * 4)::numeric, 2)
                                   else round((12 + random()::numeric * 10)::numeric, 2) end
    from generate_series(1, 12) r_id;
  end loop;

  -- Clienti: 62 privati, 14 aziende, 4 enti
  for i in 1..80 loop
    cli_tipo := case when i <= 62 then 'privato' when i <= 76 then 'azienda' else 'ente' end;
    com := string_to_array(comuni[1 + floor(random()::numeric * array_length(comuni, 1))::int], '|');
    prod := case when random()::numeric < 0.12 then null else pr[1 + floor(random()::numeric * 3)::int] end;
    v_cognome := cognomi[1 + floor(random()::numeric * array_length(cognomi, 1))::int];

    if cli_tipo = 'privato' then
      v_nome := case when random()::numeric < 0.5 then nomi_m[1 + floor(random()::numeric * array_length(nomi_m, 1))::int]
                   else nomi_f[1 + floor(random()::numeric * array_length(nomi_f, 1))::int] end;
      insert into gestiquot.clienti (agenzia_id, tipo, nome, cognome, codice_fiscale, email, telefono, indirizzo, cap, comune, provincia, produttore_id, classe_id, external_id)
      values (ag, 'privato', v_nome, v_cognome,
        -- CF di forma verosimile ma inventato
        upper(rpad(regexp_replace(v_cognome, '[AEIOU ]', '', 'gi'), 3, 'X')::varchar(3) || rpad(regexp_replace(v_nome, '[AEIOU]', '', 'gi'), 3, 'X')::varchar(3))
          || lpad((50 + floor(random()::numeric * 50))::int::text, 2, '0') || substr('ABCDEHLMPRST', 1 + floor(random()::numeric * 12)::int, 1)
          || lpad((1 + floor(random()::numeric * 28))::int::text, 2, '0') || substr(lettere, 1 + floor(random()::numeric * 22)::int, 1)
          || lpad(floor(random()::numeric * 999)::int::text, 3, '0') || substr(lettere, 1 + floor(random()::numeric * 22)::int, 1),
        lower(v_nome || '.' || replace(v_cognome, ' ', '')) || i || '@example.com',
        '3' || (20 + floor(random()::numeric * 79))::int || ' ' || (1000000 + floor(random()::numeric * 8999999))::int,
        vie[1 + floor(random()::numeric * array_length(vie, 1))::int] || ' ' || (1 + floor(random()::numeric * 180))::int, com[3], com[1], com[2],
        prod, classi[case when random()::numeric < 0.15 then 1 when random()::numeric < 0.75 then 2 else 3 end], 'DEMO-CLI-' || lpad(i::text, 4, '0'));
    elsif cli_tipo = 'azienda' then
      rs := v_cognome || ' ' || attivita[1 + floor(random()::numeric * array_length(attivita, 1))::int] || ' ' || forme[1 + floor(random()::numeric * array_length(forme, 1))::int];
      insert into gestiquot.clienti (agenzia_id, tipo, ragione_sociale, partita_iva, codice_fiscale, email, telefono, indirizzo, cap, comune, provincia, produttore_id, classe_id, external_id)
      values (ag, 'azienda', rs, lpad((10000000000 + floor(random()::numeric * 89999999999))::bigint::text, 11, '0'), null,
        'amministrazione@' || lower(regexp_replace(v_cognome, '\s', '', 'g')) || i || '.example.com',
        '0' || (2 + floor(random()::numeric * 9))::int || ' ' || (1000000 + floor(random()::numeric * 8999999))::int,
        vie[1 + floor(random()::numeric * array_length(vie, 1))::int] || ' ' || (1 + floor(random()::numeric * 180))::int, com[3], com[1], com[2],
        prod, classi[case when random()::numeric < 0.45 then 1 else 2 end], 'DEMO-CLI-' || lpad(i::text, 4, '0'));
    else
      rs := (array['Comune di ', 'Istituto Comprensivo ', 'Consorzio di Bonifica ', 'Casa di Riposo '])[i - 76] || com[1];
      insert into gestiquot.clienti (agenzia_id, tipo, ragione_sociale, partita_iva, codice_fiscale, email, telefono, indirizzo, cap, comune, provincia, produttore_id, classe_id, external_id)
      values (ag, 'ente', rs, lpad((10000000000 + floor(random()::numeric * 89999999999))::bigint::text, 11, '0'), lpad((80000000000 + floor(random()::numeric * 9999999999))::bigint::text, 11, '0'),
        'protocollo@ente' || i || '.example.com', '0' || (2 + floor(random()::numeric * 9))::int || ' ' || (1000000 + floor(random()::numeric * 8999999))::int,
        'Piazza del Municipio 1', com[3], com[1], com[2], null, classi[1], 'DEMO-CLI-' || lpad(i::text, 4, '0'));
    end if;
  end loop;

  -- Polizze: 1-4 per cliente; il 40% ha anche l'annualità precedente (scaduta) e la corrente è un rinnovo.
  for r in select id, tipo, produttore_id from gestiquot.clienti where agenzia_id = ag order by external_id loop
    for k in 1..(case r.tipo when 'privato' then 1 + floor(random()::numeric * 2)::int else 2 + floor(random()::numeric * 3)::int end) loop
      ramo := case r.tipo when 'privato' then rami_privato[1 + floor(random()::numeric * array_length(rami_privato, 1))::int]
                          when 'azienda' then rami_azienda[1 + floor(random()::numeric * array_length(rami_azienda, 1))::int]
                          else rami_ente[1 + floor(random()::numeric * array_length(rami_ente, 1))::int] end;
      comp_id := comp[1 + floor(random()::numeric * array_length(comp, 1))::int];
      if ramo = 11 then comp_id := comp[5]; end if;  -- il vita solo con la compagnia vita
      fraz := case when ramo in (9, 11) then 'unico'
                   when ramo = 4 and random()::numeric < 0.4 then 'mensile'
                   when random()::numeric < 0.58 then 'annuale' when random()::numeric < 0.8 then 'semestrale'
                   when random()::numeric < 0.5 then 'trimestrale' else 'quadrimestrale' end;
      lordo := round(base[ramo] * (0.6 + random()::numeric * 1.2) * case r.tipo when 'privato' then 1 else 2.5 end, 2);
      netto := round(lordo / 1.2225, 2);
      dec := oggi - (floor(random()::numeric * 380)::int - 25);   -- tra ~1 anno fa e 25 giorni avanti
      sca := case when ramo = 11 then dec + interval '10 years' else dec + interval '1 year' end;
      targa := case when ramo in (1, 2) then
                 substr(lettere, 1 + floor(random()::numeric * 22)::int, 1) || substr(lettere, 1 + floor(random()::numeric * 22)::int, 1)
                 || lpad(floor(random()::numeric * 999)::int::text, 3, '0')
                 || substr(lettere, 1 + floor(random()::numeric * 22)::int, 1) || substr(lettere, 1 + floor(random()::numeric * 22)::int, 1) end;
      pol_prec := null;

      if ramo <> 11 and random()::numeric < 0.4 then
        seq := seq + 1;
        insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza,
          premio_lordo, premio_netto, frazionamento, stato, tipo, targa, external_id)
        values (ag, (100000000 + floor(random()::numeric * 899999999))::bigint::text, r.id, comp_id, ramo, r.produttore_id,
          (dec - interval '1 year')::date, dec, round(lordo * 0.95, 2), round(netto * 0.95, 2), fraz, 'scaduta', 'nuova', targa,
          'DEMO-POL-' || lpad(seq::text, 5, '0'))
        returning id into pol_prec;
      end if;

      seq := seq + 1;
      insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza,
        premio_lordo, premio_netto, frazionamento, stato, tipo, targa, note, external_id)
      values (ag, (100000000 + floor(random()::numeric * 899999999))::bigint::text, r.id, comp_id, ramo, r.produttore_id, dec, sca,
        lordo, netto, fraz, 'attiva', case when pol_prec is null then 'nuova' else 'rinnovo' end, targa,
        case when random()::numeric < 0.12 then (array['Cliente preferisce contatto via email.','Chiedere attestato di rischio aggiornato.','Valutare estensione garanzie al rinnovo.','Pagamento con bonifico ricorrente.'])[1 + floor(random()::numeric * 4)::int] end,
        'DEMO-POL-' || lpad(seq::text, 5, '0'));
    end loop;
  end loop;

  -- Quietanze dal frazionamento; incassate se già iniziate (92%), con provvigione.
  for r in select p.* from gestiquot.polizze p where p.agenzia_id = ag loop
    nrate := case r.frazionamento when 'semestrale' then 2 when 'quadrimestrale' then 3 when 'trimestrale' then 4 when 'mensile' then 12 else 1 end;
    mesi := case when r.frazionamento = 'unico' then null else 12 / nrate end;
    select percentuale into pct from gestiquot.compagnie_provvigioni where compagnia_id = r.compagnia_id and ramo_id = r.ramo_id;
    select provvigione_pct into ppct from gestiquot.produttori where id = r.produttore_id;
    for k in 1..nrate loop
      v_dal := case when mesi is null then r.decorrenza else (r.decorrenza + make_interval(months => (k - 1) * mesi))::date end;
      v_al  := case when mesi is null then r.scadenza else (r.decorrenza + make_interval(months => k * mesi))::date end;
      if v_dal <= oggi and random()::numeric < 0.92 then
        st := 'incassata';
        dinc := least(oggi, v_dal + floor(random()::numeric * 15)::int);
      else
        st := 'da_incassare';
        dinc := null;
      end if;
      insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo, stato, data_incasso, external_id)
      values (ag, r.id, k, v_dal, v_al, round(r.premio_lordo / nrate, 2), st, dinc, r.external_id || '-Q' || k)
      returning id into v_q;
      if st = 'incassata' then
        imp := round(r.premio_netto / nrate * pct / 100, 2);
        insert into gestiquot.provvigioni (agenzia_id, quietanza_id, produttore_id, importo_compagnia, incassata_da_compagnia,
          percentuale_produttore, importo_produttore, stato_produttore, data_pagamento)
        values (ag, v_q, r.produttore_id, imp, dinc < oggi - 30, ppct, coalesce(round(imp * ppct / 100, 2), 0),
          case when r.produttore_id is not null and dinc < oggi - 45 then 'pagata' else 'da_pagare' end,
          case when r.produttore_id is not null and dinc < oggi - 45 then (date_trunc('month', dinc) + interval '1 month' + interval '9 days')::date end);
      end if;
    end loop;
  end loop;

  -- Sostituzioni: 2 polizze RC Auto sostituite per cambio veicolo.
  for r in select * from gestiquot.polizze where agenzia_id = ag and ramo_id = 1 and stato = 'attiva' and decorrenza < oggi - 60 order by external_id limit 2 loop
    update gestiquot.polizze set stato = 'sostituita' where id = r.id;
    update gestiquot.quietanze set stato = 'annullata' where polizza_id = r.id and stato = 'da_incassare';
    seq := seq + 1;
    insert into gestiquot.polizze (agenzia_id, numero, cliente_id, compagnia_id, ramo_id, produttore_id, decorrenza, scadenza,
      premio_lordo, premio_netto, frazionamento, stato, tipo, targa, note, sostituisce_id, external_id)
    values (ag, (100000000 + floor(random()::numeric * 899999999))::bigint::text, r.cliente_id, r.compagnia_id, 1, r.produttore_id,
      oggi - 20, (oggi - 20 + interval '1 year')::date, round(r.premio_lordo * 1.1, 2), round(r.premio_netto * 1.1, 2), 'annuale', 'attiva', 'nuova',
      'GK' || lpad(floor(random()::numeric * 999)::int::text, 3, '0') || 'TR', 'Sostituisce la polizza ' || r.numero || ' per cambio veicolo.', r.id,
      'DEMO-POL-' || lpad(seq::text, 5, '0'))
    returning id into pol;
    insert into gestiquot.quietanze (agenzia_id, polizza_id, numero_rata, dal, al, premio_lordo, stato, data_incasso, external_id)
    values (ag, pol, 1, oggi - 20, (oggi - 20 + interval '1 year')::date, round(r.premio_lordo * 1.1, 2), 'incassata', oggi - 18, 'DEMO-POL-' || lpad(seq::text, 5, '0') || '-Q1');
  end loop;

  -- Annullamenti con storno: 3 polizze.
  for r in select * from gestiquot.polizze where agenzia_id = ag and stato = 'attiva' and frazionamento = 'annuale' and decorrenza < oggi - 90 and ramo_id in (1, 6, 10)
           order by external_id offset 5 limit 3 loop
    update gestiquot.polizze set stato = 'annullata' where id = r.id;
    select id into v_q from gestiquot.quietanze where polizza_id = r.id and numero_rata = 1;
    insert into gestiquot.storni (agenzia_id, polizza_id, quietanza_id, data, causale, motivo, importo_rimborsato, gia_incassata)
    values (ag, r.id, v_q, oggi - 15 - floor(random()::numeric * 30)::int,
      (array['Vendita del veicolo', 'Disdetta del contraente', 'Cessazione attività'])[1 + floor(random()::numeric * 3)::int],
      'Rimborso del rateo di premio non goduto.', round(r.premio_lordo * (r.scadenza - oggi) / 365.0 * 0.85, 2), true);
  end loop;

  -- Sospensioni: 2 polizze RC Auto, quietanze future congelate.
  for r in select * from gestiquot.polizze where agenzia_id = ag and stato = 'attiva' and ramo_id = 1 and frazionamento <> 'annuale' and decorrenza < oggi - 30
           order by external_id limit 2 loop
    insert into gestiquot.sospensioni (agenzia_id, polizza_id, data_sospensione, motivo, quietanze_congelate)
    select ag, r.id, oggi - 10, 'Veicolo fermo per riparazione',
           coalesce(jsonb_agg(jsonb_build_object('numero_rata', numero_rata, 'dal', dal, 'al', al, 'premio_lordo', premio_lordo, 'stato', stato) order by numero_rata), '[]')
    from gestiquot.quietanze where polizza_id = r.id and dal > oggi - 10;
    update gestiquot.quietanze set stato = 'sospesa' where polizza_id = r.id and dal > oggi - 10 and stato = 'da_incassare';
    update gestiquot.polizze set stato = 'sospesa' where id = r.id;
  end loop;

  -- Sinistri con cronologia.
  for r in select p.* from gestiquot.polizze p where p.agenzia_id = ag and p.ramo_id in (1, 2, 3, 5, 6, 10) and p.decorrenza < oggi - 20
           order by md5(p.id::text) limit 22 loop
    nsin := nsin + 1;
    tipi := case r.ramo_id when 1 then array['Tamponamento', 'Urto in parcheggio', 'Collisione in incrocio']
                           when 2 then array['Furto totale', 'Atti vandalici', 'Grandine']
                           when 3 then array['Frattura', 'Distorsione']
                           when 5 then array['Incendio magazzino', 'Danni da acqua']
                           when 6 then array['Danni a terzi', 'Lesioni a un cliente']
                           else array['Danni da acqua', 'Furto in abitazione', 'Fenomeno elettrico'] end;
    dacc := r.decorrenza + floor(random()::numeric * greatest(1, least(r.scadenza, oggi - 5) - r.decorrenza))::int;
    dden := least(oggi, dacc + 1 + floor(random()::numeric * 9)::int);
    sin_stato := (array['aperto', 'in_istruttoria', 'in_istruttoria', 'liquidato', 'liquidato', 'respinto', 'chiuso_senza_seguito'])[1 + floor(random()::numeric * 7)::int];
    if oggi - dden < 20 then sin_stato := 'aperto'; end if;
    ris := round((500 + random()::numeric * 14500)::numeric, -1);
    liq := case when sin_stato = 'liquidato' then round(ris * (0.7 + random()::numeric * 0.3), 2) else 0 end;
    insert into gestiquot.sinistri (agenzia_id, numero, polizza_id, data_accadimento, data_denuncia, tipo, stato, riserva, liquidato, descrizione)
    values (ag, 'SIN-' || extract(year from dden) || '-' || lpad(nsin::text, 4, '0'), r.id, dacc, dden,
      tipi[1 + floor(random()::numeric * array_length(tipi, 1))::int], sin_stato,
      case when sin_stato in ('liquidato', 'respinto', 'chiuso_senza_seguito') then 0 else ris end, liq,
      'Descrizione dimostrativa del sinistro: dinamica e danni come da denuncia del cliente.')
    returning id into sin;
    insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (ag, sin, dden, 'Denuncia ricevuta dal cliente');
    insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (ag, sin, least(oggi, dden + 2), 'Sinistro aperto presso la compagnia');
    if sin_stato <> 'aperto' then
      insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (ag, sin, least(oggi, dden + 10), 'Incaricato il perito');
    end if;
    if sin_stato = 'liquidato' then
      insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (ag, sin, least(oggi, dden + 40), 'Liquidazione disposta: ' || liq || ' €');
    elsif sin_stato = 'respinto' then
      insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (ag, sin, least(oggi, dden + 30), 'Respinto: garanzia non operante');
    elsif sin_stato = 'chiuso_senza_seguito' then
      insert into gestiquot.sinistri_eventi (agenzia_id, sinistro_id, data, descrizione) values (ag, sin, least(oggi, dden + 25), 'Chiuso senza seguito su richiesta del cliente');
    end if;
  end loop;

  -- Movimenti bancari dagli incassi degli ultimi 120 giorni, in stati diversi.
  for r in select q.id as qid, q.premio_lordo, q.data_incasso, p.numero, c.id as cid, c.denominazione
           from gestiquot.quietanze q join gestiquot.polizze p on p.id = q.polizza_id join gestiquot.clienti c on c.id = p.cliente_id
           where q.agenzia_id = ag and q.stato = 'incassata' and q.data_incasso > oggi - 120
           order by md5(q.id::text) limit 45 loop
    insert into gestiquot.movimenti_bancari (agenzia_id, data_operazione, data_valuta, importo, ordinante, causale, stato, cliente_id, external_id)
    values (ag, r.data_incasso, r.data_incasso + 1, r.premio_lordo, upper(r.denominazione),
      'BONIFICO SEPA - PAGAMENTO POLIZZA ' || r.numero || ' CRO ' || lpad(floor(random()::numeric * 99999999999)::bigint::text, 11, '0'),
      case when r.data_incasso < oggi - 60 then 'contabilizzato' when r.data_incasso < oggi - 25 then 'ricongiunto' else 'abbinato' end,
      r.cid, 'DEMO-MOV-' || r.qid)
    returning id into mov;
    if r.data_incasso < oggi - 25 then
      insert into gestiquot.movimenti_quietanze (agenzia_id, movimento_id, quietanza_id, importo) values (ag, mov, r.qid, r.premio_lordo);
    end if;
  end loop;

  -- Movimenti ancora da abbinare (ordinanti scritti male o generici).
  for i in 1..10 loop
    insert into gestiquot.movimenti_bancari (agenzia_id, data_operazione, data_valuta, importo, ordinante, causale, stato, external_id)
    values (ag, oggi - floor(random()::numeric * 20)::int, oggi - floor(random()::numeric * 20)::int + 1, round((90 + random()::numeric * 1400)::numeric, 2),
      upper((array['Rossi M.', 'Bianchi Gius.', 'DITTA COLOMBO', 'Greco e figli', 'Conti A.', 'Marino Srl', 'Sig.ra De Luca', 'Ricci Paola', 'Gallo Trasp.', 'Fontana'])[i]),
      (array['BONIFICO SEPA - SALDO POLIZZA', 'BONIFICO ISTANTANEO - RATA ASSICURAZIONE', 'GIROCONTO - PREMIO', 'BONIFICO SEPA - RINNOVO AUTO'])[1 + floor(random()::numeric * 4)::int]
        || ' TRN ' || lpad(floor(random()::numeric * 99999999999)::bigint::text, 11, '0'),
      'importato', 'DEMO-MOV-LIBERO-' || i);
  end loop;
end $$;

-- Conti correnti demo (IBAN inventati ma con cifra di controllo valida), movimenti sui conti, rinnovi collegati.
do $$
declare ag uuid; c1 uuid; c2 uuid; ib text; bban text; cc int;
begin
  select id into ag from gestiquot.agenzie where nome = 'Agenzia Kato';
  update gestiquot.agenzie set indirizzo = 'Via del Corso 120', cap = '00186', comune = 'Roma', provincia = 'RM', telefono = '06 5550123', pec = 'agenziakato@pec.example.com' where id = ag;

  foreach bban in array array['X9999903200000000123456', 'X9999805400000000098765'] loop
    for cc in 0..99 loop
      ib := 'IT' || lpad(cc::text, 2, '0') || bban;
      exit when gestiquot.iban_valido(ib);
    end loop;
    if c1 is null then
      insert into gestiquot.conti_correnti (agenzia_id, nome, banca, iban, intestatario, predefinito)
      values (ag, 'Conto premi', 'Banca Demo del Lazio', ib, 'Agenzia Kato', true) returning id into c1;
    else
      insert into gestiquot.conti_correnti (agenzia_id, nome, banca, iban, intestatario)
      values (ag, 'Conto separato provvigioni', 'Credito Demo Italiano', ib, 'Agenzia Kato') returning id into c2;
    end if;
  end loop;

  update gestiquot.movimenti_bancari set conto_id = case when abs(hashtext(id::text)) % 10 < 7 then c1 else c2 end where agenzia_id = ag;

  update gestiquot.polizze r set rinnova_id = p.id
  from gestiquot.polizze p
  where r.agenzia_id = ag and p.agenzia_id = ag and r.tipo = 'rinnovo' and p.stato = 'scaduta'
    and p.cliente_id = r.cliente_id and p.ramo_id = r.ramo_id and p.compagnia_id = r.compagnia_id and p.scadenza = r.decorrenza;
end $$;
