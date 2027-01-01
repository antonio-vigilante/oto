# Oto

Oto è un modello Astro per pubblicare lezioni da proiettare in classe e da usare a casa per studiare. Le lezioni si scrivono anche dal telefono, dalla pagina `/admin/` del sito stesso.

Un progetto di Antonio Vigilante, realizzato con Claude.

## Per cominciare

Crea la tua copia del repository con **Use this template**. È un normale sito Astro: serve Node 22.12 o successivo.

| | |
|---|---|
| `npm install` | installa ciò che serve |
| `npm run dev` | mostra il sito mentre ci lavori |
| `npm run build` | costruisce il sito nella cartella `dist` |

## Scrivere dal telefono

Apri `/admin/`: la pagina spiega come creare un token limitato a quel solo repository. Si fa una volta per dispositivo; prima di allora l'editor resta chiuso, anche per chi visita il sito. Dal menu del browser puoi aggiungere la pagina alla schermata Home. Per trovare già scritto il nome del repository, mettilo in `repo`, dentro `contenuti/sito.json` (`utente/repository`).

Ciò che scrivi si salva da sé sul dispositivo. Con **Pubblica** la lezione, le sue immagini, i PDF e le eventuali novità della bibliografia vanno su GitHub insieme, in un solo commit; il sito si aggiorna quando viene ricostruito. Se la lezione è cambiata altrove nel frattempo, l'editor avvisa prima di sostituirla.

Se hai cambiato più lezioni, usa **Pubblica tutto** nell'elenco: fa un solo commit. Una bozza mai pubblicata viene salvata su GitHub senza ricostruire il sito.

Il token resta nel browser. Usa l'editor solo su dispositivi tuoi, non sul computer dell'aula. Se il repository è pubblico, chiunque può leggervi anche le bozze.

## Come è ordinato il sito

La home mostra le lezioni su cui si sta lavorando. Si scelgono con «Mostra nella home», quando si crea o si modifica una lezione, oppure tutte insieme nella scheda **Sito** dell'editor; l'elenco sta in `home`, dentro `contenuti/sito.json`. Se non ne è scelta nessuna, la home mostra l'elenco completo.

Il titolo del sito compare in grande nella home. In alto a sinistra, in ogni pagina, può esserci un nome diverso: si scrive in «Nome nell'intestazione», nella scheda **Sito**. Se manca, si legge il titolo.

Accanto al titolo la home può mostrare un'immagine, per esempio la tua foto o quella della scuola, e il nome della scuola con un collegamento al suo sito. Si aggiungono nella scheda **Sito**.

Il menu **Lezioni**, presente in ogni pagina, le raccoglie tutte per classe, disciplina e percorso. Classe e disciplina si indicano nel percorso: per stare insieme devono essere scritte esattamente allo stesso modo. Ogni percorso ha anche una pagina sua.

La pagina **Info** contiene le informazioni generali, la pagina **Risorse** i collegamenti ad altri siti. Si scrivono nella scheda **Sito** e stanno in `contenuti/sito.json`: `info` è un testo in Markdown, `risorse` un elenco di voci con `titolo`, `url` e `nota` (facoltativa).

Sul telefono il menu si apre con un solo tasto: prima le lezioni, poi la bibliografia e, in fondo, Risorse e Info.

## Dove stanno le cose

