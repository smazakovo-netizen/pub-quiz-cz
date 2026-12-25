# Pub Quiz CZ

Samostatný český hospodský kvíz s Barykem pro jednoho hráče nebo partu 2–10 lidí. Deset otázek po 15 sekundách. Hru založ na telefonu, otevři „Na televizi“ ve stejném prohlížeči a sdílej obrazovku. Ostatní se přidají přes QR kód, odkaz nebo šest číslic. Hru lze spustit ve dvou. V sólu se odpovědi odhalí až na konci.

## Spuštění

Node.js 24, npm. Pro rychlou zkoušku stačí `node preview.mjs` a http://127.0.0.1:8789/ . Pro druhého hráče použij anonymní okno. Výchozí databáze je v paměti, pro trvalý lokální soubor použij `PUB_CZ_DB=cz.sqlite node preview.mjs`. Pro kontrolu spusť `npm ci` a `npm test`. Testy používají Node SQLite, virtuální čas a adaptéry pro canvas. Nenahrazují zkoušku na skutečném telefonu a v D1.

## Cloudflare Workers Builds

1. Ověř správný bezplatný účet. V části Storage & databases → D1 vytvoř **novou prázdnou** databázi `pub-quiz-cz` nebo použij `npx wrangler d1 create pub-quiz-cz`. Pokud už jméno existuje, ověř vlastnictví a obsah před pokračováním.
2. V souboru wrangler.toml nahraď REPLACE_WITH_NEW_CZ_D1_ID pouze ID této nové databáze. Ulož do větve main. ID databáze není přístupový token. Nepřidávej tajné údaje. Zkontroluj, že číselné identifikátory limitů nejsou obsazeny jinou službou.
3. Workers & Pages → Create application → Import a repository. Povol jen smazakovo-netizen/pub-quiz-cz. Název Workeru pub-quiz-cz, kořen /, produkční větev main, Node 24, instalace npm ci, build npm test, deploy `npx wrangler d1 migrations apply pub-quiz-cz --remote && npx wrangler deploy`. Bez nasazování vedlejších větví. Nasazení vyžaduje oprávnění k nové D1 a Workeru. Ponech workers.dev, bez vlastní domény. Zkontroluj migraci a aktivní vazbu DB před hraním. Alternativou pro ruční nasazení po přihlášení je `npm run deploy:cz`. Příkaz migrate je jen lokální.
4. Ve dvou čistých prohlížečích ověř přihlášení bez účtu, sólo, připojení QR kódem, dvě kola a návrat po obnovení. V historii nasazení ověř SHA z main. Při chybě vrať předchozí verzi tohoto Workeru nebo vypni jeho veřejnou adresu. Nemaž databázi.

## Obsah a omezení

1 000 otázek v 17 oborech. Prvních 150 vychází z české sady se zdroji u každé položky. Od ID 151 odkazujeme na zdroje institucí, muzeí, odborných pracovišť a redakcí. Výběr zdrojů nenahrazuje nezávislou jazykovou a faktickou kontrolu. Sada obsahuje 466 přístupných otázek, 408 středně obtížných a 126 zajímavostí. Schéma řádku v questions.json a trivia.json je [téma, otázka, možnosti se správnou první, vysvětlení, zdroj, URL, úroveň, stav, klíč oboru, trvalé číselné ID, původní kód]. ID neměň ani při změně pořadí. Server vybírá 5 přístupných, 4 střední a jednu zajímavost na deváté místo. Každá otázka má jiný obor. Pokud lze sestavit kolo bez posledních 60 otázek, výběr je vynechá. Platí pro místní historii zařízení zakladatele a opakování v téže místnosti.

Řešení se neposílají před uzavřením otázky. Repozitář je veřejný včetně banky, takže prohlížením zdrojového kódu lze zjistit odpovědi. Hra není určena pro soutěže o ceny. Pravidla a zpracování údajů jsou na úvodní stránce. Kód hry sdílej jen se spoluhráči.

Základem je Pub Quiz b7dad9214098361d09561e71b10c0e4e7517331a. QR kód vzniká lokálně pomocí qrcode-generator (MIT, licence ve skriptech). Licence písem Montserrat a Open Sans jsou v kořenovém adresáři.

## Kontrola rozhraní

Po `npm ci` a `npx playwright install chromium` spusť v jednom terminálu `npm run preview` a v druhém `node browser-test.mjs`. Test používá jedině lokální adresu, dva oddělené kontexty (320 a 390 px) a okno TV 1280 × 720. Je samostatný a není součástí npm test. V prostředí s diskem jen pro čtení nebylo možné Chromium spustit.
