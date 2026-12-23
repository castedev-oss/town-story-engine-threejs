# town-story-engine-threejs

**Italiano** | [English](README.en.md)

> Dal creatore di **[Opsent](https://getopsent.com/it?utm_source=github&utm_medium=referral&utm_campaign=town-story-engine&utm_content=readme-it)**: controlla gratis se il tuo sito è in regola, usa l'AI senza darle i dati degli utenti e falle leggere la legge vera prima di rispondere.

Crea video **"In this town..."** ("In questa città..."): gli Shorts verticali in stile Roblox dove una regola assurda
comanda un'intera città. Personaggi a blocchi con veri vestiti Roblox, animazioni elastiche, un narratore,
sottotitoli di una parola e tagli veloci. Tu racconti l'idea; **Claude scrive la storia, prepara le scene, registra
la voce e crea il video** sul tuo computer.

Questa è la versione three.js di [Town Story Engine](https://github.com/CocajolaOffical/town-story-engine), il
progetto gratuito con licenza MIT di CocajolaOffical. L'originale disegna le immagini con Blender; questa versione le
disegna dentro Google Chrome o Microsoft Edge, quindi non devi installare nessun programma 3D. Il motore delle storie,
le animazioni e i personaggi vengono dall'originale.

**Cosa c'è in più in questa versione**
- Installazione più leggera: niente Blender, solo un browser che probabilmente hai già.
- Narratori gratuiti e veloci che girano sul tuo computer, anche in italiano.
- Nuovi luoghi: una via del mercato, uno stadio, una città intera vista dall'alto (di giorno e di notte) e la piazza
  di un castello.
- Armature, tuniche, spade, un drago, un cavallo e altri animali.
- Parti del corpo che crescono, grandi folle, contatori sullo schermo, manifesti, impronte luminose e atmosfere da
  brivido.
- Una guida e 50 idee per storie più divertenti, e un controllo che avvisa quando nessuno si muove.

![I 33 personaggi inclusi](assets/cast_lineup.jpg)

**Quanto costa:** è tutto gratis tranne Claude. Ti serve un piano **Claude Pro** (o superiore) per usare Claude Code.
Voci, musica, Chrome e tutti gli strumenti sono gratuiti.

---

## Inizia da qui (circa 15 minuti, senza scrivere codice)

**[Apri la guida con immagini e video di esempio](https://www.caste.work/in-this-town?utm_source=github&utm_medium=referral&utm_campaign=town-story-engine&utm_content=readme-it)**: è il modo più semplice per iniziare.

Non hai mai fatto niente del genere? **[TUTORIAL.md](TUTORIAL.md)** ti guida clic per clic e ti dice cosa vedrai a
ogni passo.

### 1. Prendi Claude

1. Attiva un piano Claude su **https://claude.ai** (Pro o superiore include Claude Code).
2. Installa l'**app desktop di Claude**: **https://claude.ai/download**, e accedi.

### 2. Scarica questa cartella

1. In questa pagina GitHub clicca il pulsante verde **Code**, poi **Download ZIP**.
2. Apri i Download. Su Windows clicca lo ZIP con il tasto destro e scegli **Estrai tutto**; su Mac fai doppio clic.
   Metti la cartella in un posto comodo, per esempio sul Desktop.

### 3. Aprila in Claude

1. Nell'app di Claude clicca **Code** (in alto a sinistra).
2. Scegli questa cartella (quella con dentro `README.md`) come cartella del progetto.
3. Scrivi **`set me up`** e premi Invio. Puoi parlare con Claude anche in italiano: *"installa tutto"*.

Claude controlla il tuo computer e installa quello che manca: i pacchetti Python, FFmpeg (unisce immagini e suono) e
**Google Chrome** (il browser gratuito che il programma usa in background per disegnare il video; se hai già Chrome o
Microsoft Edge non c'è niente da installare). Ti spiega ogni passo e ti dice se devi cliccare qualcosa. Alla fine crea
un breve **video di prova**, così sai che funziona tutto.

### 4. Crea i tuoi video

Parla con Claude normalmente:

- *"Fai un video: in questa città, ogni volta che dici una bugia ti cresce il naso."*
- *"Dammi 3 idee per un video."*
- *"Ecco il mio testo: ..."* (usa esattamente le tue parole)
- *"Crea un nuovo personaggio: un allenatore con la barba."*

Il narratore predefinito parla inglese. Se vuoi il video in italiano, dillo: *"fallo in italiano, con la voce
italiana"*.

Il video finito si trova in `bounce/clips/<nome>/out.mp4` (1080x1920, pronto per Shorts, TikTok e Reels).

---

## Opzioni gratuite e a pagamento

| parte | opzione gratuita (predefinita) | altre opzioni |
|---|---|---|
| il cervello (storia e scene) | (serve Claude Pro) | in Claude Code funziona anche una chiave API di Claude |
| voce | **Narratore classico** (Kokoro): gratis, senza internet, gira sul tuo computer | **Voci Microsoft** con edge-tts: gratis, senza account. **ElevenLabs**: la qualità migliore, piano gratuito di circa 10 minuti al mese, poi a pagamento |
| musica | un sottofondo leggero creato per te | metti una base strumentale in `audio/music.mp3` (gratis: YouTube Audio Library, pixabay.com/music) |
| disegno del video | **Google Chrome** o **Microsoft Edge** (browser gratuiti) | |
| personaggi | 33 inclusi, da combinare per crearne di nuovi | qualsiasi oggetto Roblox con una chiave API Roblox gratuita ([CHARACTERS.md](CHARACTERS.md)) |

La voce si cambia in `settings.json`, e può farlo Claude per te: *"usa una voce femminile"*, *"passa a Kokoro"*, *"usa
il narratore classico"*. Le chiavi che aggiungi (ElevenLabs, Roblox) vanno in `keys.env`, un file che resta sul tuo
computer.

**Questo progetto non chiede mai la tua password di Roblox né i cookie del browser.** Se uno strumento ti chiede il
cookie `.ROBLOSECURITY`, non darglielo: è così che rubano gli account.

## Cosa serve al computer

- Windows 10/11 o un Mac (funziona anche su Linux). Questa versione è stata provata su Mac; l'originale è nato su
  Windows 11.
- Circa 2 GB di spazio libero (questa cartella più i video).
- Va bene un computer normale; con una scheda grafica il video si crea più in fretta. Per un video di 60 secondi in
  piena qualità servono circa 5-30 minuti, a seconda del computer.
- Internet una volta, per scaricare la voce gratuita (circa 350 MB).

## Per i curiosi: fare tutto a mano

Questi comandi li lancia Claude per te, ma puoi usarli anche tu:

```
python setup_check.py --fix                         installa e controlla tutto
python make_video.py demo                           video di prova -> bounce/clips/demo/out.mp4
python make_video.py new my_video --text "In this town, ..."
# scrivi bounce/clips/my_video/plan.json  (formato: all'inizio di bounce/tools/plan_story.py; esempio: examples/demo)
python make_video.py voice my_video --target 30     voce e tempi delle parole
python make_video.py check my_video                 correggi tutti i problemi che elenca
python make_video.py preview my_video               anteprima veloce
python make_video.py final my_video                 qualità piena
```

Come funziona: `plan.json` dice, per ogni frase, dove succede, chi sta dove e cosa fa su quale parola. Il motore anima
tutto con una fisica a molle, sceglie le inquadrature, aggiunge comparse, passi ed effetti, e Chrome disegna il video
in background. I dettagli (in inglese) sono in [bounce/STORY_PIPELINE.md](bounce/STORY_PIPELINE.md).

## Problemi?

Racconta a Claude cosa è successo (*"dice che non trova Google Chrome"*): conosce le soluzioni più comuni. Oppure lancia
`python setup_check.py` e leggi le righe con `[MISSING]`.

## Licenza

Il codice e i documenti hanno licenza MIT (vedi [LICENSE](LICENSE)): usali, modificali e guadagna con i tuoi video.
I materiali di terzi inclusi mantengono le loro condizioni. Gli oggetti e i modelli degli avatar Roblox appartengono a
Roblox e ai loro creatori: sono inclusi perché tutto funzioni subito, e vanno usati secondo le condizioni di Roblox.
Gli effetti sonori sono di Kenney (CC0) e BigSoundBank (gratuiti, ma non rivendere i suoni originali), vedi
`assets/sfx/LICENSES.md`. Le texture del terreno sono di ambientCG (CC0). I font Fredoka e Montserrat hanno licenza SIL
Open Font License. Progetto non affiliato a Roblox.
