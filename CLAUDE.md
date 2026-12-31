# Oto

Template Astro per siti didattici: lezioni da proiettare in classe e da studiare a casa, scritte anche dal telefono nell'editor `/admin/`. Interfaccia, testi, nomi nel codice e commit sono in italiano; chi usa il sito riceve il «tu».

Questo repository viene copiato per intero da ogni docente che crea un sito. Qui sta solo ciò che serve a lui: niente guida, sito del progetto o lezioni d'esempio, che vivono in `oto-sito`.

## Comandi

`npm run dev`, `npm run build`, `npm test`. Node 22.12 o successivo.

## Come è fatto

- `src/lib/rendi.js` trasforma il testo in HTML. Lo usano sia il sito sia l'anteprima dell'editor, quindi deve funzionare anche nel browser: niente moduli di Node.
- `src/lib/formule.js` riconosce le formule in LaTeX e le compone con KaTeX. Il suo foglio di stile si carica solo nell'editor e nelle lezioni che ne contengono.
- `src/lib/bib.js` legge e scrive BibTeX e compone le voci. `src/lib/mappe.js` disegna le mappe. `src/lib/lezione.js` legge e scrive il file di una lezione.
- `src/lib/contenuti.js` raccoglie i contenuti alla costruzione del sito. Gli indirizzi interni passano da `via()`, altrimenti si rompono quando il sito sta in una sottocartella.
- `src/scripts/scrivi.js` è l'editor, `src/lib/github.js` il dialogo con GitHub.
- `src/scripts/stampa.js` prepara la lezione per la stampa e il PDF, che fa il browser. Un nuovo elemento interattivo deve avere una forma leggibile anche lì.
- `src/scripts/interattivi.js` gestisce test, mappe e video, sul sito e nell'anteprima.

## Decisioni da rispettare

- Bibliografia: autore, titolo in corsivo, editore, città e anno. L'editore precede sempre la città.
- La home mostra solo le lezioni elencate in `home` dentro `sito.json`. Il menu «Lezioni» le contiene tutte, per classe, disciplina e percorso.
- È un template Astro: ognuno pubblica il sito come preferisce. Niente pulsanti, istruzioni o file di configurazione per un servizio di pubblicazione.
- «Pubblica» fa un solo commit, per non ricostruire il sito più volte. Una bozza mai uscita si salva con `[skip ci]` all'inizio del messaggio.
- L'editor si apre solo dopo il collegamento a GitHub, e il sito non vi rimanda: i visitatori non devono trovarlo. Fa eccezione la palestra.
- Il token sta solo nel browser e va soltanto ad api.github.com. `html: false` in markdown-it protegge anche lui: non attivarlo.
- I video si caricano da YouTube solo quando vengono avviati, perché gli studenti sono spesso minorenni.
- Niente servizi esterni, tracciamento o font da altri siti.
- Un `$` dopo una cifra o una lettera è un prezzo, non una formula: le lezioni già scritte non devono cambiare.
- I colori sono evidenziatori: campi pieni con testo scuro. Atkinson Hyperlegible per la voce dell'insegnante, Literata per gli autori citati.
- Il formato dei file in `contenuti/` è già in uso sui siti dei docenti: se cambia, i file vecchi devono continuare a funzionare.

`PUBLIC_OTO_PALESTRA` toglie GitHub dall'editor, `PUBLIC_OTO_RITORNO` aggiunge il collegamento per tornare alla presentazione: servono solo a `oto-sito`.

Prima di consegnare una modifica guarda il risultato su uno schermo largo 390 px, in tema chiaro e scuro.
