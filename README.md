# Čovječe ne ljuti se 3D

Klasična društvena igra u 3D-u, izravno u pregledniku (Three.js, bez instalacije).

**Igraj:** https://zrianc.github.io/onk-bak/

## Mogućnosti
- 2–4 igrača: svaka boja može biti igrač, računalo ili isključena
- animirana 3D kocka i figure koje skakuću polje po polje
- izbacivanje protivničkih figura, 3 pokušaja za šesticu, ponovno bacanje nakon 6
- radi na računalu i mobitelu (povuci za okretanje, dva prsta za zumiranje)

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
- `js/game.js` – 3D scena, animacije i tijek igre
