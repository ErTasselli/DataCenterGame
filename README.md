<div align="center">

# Datacenter Tycoon

**Parti da una sala server vuota. Costruisci un impero.**

Gestionale isometrico in pixel art che si gioca nel browser:
niente installazioni, niente registrazione.

[![Deploy](https://github.com/ErTasselli/DataCenterGame/actions/workflows/deploy.yml/badge.svg)](https://github.com/ErTasselli/DataCenterGame/actions/workflows/deploy.yml)

### [▶ Gioca ora](https://ertasselli.github.io/DataCenterGame/)

<img src="docs/screenshot.jpg" alt="Un datacenter di livello 4 pieno di rack, condizionatori e dipendenti" width="900">

</div>

## Cosa puoi fare

| | |
| --- | --- |
| 🏗️ **Costruire** | Undici tipi di stanza, rack, rete, corrente, raffreddamento, pavimento rialzato e arredi, con drag and drop |
| 💶 **Gestire l'economia** | Elettricità, raffreddamento, manutenzione, stipendi, connettività, prestiti, conto economico mensile |
| 🤝 **Servire clienti** | Server dedicati, colocation, cloud, GPU, training AI e HPC, ognuno con budget e SLA |
| 👷 **Assumere** | Otto ruoli, con personaggi che girano per il datacenter e riparano i guasti |
| 🔬 **Fare ricerca** | Nuove tecnologie e generazioni di server |
| ⚡ **Sopravvivere** | Blackout, guasti, attacchi informatici, rincari dell'energia, picchi di domanda |
| 🎯 **Inseguire obiettivi** | Missioni giornaliere, sfide settimanali e traguardi |

L'interfaccia del gioco è in inglese.

## Primi passi

1. **Infrastructure → Network:** piazza un *Edge Router* e un *Access Switch*.
2. **Infrastructure → Compute:** piazza un *Server Rack*.
3. **Customers:** accetta un cliente. La capacità viene assegnata da sola e iniziano le entrate.
4. Prima di aggiungere altri rack, metti una *PDU* (corrente) e un condizionatore.
5. **Employees:** assumi un *System Administrator*, che ripara i guasti al posto tuo.

Le icone sopra gli oggetti segnalano hardware guasto, senza corrente, senza rete,
surriscaldato o sotto attacco. L'hardware fermo non rende, e i clienti scontenti se ne vanno.

<div align="center">
<img src="docs/screenshot-clienti.jpg" alt="Il pannello dei clienti, con budget, requisiti e SLA di ogni richiesta" width="900">
</div>

## I livelli

Per salire servono entrate mensili, contratti attivi e reputazione. Il pannello **Statistics**
mostra cosa manca.

| Livello | Azienda | Entrate al mese | Contratti | Reputazione |
| :---: | --- | ---: | :---: | :---: |
| 1 | Small server room | | | |
| 2 | Small datacenter | 3.500 € | 2 | |
| 3 | Colocation provider | 12.000 € | 4 | 35 |
| 4 | Enterprise datacenter | 45.000 € | 6 | 40 |
| 5 | Cloud infrastructure provider | 150.000 € | 8 | 45 |
| 6 | AI computing facility | 650.000 € | 12 | 50 |
| 7 | Hyperscale datacenter | 3.500.000 € | 16 | 55 |
| 8 | Global datacenter company | 12.000.000 € | 22 | 60 |

Un mese di gioco dura sei minuti a velocità 1× (puoi mettere in pausa o andare a 2× e 4×).
Il tempo si ferma quando chiudi la scheda.

## Comandi

| Comando | Azione |
| --- | --- |
| `W` `A` `S` `D` / frecce | Camminare |
| Clic sul pavimento | Andare in quel punto |
| Clic su un oggetto, un dipendente o il nome di una stanza | Ispezionare |
| Trascinare dal negozio, o clic sulla scheda e poi su una casella | Piazzare |
| Trascinare un oggetto | Spostarlo |
| Trascinare il terreno / rotella | Muovere la visuale / zoom |
| `Q` `C` `E` `R` `Esc` | Ruota visuale, centra, usa l'oggetto vicino, ruota oggetto, annulla |
| Touch | Tocca per piazzare e selezionare, trascina per muovere, pizzica per lo zoom |

## Privacy e sicurezza

- **Nessun dato raccolto.** Niente account, cookie, statistiche o richieste verso altri siti.
  La partita resta nel `localStorage` del tuo browser.
- **Content Security Policy** nella versione pubblicata: la pagina può caricare solo i propri
  file e non può inviare moduli o contattare server esterni.
- **Salvataggi controllati** prima di essere caricati: su GitHub Pages tutti i siti di uno
  stesso utente condividono lo spazio del browser, quindi un salvataggio manomesso viene scartato.
- **Pubblicazione blindata:** GitHub Actions fissate a un commit preciso, permessi minimi,
  installazione senza script di terze parti, `npm audit` e aggiornamenti via Dependabot.
- **Limiti:** GitHub Pages non permette intestazioni HTTP personalizzate (quindi la pagina può
  essere inclusa in un frame altrui), e GitHub registra gli accessi al sito secondo la propria
  informativa sulla privacy. Il gioco gira tutto nel browser: chi vuole può barare nella propria partita.

Per cancellare la partita: **Settings → Start a new company**, oppure elimina i dati del sito
dal browser. Se trovi un problema, apri una [issue](https://github.com/ErTasselli/DataCenterGame/issues)
senza includere dati personali.

## Sviluppo

React 19, TypeScript, Phaser 3, Tailwind CSS 4, Vite e Vitest. Serve Node 22.12 o più recente.

```bash
git clone https://github.com/ErTasselli/DataCenterGame.git
```

```bash
cd DataCenterGame
```

```bash
npm install
```

```bash
npm run dev
```

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | Server di sviluppo su http://localhost:5173, raggiungibile solo dal tuo computer |
| `npm test` | Test, comprese partite complete giocate in automatico (circa un minuto) |
| `npm run build` | Controllo dei tipi e build in `dist/` |
| `npm run preview` | Serve la build |

Le regole del gioco (`src/sim`) sono TypeScript puro, separato dalla grafica: dettagli in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

A ogni push su `main` il [workflow](.github/workflows/deploy.yml) esegue i test, compila e
pubblica il sito. In un fork va attivato una volta: **Settings → Pages → Source: GitHub Actions**.

## Limiti noti

- La partita non passa da un dispositivo all'altro, e si perde cancellando i dati del sito.
- Con il gioco aperto in due schede vince l'ultima che salva.
- Il layout per telefono è stato provato solo in emulazione.
- I suoni sono sintetizzati dal codice e non sono stati ascoltati.

---

Grafica originale, disegnata dal codice: il gioco non usa materiale di Habbo Hotel e non è
affiliato a Sulake né a NVIDIA, marchio dei rispettivi proprietari.
