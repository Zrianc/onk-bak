# ONK BAK · Arena

Čovječe ne ljuti se u 3D-u kao arkadna arena, u stilu Lige Arena Sud. Igra se izravno u pregledniku (Three.js, bez instalacije).

Tablica lige: https://zrianc.github.io/Arena_sud/

**Igraj:** https://zrianc.github.io/onk-bak/

## Online igra s prijateljima
1. Upiši ime i klikni **Napravi novu sobu**.
2. Pošalji prijateljima **kod sobe** ili **poveznicu** (gumb „Kopiraj poveznicu”).
3. Oni upišu ime i kliknu **Pridruži se**. Svatko može kliknuti „Sjedni” da odabere slobodnu boju.
4. Domaćin prazna mjesta može popuniti računalom i klikne **Započni igru**.

Igrači se spajaju izravno preko preglednika (WebRTC, [PeerJS](https://peerjs.com)), pa nije potreban poseban poslužitelj.
Domaćin vodi igru: ako on zatvori stranicu, soba se zatvara. Ako neki drugi igrač izađe, umjesto njega nastavlja računalo.

## Mogućnosti
- online soba za do 4 igrača ili igra na jednom uređaju
- 2–4 igrača: svaka boja može biti igrač, računalo ili isključena
- animirana 3D kocka i figure koje skakuću polje po polje
- staza od 44 polja: 4 izlazna polja i točno 10 polja između svaka dva; u cilj se ulazi s 9. polja
- šestica obavezno izvodi figuru, a figura s izlaznog polja mora se prva maknuti
- tuđa izlazna polja se preskaču, u cilju nema preskakanja
- izbacivanje protivničkih figura, 3 pokušaja za šesticu, ponovno bacanje nakon 6
- radi na računalu i mobitelu (povuci za okretanje, dva prsta za zumiranje)

## Izgled
- retro arkadno sučelje kao Liga Arena Sud (Press Start 2P / Orbitron, žuto i neonsko plavo)
- arena s neonskom mrežom i prstenovima oko ploče, natpisi borbe: BORBA!, K.O.!, U CILJU!, POBJEDA!
- raspored polja i zidova prepisan s prave, ručno rađene ploče (mreža 13x13, simetrična)
- sivi rebrasti lim s plavim okvirom i LED trakom; šuplji plavi zidovi iste debljine (letvice i L-oblici)
- polja su metalne podloške
- polja cilja su crni prstenovi koji vode do plavog postolja u sredini
- prvo (najdublje) polje cilja svake boje je gore na postolju, uz žutu kuglu koja gleda prema igraču na redu
- ispred svakog igrača bacalište s plutom u koje se baca kocka
- **bijelo svjetlo** uz rub ploče upali se kad prva figura izađe na stazu
- **plavo svjetlo** ispod postolja upali se kad prva figura uđe u cilj

## Kontrole
- **Baci kocku:** klik na kocku, gumb ili razmaknica
- **Odaberi figuru:** klik na figuru ili na označeno odredište, ili tipke 1–4

## Lokalno pokretanje
Treba poslužiti mapu preko web poslužitelja (ES moduli ne rade preko `file://`):

```bash
python3 -m http.server
# zatim otvori http://localhost:8000
```

## Struktura
- `index.html` – stranica i sučelje
- `style.css` – izgled
- `js/rules.js` – pravila igre i računalni protivnik
- `js/net.js` – spajanje igrača (PeerJS)
- `js/game.js` – 3D scena, animacije, soba i tijek igre