| | |
|---|---|
| `contenuti/lezioni/*.md` | una lezione per file |
| `contenuti/bibliografia.bib` | le opere, in BibTeX (va bene l'esportazione di Zotero) |
| `contenuti/sito.json` | titolo, nome nell'intestazione, docente, scuola, immagine, lezioni in home, percorsi, pagine Info e Risorse |
| `public/immagini/` | le immagini |
| `public/documenti/` | i PDF |

Intestazione di una lezione:

```yaml
---
titolo: Non si può non comunicare
percorso: comunicazione      # l'id di un percorso in sito.json
ordine: 1
data: 2027-01-11
sommario: Una o due frasi.
obiettivi:
  - Distinguere contenuto e relazione
approfondimenti:             # la sezione «Per approfondire», in fondo
  - opera: goffman1969       # una voce della bibliografia
    nota: Il primo capitolo.
  - titolo: Nome del sito
    url: https://esempio.it
bozza: true                  # non compare sul sito
---
```

In titolo, sommario e obiettivi valgono `**grassetto**`, `*corsivo*` e `==evidenziato==`. Se scrivi il file a mano, racchiudi fra virgolette un valore che comincia con `*`: `titolo: "*Apologia*, prima parte"`.

## Che cosa si può scrivere

Il testo è Markdown. Ogni titolo `##` apre una nuova schermata nella vista per la classe. `==parole==` le evidenzia, `[^1]` inserisce una nota.

**Fonti.** `[@dewey1971, p. 12]` diventa (Dewey 1971, p. 12); `@dewey1971 [p. 12]` diventa Dewey 1971, p. 12; `[-@dewey1971]` dà solo l'anno; più fonti si separano con `;`. In fondo alla lezione compaiono da sole le opere citate.

**Citazioni.** L'ultima riga, se comincia con un trattino lungo, è la firma:

```
> Il testo citato.
> — @dewey1971, p. 12
```

**Testi da leggere.** Un brano intero, con titolo, introduzione facoltativa e fonte. I paragrafi sono numerati, per ritrovarli in classe. Con `versi` al posto di `testo` si conservano gli a capo e si numera un verso ogni cinque. Le note scritte con `^[…]` o `[^1]` stanno subito sotto il brano:

```
::: testo L'oracolo
Socrate parla ai giudici.

> Il primo paragrafo, con una parola^[La spiegazione.] difficile.
>
> Il secondo paragrafo.
> — @platone, 21b
:::
```

Il sito è pubblico: i brani lunghi devono essere liberi da diritti, traduzione compresa.

**Immagini.** `![descrizione](file.jpg "Didascalia")`, su una riga a sé.

**PDF.** `[Titolo](file.pdf)`, con il file in `public/documenti/`. Nell'editor si aggiunge con «Aggiungi», poi «PDF»: al massimo 10 MB. Chiunque può aprire il file, che resta nella cronologia di GitHub anche dopo che l'hai tolto: niente nomi o dati degli studenti.

**Video.** L'indirizzo di YouTube da solo su una riga, oppure `[Titolo](https://youtu.be/…)`. Il video si carica da YouTube solo quando lo si avvia.

**Formule.** In LaTeX: `$\frac{a+b}{2}$` dentro la frase, `$$\frac{a+b}{2}$$` su una riga a sé. L'editor le compone con i pulsanti. Fra due cifre la virgola è decimale; oltre ai comandi di LaTeX ci sono `\sen`, `\arcsen`, `\mcm` e `\MCD`. Il dollaro di apertura non può seguire una lettera o una cifra: così `5$` resta un prezzo. Nelle mappe concettuali le formule non funzionano.

**Mappa mentale.** Una voce per riga; due spazi in più la mettono un livello sotto:

````
```mappa Titolo
Idea centrale
  Primo ramo
    dettaglio
  Secondo ramo
```
````

**Mappa concettuale.** Una frase per riga:

````
```concetti Titolo
corpo e tono -> esprimono -> relazione
relazione -> dà senso al -> contenuto
```
````

**Test.** `?` domanda, `+` risposta giusta, `-` risposta sbagliata, `!` spiegazione. Con più `+` le risposte giuste sono più d'una; senza risposte la domanda è aperta:

````
```test Titolo
? Quanti sono gli assiomi?
- quattro
+ cinque
! Watzlawick, Beavin e Jackson ne formulano cinque.
```
````

I test servono a studiare, non a valutare: i risultati restano nel browser dello studente e le risposte giuste si leggono nel codice della pagina.

**Riquadri.** `concetto`, `attivita`, `classe`, `casa` (quest'ultimo sparisce nella vista per la classe):

```
::: casa Per ripassare
Rifai il test.
:::
```

## In classe

**Presenta**, in cima a ogni lezione, la apre a tutto schermo, una sezione alla volta. Si avanza con le frecce, con il telecomando o scorrendo col dito; Esc per uscire. Le mappe mentali partono chiuse e si aprono un ramo alla volta. L'indirizzo di una lezione seguito da `#in-classe` la apre già così.

## In PDF

Per avere una lezione in PDF usa il comando **Stampa** del browser e come destinazione scegli «Salva come PDF». Su iPhone si passa da «Condividi».

I video diventano collegamenti e le mappe sono tutte aperte. I test escono vuoti, con le soluzioni in fondo su una pagina a parte, che puoi non distribuire. Nelle domande aperte compare ciò che lo studente ha scritto, oppure lo spazio per scrivere. Accanto ai collegamenti si legge l'indirizzo.

## Per chi mette mano al codice

`PUBLIC_OTO_PALESTRA` e `PUBLIC_OTO_RITORNO` sono variabili usate dal sito di presentazione del progetto; nei siti normali non servono.

`src/lib/rendi.js` trasforma il testo in HTML ed è lo stesso per il sito e per l'anteprima dell'editor. I colori dei percorsi stanno all'inizio di `src/styles/sito.css`. `npm test` esegue le prove.

Licenza GPL 3 o successiva per il codice; le lezioni sono tue. I caratteri Atkinson Hyperlegible Next e Literata hanno licenza SIL Open Font. Le formule sono composte da KaTeX, con licenza MIT.
