# Tutorial: da zero al tuo primo video

**Italiano** | [English](TUTORIAL.en.md)

> Dal creatore di **[Opsent](https://getopsent.com/it?utm_source=github&utm_medium=referral&utm_campaign=town-story-engine&utm_content=tutorial-it)**: controlla gratis se il tuo sito è in regola, usa l'AI senza darle i dati degli utenti e falle leggere la legge vera prima di rispondere.

Segui i passi in ordine. Ognuno ti dice **cosa fare** e **cosa vedrai**. In tutto servono circa 20-30 minuti, e per la
maggior parte del tempo devi solo aspettare.

**Ti serve:** un computer Windows o Mac, internet e un piano Claude Pro (o superiore).

> I pulsanti qui sotto hanno il nome inglese. Se il tuo computer o la tua app sono in italiano, tra parentesi trovi
> il nome che potresti vedere.

---

## Parte 1: prendi Claude (5 minuti)

**Passo 1. Attiva un piano Claude**
- Vai su **claude.ai**, registrati o accedi, e scegli **Pro** (o superiore). Pro include Claude Code, che è quello che
  fa funzionare tutto.

**Passo 2. Installa l'app di Claude**
- Vai su **claude.ai/download** e scarica l'app per il tuo computer.
- Apri il file e installala come qualsiasi altra app. Poi aprila e accedi.

Vedrai l'app di Claude con uno spazio per scrivere.

---

## Parte 2: scarica il progetto (2 minuti)

**Passo 3. Scaricalo**
- Vai sulla pagina GitHub di questo progetto (il link è nella descrizione del video).
- Clicca il pulsante verde **Code**, poi **Download ZIP**.

**Passo 4. Estrai lo ZIP**
- Apri la cartella **Download**.
- Clicca il file ZIP con il tasto destro, poi **Extract All** (Estrai tutto), poi **Extract** (Estrai). Su Mac basta
  un doppio clic.
- Trascina la cartella che compare sul **Desktop**, così la ritrovi facilmente.

Vedrai una cartella con file come `README.md` e `make_video.py`, e una cartella chiamata `assets`.

> Consiglio: se dentro la cartella ce n'è un'altra con lo stesso nome, usa quella interna, cioè quella che contiene
> `README.md`.

---

## Parte 3: prepara tutto (10-20 minuti, quasi solo attesa)

**Passo 5. Apri la cartella in Claude**
- Nell'app di Claude clicca **Code** (in alto a sinistra).
- Scegli la cartella del progetto: è quella sul Desktop il cui nome inizia con **town-story-engine-threejs**.

Vedrai una nuova sessione in quella cartella, con lo spazio per scrivere in basso.

**Passo 6. Chiedi a Claude di preparare tutto**
- Scrivi **`set me up`** e premi **Invio**. Va bene anche in italiano: *"installa tutto"*.

Claude ti saluta e inizia a controllare il computer. Vedrai un elenco con cose come Python, FFmpeg e Chrome, ognuna con
**OK** (c'è) o **MISSING** (manca).

**Passo 7. Dai il permesso quando Claude lo chiede**
Claude chiede il permesso prima di lanciare qualcosa sul tuo computer. Quando compare un riquadro che chiede di
autorizzare un comando, clicca **Allow** (Consenti) oppure "Yes" (Sì). Succede alcune volte.

Claude installa per te quello che manca:
- **Pacchetti Python:** piccoli strumenti di supporto (circa 1 minuto).
- **FFmpeg:** unisce le immagini e il suono in un video (circa 1 minuto).
- **Google Chrome:** il browser gratuito. Il programma lo usa in background per disegnare il video. Se hai già Chrome o
  Microsoft Edge, non c'è niente da installare.

Se Windows chiede **"Vuoi consentire a questa app di apportare modifiche al dispositivo?"**, clicca **Sì**.

> **Se Claude ti dice di chiuderlo e riaprirlo:** è normale subito dopo un'installazione. Chiudi del tutto l'app di
> Claude, riaprila, apri la stessa cartella (Passo 5) e scrivi **`continue setup`**.

**Passo 8. Scegli una voce**
Claude ti chiede quale narratore vuoi:
- **Narratore classico:** gratis, la voce veloce dei video virali, in inglese (scarichi 350 MB una volta sola, poi
  funziona senza internet). *Se non sai quale scegliere, prendi questa.*
- **Voce Microsoft:** gratis, senza account, serve internet.
- **ElevenLabs:** le voci più realistiche; piano gratuito con circa 10 minuti al mese, poi a pagamento.

Rispondi nella chat con parole normali, per esempio *"quella gratis"* o *"una voce femminile"*. Se vuoi fare video in
italiano, scrivi *"una voce italiana"*.

**Passo 9. Il video di prova**
Claude crea un breve video per controllare che funzioni tutto. Ci vogliono da 1 a 5 minuti.

Alla fine ti avvisa che il video di prova è pronto e ti dice dove si trova:
la cartella del progetto > `bounce` > `clips` > `demo` > **`out.mp4`**

Aprilo! È un video di 10 secondi, in inglese: Leo cade ogni volta che qualcuno dice il suo nome.

**La preparazione è finita. La Parte 3 si fa una volta sola.**

---

## Parte 4: crea il tuo video

**Passo 10. Racconta la tua idea a Claude**
Scrivi qualcosa come:

> Fai un video di 45 secondi: in questa città, ogni volta che dici una bugia ti cresce il naso.

Oppure:
- *"Dammi 3 idee per un video"*: Claude propone delle idee e tu ne scegli una.
- *"Ecco il mio testo: ..."*: incolla il tuo testo, e Claude usa esattamente le tue parole.

Vuoi che il video parli italiano? Aggiungi *"in italiano, con la voce italiana"*.

**Passo 11. Approva il testo**
Claude scrive la storia e te la mostra. Leggila e rispondi:
- *"Va bene, fallo"*, oppure
- *"Rendi il finale più divertente"*, *"Usa Mia al posto di Zoe"*, o qualsiasi altra cosa tu voglia cambiare.

**Passo 12. Aspetta mentre Claude lo crea**
Claude fa tutto da solo e ti dice a che punto è:
1. Sceglie i personaggi e i luoghi.
2. Prepara ogni inquadratura.
3. Crea la voce del narratore.
4. Cerca i problemi (persone sovrapposte, facce nascoste...) e li corregge.
5. Crea un'anteprima veloce e la guarda.
6. Disegna il video in piena qualità. **È la parte lenta: circa 5-30 minuti**, a seconda della durata e del tuo
   computer.

Continua a cliccare **Allow** (Consenti) quando te lo chiede.

**Passo 13. Prendi il tuo video**
Claude ti dice dove si trova: `bounce` > `clips` > `<nome del tuo video>` > **`out.mp4`**.
È in 1080x1920 (verticale), pronto da caricare su YouTube Shorts, TikTok o Reels.

> Claude vede le immagini ma non può sentire l'audio, quindi **ascoltalo tu**. Se qualcosa suona male, basta
> dirglielo.

---

## Extra (basta chiedere a Claude)

| vuoi... | scrivi così |
|---|---|
| un nuovo personaggio | *"Crea un nuovo personaggio: un allenatore con la barba e la maglia rossa"* |
| vedere tutti i personaggi | *"Mostrami i personaggi"* (oppure apri `assets/cast_lineup.jpg`) |
| un altro narratore | *"Usa una voce più profonda"* / *"Usa una voce italiana"* / *"Passa a Kokoro"* |
| la tua musica | Scarica una base strumentale gratuita (YouTube Audio Library o pixabay.com/music), poi *"Aggiungi questa musica al mio video"* e di' a Claude dove si trova il file |
| cambiare un video già finito | *"Avvicina la prima inquadratura"*, *"Cambia l'ultima frase in..."* |

---

## Se qualcosa va storto

Racconta a Claude cosa è successo con parole normali (*"dice che non trova Google Chrome"*). Conosce le soluzioni più
comuni.

| problema | soluzione |
|---|---|
| Claude non conosce i comandi, o sembra nel posto sbagliato | Hai aperto la cartella sbagliata. Apri quella che contiene `README.md` (Passo 5). |
| Compare "Google Chrome was not found" anche se l'hai installato | Chiudi del tutto l'app di Claude, riaprila e scrivi *"continue setup"*. |
| Compare "No voice could be made" (nessuna voce creata) | Controlla internet, oppure scrivi *"passa alla voce Kokoro"*. |
| Il computer diventa lentissimo mentre crea il video | Scrivi *"usa meno processi per il rendering"* (Claude imposta `render_jobs` a 1). |
| Ti chiede la password o il cookie di Roblox | **Non deve succedere mai. Non darli a nessuno.** Per i vestiti Roblox usa la chiave API gratuita spiegata in CHARACTERS.md. |
