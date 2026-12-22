# Afwijkingen: toets van Wikiwijs Toetsen

## Van de regels van het kookboek

- **`max-associations="0"` in `qc-item-transform`** (`transform.js`): de matchvragen in het pakket hebben geen `max-associations`. In QTI is dat 1, dus een tweede paar is ongeldig, terwijl de vragen er drie of meer vragen. De grens gaat weg als het item laadt. Dit kan weg zodra Wikiwijs `max-associations` meegeeft in het pakket.
- **Laad ingevulde toets**: een hulpmiddel om te testen, geen onderdeel van Wikiwijs. De knop speelt een kopie van het pakket met één vraag extra (vraag 18, met modal feedback; `public/wikiwijs-modal`) in een toestand waarin elke vraag al is ingevuld (`state.json`, één keer gemaakt door de toets in deze pagina in te vullen). Daarna: lever de toets in. Wijkt af van de regel dat het pakket het origineel is en dat het gedrag uit het pakket komt: de pagina kiest zelf een ander pakket. Opnieuw gaat terug naar het origineel. Weg zodra dit voorbeeld geen testhulp meer nodig heeft; er hoort geen verzoek aan qti-components bij.

## Van Wikiwijs Toetsen

De test `e2e/wikiwijs.spec.ts` speelt dezelfde toets in deze pagina en in de echte speler en vergelijkt na elke stap de knoppen, de vragenlijst, de meldingen, de markeringen en het antwoordmodel. Alleen dit verschilt (de schermafbeeldingen komen uit die test, december 2026):

- **Geen kopie naast een goed antwoord**: Wikiwijs toont bij de match- en volgordevragen het juiste antwoord ook naast een goed antwoord. Dat komt door een fout in oudere versies van qti-components. Hier krijgt een goed antwoord bij geen enkele vraagsoort een kopie (Citolab/qti-components#599).
- **Een tabel krijgt een goed of fout per vakje**: Wikiwijs laat bij de tabelvraag niet zien welke vakjes goed zijn (qti-components 7). Zo zie je het: kies bij vraag 11 (`#/ITEM010`) Onjuist, Juist, Onjuist en lever de toets in. De afbeeldingen komen uit de oefentoets; na inleveren is het hier hetzelfde. Vergelijk met [Wikiwijs Toetsen](https://toetsen.wikiwijs.nl/player/4f19076e-9bb1-5886-b549-50e7da41163d/summative).

  | Wikiwijs Toetsen | Dit voorbeeld |
  | --- | --- |
  | ![Vraag 11 in Wikiwijs Toetsen: de gekozen vakjes zonder goed of fout](./verschillen/tabel-wikiwijs.webp) | ![Vraag 11 in dit voorbeeld: elk gekozen vakje groen of rood](./verschillen/tabel-hier.webp) |

- **Volgorde: de langste goede reeks**: bij de volgordevraag zijn de stappen goed die onderling in de juiste volgorde staan. Wikiwijs kijkt per stap of die precies op zijn plek staat. Zo zie je het: zet bij vraag 14 (`#/ITEM013`) de stappen in de volgorde Data verzamelen, Hypothese formuleren, Conclusies trekken en lever de toets in. De afbeeldingen komen uit de oefentoets; na inleveren is het hier hetzelfde. Vergelijk met [Wikiwijs Toetsen](https://toetsen.wikiwijs.nl/player/4f19076e-9bb1-5886-b549-50e7da41163d/summative).

  | Wikiwijs Toetsen | Dit voorbeeld |
  | --- | --- |
  | ![Vraag 14 in Wikiwijs Toetsen: alleen Conclusies trekken is goed](./verschillen/volgorde-wikiwijs.webp) | ![Vraag 14 in dit voorbeeld: Data verzamelen en Conclusies trekken zijn goed](./verschillen/volgorde-hier.webp) |

- **Invulzin: een ingevulde kopie**: naast een fout antwoord staat de hele zin nog eens, goed ingevuld. Wikiwijs zet het goede woord achter elk vak.
- **Opnieuw**: de knop op Resultaat wist de bewaarde toestand, zodat het voorbeeld opnieuw kan. Wikiwijs heeft die niet.
