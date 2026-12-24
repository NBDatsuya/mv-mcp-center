# Minimum Viable MCP Center

[简体中文](../../README.md) · [English](./en.md) · [Русский](./ru.md) · [Srpskohrvatski](./sh.md)

> **Register once. Run one gateway. Use everywhere.**

Jedna registracija, jedan pristupnik za sve klijente.

## Sadržaj

- [§0. O projektu](#0-o-projektu)
- [§1. Brzi početak](#1-brzi-početak)
  - [1.1 Sistemski zahtjevi](#11-sistemski-zahtjevi)
  - [1.2 Lokalno pokretanje i provjera](#12-lokalno-pokretanje-i-provjera)
  - [1.3 Instalacija i deinstalacija na Windowsu](#13-instalacija-i-deinstalacija-na-windowsu)
  - [1.4 CLI naredbe](#14-cli-naredbe)
- [§2. Povezivanje klijenata](#2-povezivanje-klijenata)
  - [2.1 Zajednička adresa](#21-zajednička-adresa)
  - [2.2 Usmjeravanje, izravni i mješoviti način rada](#22-usmjeravanje-izravni-i-mješoviti-način-rada)
  - [2.3 Odabir alata i promjena načina rada](#23-odabir-alata-i-promjena-načina-rada)
- [§3. Podešavanje i upravljanje uslugama](#3-podešavanje-i-upravljanje-uslugama)
  - [3.1 Registracija usluge](#31-registracija-usluge)
  - [3.2 Ponovno učitavanje jedne usluge](#32-ponovno-učitavanje-jedne-usluge)
  - [3.3 Praćenje konfiguracije i oporavak procesa](#33-praćenje-konfiguracije-i-oporavak-procesa)
  - [3.4 Filtriranje po oznakama](#34-filtriranje-po-oznakama)
- [§4. Otkrivanje i pozivanje alata](#4-otkrivanje-i-pozivanje-alata)
  - [4.1 Alati za usmjeravanje](#41-alati-za-usmjeravanje)
  - [4.2 Pretraga, sažeci i podjela na stranice](#42-pretraga-sažeci-i-podjela-na-stranice)
  - [4.3 Primjeri poziva alata](#43-primjeri-poziva-alata)
- [§5. Ograničenja i sigurnost](#5-ograničenja-i-sigurnost)
- [§6. Struktura projekta i testiranje](#6-struktura-projekta-i-testiranje)
- [§7. Daljnji planovi](#7-daljnji-planovi)
- [§8. Zahvale](#8-zahvale)
- [§9. Licenca](#9-licenca)

## §0. O projektu

Slova **MV** u nazivu `mv-mcp-center` potječu od prvih dviju riječi izraza **Minimum Viable Product (MVP)**. Bez obzira na to koliko AI klijenata koristite na istom računaru, svaku MCP uslugu trebate podesiti samo jednom, u pristupniku.

Na primjer, registrujte `clock` u lokalnom pristupniku i povežite dva klijenta na `http://127.0.0.1:3717/mcp`. Oba će koristiti istu uslugu za očitavanje vremena. Ako želite promijeniti argumente za pokretanje, izmijenite konfiguraciju pristupnika na jednom mjestu i ponovo učitajte uslugu na upravljačkoj ploči.

Za oporavak procesa, praćenje konfiguracije i filtriranje po oznakama pristupnik koristi prilagođeni izvorni kod projekta [1MCP v0.41.0](https://github.com/1mcp-app/agent/tree/34440c802872f5f8bc3d6cb05c78e2a382b8ef09) pisan u TypeScriptu. Hvala autoru Zhipei Xu i svim saradnicima projekta 1MCP. [Popis izvora](../../vendor/1mcp/ORIGIN.md) sadrži izvorne putanje i izmjene za svaki modul. Ti moduli zadržavaju [licencu Apache-2.0](../../vendor/1mcp/LICENSE). Pri oblikovanju upravljačke ploče uzor nam je bio MCP Router.

Projekt radi samostalno uz Node.js i MCP SDK. Ne morate instalirati 1MCP ni MCP Router. Trenutna verzija podržava samo MCP alate.

## §1. Brzi početak

### 1.1 Sistemski zahtjevi

Potrebni su Node.js 22.19 ili noviji i pnpm 12.6.0. Pristupnik i upravljačka ploča izrađena u Vueu dijele istu datoteku sa zaključanim verzijama paketa za pnpm. Za rad u pozadini na Windowsu potrebni su i PowerShell 7 i npm.

### 1.2 Lokalno pokretanje i provjera

Na Windowsu dvaput kliknite na [start.cmd](../../start.cmd) i ostavite prozor otvoren. Skripta po potrebi instalira pakete i gradi upravljačku ploču ako nedostaju datoteke prethodne izgradnje. Možete i ručno izvršiti sljedeće naredbe u korijenskom direktoriju projekta.

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
pnpm.cmd test
pnpm.cmd run build
pnpm.cmd start
```

Pri prvom pokretanju pristupnik kopira [primjer konfiguracije](../../mv-mcp-center.example.json) u `mv-mcp-center.local.json` ako ta datoteka već ne postoji. Otvorite [upravljačku ploču](http://127.0.0.1:3717/) i provjerite je li `clock` dostupan i nudi li alate `now` i `format`. Nakon povezivanja klijenta isprobajte pozive iz [§4.3](#43-primjeri-poziva-alata).

Pri ručnom pokretanju možete promijeniti zadani port `3717` pomoću varijable `MV_MCP_CENTER_PORT`. Putanju do postojeće konfiguracije zadajte u `MV_MCP_CENTER_CONFIG`. U tom slučaju pristupnik ne kopira primjer. Kad zatvorite preglednik, pristupnik nastavlja raditi. Zaustavite ga pritiskom na Ctrl+C u terminalu.

### 1.3 Instalacija i deinstalacija na Windowsu

Nakon lokalne instalacije i prvog pokretanja zaustavite pristupnik u terminalu kako biste oslobodili port `3717`. U korijenskom direktoriju projekta izvršite sljedeću naredbu. Istu naredbu koristite i za kasnija ažuriranja.

```powershell
pnpm.cmd run deploy
```

[Instalacijska skripta](../../scripts/deploy.ps1) gradi upravljačku ploču, bez mrežne veze instalira produkcijske pakete iz predmemorije pnpm-a, smješta izvršno okruženje u `%LOCALAPPDATA%\mv-mcp-center\runtime` i preko npm-a globalno instalira CLI. Skripta odmah pokreće zakazani zadatak za trenutnog korisnika. Pri svakoj sljedećoj prijavi zadatak automatski pokreće pristupnik.

Pozadinski zadatak koristi port `3717` i nastavlja čitati `mv-mcp-center.local.json` iz izvornog projekta. Zadržite direktorij projekta i sve datoteke na koje se konfiguracija poziva. Ako premjestite projekt, ponovite instalaciju s nove lokacije.

Za deinstalaciju izvršite sljedeću naredbu u korijenskom direktoriju projekta. Skripta zaustavlja i uklanja zakazani zadatak, deinstalira globalni CLI te briše izvršno okruženje i dnevnike. Izvorni projekt i lokalna konfiguracija ostaju sačuvani.

```powershell
pwsh.exe -NoProfile -File .\scripts\uninstall.ps1
```

### 1.4 CLI naredbe

| Naredba nakon instalacije | Namjena |
| --- | --- |
| `mv-mcp-center status` | Prikazuje stanje zakazanog zadatka. Izvršava se i kada izostavite podnaredbu. |
| `mv-mcp-center start` | Pokreće pristupnik u pozadini |
| `mv-mcp-center stop` | Zaustavlja pristupnik u pozadini |
| `mv-mcp-center restart` | Ponovo pokreće pristupnik u pozadini |
| `mv-mcp-center open` | Otvara upravljačku ploču |

## §2. Povezivanje klijenata

### 2.1 Zajednička adresa

U MCP klijentu koji podržava Streamable HTTP dodajte uslugu s adresom `http://127.0.0.1:3717/mcp`. Više klijenata može koristiti istu adresu. Svaki ima zasebnu sesiju, a veze s izvornim uslugama su zajedničke. U pregledniku otvorite korijensku putanju `/` za pristup upravljačkoj ploči.

### 2.2 Usmjeravanje, izravni i mješoviti način rada

Na upravljačkoj ploči otvorite Postavke (设置) i odaberite globalni način prikaza alata (全局工具暴露模式). U sljedećem primjeru dostupna je samo usluga `clock`.

| Način rada | Alati koje klijent izravno vidi |
| --- | --- |
| Usmjeravanje (通用路由) `router`, zadani način | `list_servers`, `list_tools`, `call_tool` |
| Izravni (原生平铺) `native` | Svi dostupni alati, ovdje `clock__now` i `clock__format` |
| Mješoviti (混合) `hybrid` | Tri alata za usmjeravanje i odabrani alati, npr. `clock__now` |

### 2.3 Odabir alata i promjena načina rada

U mješovitom načinu rada (混合) označite alate koje želite pozivati izravno. Ostale i dalje možete pozivati putem `call_tool`. Ako poništite odabir, prikazuju se samo tri alata za usmjeravanje.

Pristupnik pamti način rada i odabir alata i nakon ponovnog pokretanja. Promjene vrijede za sve klijente koji koriste `/mcp`, uključujući aktivne sesije. Ako se popis alata ne osvježi, ponovo povežite klijenta.

Ako želite da određeni klijent radi nezavisno od globalnih postavki, koristite jednu od sljedećih putanja.

- `/mcp/router` uvijek koristi usmjeravanje.
- `/mcp/hybrid/clock__now,clock__format` uvijek koristi mješoviti način rada. Puna imena alata za izravni prikaz odvojite zarezima.

## §3. Podešavanje i upravljanje uslugama

### 3.1 Registracija usluge

U datoteci `mv-mcp-center.local.json` pod `servers` unesite usluge kojima vjerujete. Relativne putanje polaze od direktorija konfiguracijske datoteke. Sačuvajte izmjene, na upravljačkoj ploči kliknite Registruj uslugu (注册服务), unesite ime nove usluge i kliknite Učitaj i registruj (读取并注册). Pri ponovnom pokretanju pristupnik čita sve unose. Praćenje konfiguracije je prema zadanim postavkama isključeno, pa nakon brisanja unosa morate ponovo pokrenuti pristupnik.

```json
{
  "servers": {
    "clock": {"command": "node", "args": ["examples/clock.js"]},
    "local": {"url": "http://127.0.0.1:8080/mcp"}
  }
}
```

Za `local` iz primjera morate osigurati vlastitu uslugu. Za stdio su podržani `command`, `args` i `cwd`. HTTP usluge pokrenite zasebno. Ne usmjeravajte `mv-mcp-center` na samog sebe i ne povezujte dva pristupnika s istim alatima za upis podataka u istu radnu sesiju.

### 3.2 Ponovno učitavanje jedne usluge

Kada kliknete Ponovo učitaj (重载), pristupnik uspostavlja novu vezu, čita definicije alata sa svih stranica i provjerava koji su alati dodani, uklonjeni ili izmijenjeni. Na novu vezu prelazi tek nakon uspješne provjere. Pozivi koji su u toku završavaju na staroj vezi. Ako provjera ne uspije, stara veza ostaje aktivna. Klijenti mogu primiti obavijest `notifications/tools/list_changed`. Klijente koji pamte stare parametre možda ćete morati ponovo povezati.

Koristite ovu mogućnost samo za usluge koje dopuštaju istovremeno pokretanje više instanci. Usluge koje zahtijevaju isključiv pristup portu, uređaju ili bazi podataka možda neće moći pokrenuti drugu instancu. Za HTTP usluge pristupnik samo obnavlja vezu i ponovo otkriva alate bez ponovnog pokretanja vanjskog procesa. Pristupnik ne ponavlja automatski operacije upisa.

### 3.3 Praćenje konfiguracije i oporavak procesa

[Primjer konfiguracije](../../mv-mcp-center.example.json) prikazuje sljedeće mogućnosti.

- Prije pokretanja postavite `watchConfig` na `true` na najvišem nivou konfiguracije. Kad sačuvate izmjene, pristupnik automatski dodaje, zamjenjuje ili uklanja usluge. Ako ne uspije pročitati konfiguraciju, nastavlja koristiti prethodnu. Ako zamjena jedne usluge ne uspije, njena stara veza ostaje aktivna, a ostale usluge mogu se ažurirati. Ovu mogućnost uključite samo za pouzdane konfiguracije jer se izmijenjena naredba za pokretanje izvršava na vašem računaru.
- Opcija `restartOnExit` za stdio usluge zadano je isključena. Za `clock` je u primjeru izričito uključena. Ako se povezani proces neočekivano zaustavi, pristupnik ga pokušava ponovo pokrenuti najviše `maxRestarts` puta. Prije prvog pokušaja čeka `restartDelay` milisekundi. Nakon uzastopnih neuspjeha čekanje se produžava. Pristupnik ne ponavlja automatski prekinute pozive alata.

### 3.4 Filtriranje po oznakama

Oznake usluga (`tags`) koristite zajedno s postavkama `presets` na najvišem nivou konfiguracije. U primjeru `/mcp/router?preset=demo` dopušta prikaz i pozivanje samo onih usluga koje imaju obje oznake, `local` i `readonly`. Isti parametar podržavaju izravni i mješoviti način rada. Klijenti mogu pristupiti i adresi bez filtra, pa oznake ne služe za kontrolu pristupa.

## §4. Otkrivanje i pozivanje alata

### 4.1 Alati za usmjeravanje

U načinu rada s usmjeravanjem ili u mješovitom načinu rada slijedite ove korake.

1. Pozovite `list_servers` s argumentom `{}` za imena usluga, njihovu dostupnost i broj alata.
2. Pozovite `list_tools` s argumentom `{"server_name":"clock"}` za definicije svih vidljivih alata te usluge.
3. Pozovite `call_tool` s vrijednošću `server_service` iz prethodnog koraka i odgovarajućim argumentima.

### 4.2 Pretraga, sažeci i podjela na stranice

Za kratak pregled dostupnih alata proslijedite sljedeće argumente alatu `list_tools`.

```json
{"server_name":"clock","summary":true,"limit":1}
```

Usluga iz primjera ima dva alata. Prva stranica sadrži jednu stavku, a vrijednost `totalTools` je 2. Ako je `hasMore` jednak `true`, zadržite iste argumente i u sljedećem pozivu proslijedite vrijednost `nextCursor` kao `cursor`. Ako dobijete `INVALID_CURSOR`, izostavite `cursor` i počnite ponovo od prve stranice. Veličina stranice `limit` mora biti cijeli broj od 1 do 5000 i obavezna je uz `cursor`.

| Šta tražite | Argumenti uz `server_name` |
| --- | --- |
| Ime ili opis sadrži `iso`, bez obzira na velika i mala slova | `"keyword":"iso"` |
| Ime ili opis počinje sa `for` | `"keyword":"for*","glob":true` |
| Samo imena i broj obaveznih i neobaveznih argumenata | `"summary":true` |
| Potpuna definicija parametara za `format` | `"keyword":"format"`, izostavite `summary` |

Uzorak sa zamjenskim znakovima mora odgovarati cijelom imenu ili opisu. Nakon uklanjanja početnih i završnih razmaka mora imati od 1 do 256 kodnih jedinica UTF-16. Znak `*` odgovara proizvoljnom broju znakova, a `?` jednom znaku. U sažetku `requiredArgs` i `optionalArgs` broje samo polja na najvišem nivou. Ove opcije vrijede samo za `list_tools`. Izvorni poziv `tools/list` ostaje nepromijenjen.

### 4.3 Primjeri poziva alata

Proslijedite sljedeće argumente alatu `call_tool` da biste dobili trenutno vrijeme u UTC-u.

```json
{"server_name":"clock","server_service":"now","params":{}}
```

Za pretvaranje vremena u lokalno vrijeme u Šangaju pozovite alat `format` iste usluge.

```json
{
  "server_name": "clock",
  "server_service": "format",
  "params": {"iso": "2026-01-01T00:00:00Z", "timeZone": "Asia/Shanghai"}
}
```

U polje `server_service` upišite izvorno ime alata `format`. U izravnom načinu rada ili ako ste označili taj alat u mješovitom načinu rada, možete izravno pozvati `clock__format` i proslijediti samo sadržaj polja `params` iz primjera.

## §5. Ograničenja i sigurnost

Pristupnik sluša samo na lokalnoj povratnoj adresi. Nema korisničkih računa, autorizacije po aplikaciji ni pohrane tajnih ključeva. Drugi programi na istom računaru mogu pozivati alate, čitati definicije i zatražiti ponovno učitavanje. Nemojte prosljeđivati port. Zasad nemojte povezivati privatne baze podataka ni alate čiji se upisi ne mogu poništiti i nemojte koristiti pristupne podatke za produkciju. Klijenti dijele veze s izvornim uslugama i nema izolacije među korisnicima. Podređeni stdio procesi prema zadanim postavkama nasljeđuju samo varijable okruženja koje SDK dopušta.

Puno ime alata sastoji se od imena usluge, dvije donje crte i imena alata. Ukupno može imati najviše 64 znaka. Prije prelaska provjerite postojeća imena u 1MCP-u i upute za AI u projektu. Sesije se ne čuvaju trajno, a veze s HTTP uslugama ne obnavljaju se automatski.

## §6. Struktura projekta i testiranje

- `src/main.js` pokreće i zaustavlja pristupnik. `src/cli.js` pruža naredbe za upravljanje pozadinskim procesom na Windowsu.
- `src/catalog.js` upravlja vezama s uslugama, imenovanjem alata, prosljeđivanjem poziva i ponovnim učitavanjem.
- `src/gateway.js` upravlja HTTP sesijama i zahtjevima upravljačke ploče.
- `src/router.js` obrađuje pristupne putanje, otkriva alate, provjerava argumente i usmjerava pozive.
- `frontend/` sadrži upravljačku ploču izrađenu u Vueu. Ako nedostaju datoteke izgradnje, pristupnik koristi ploču iz direktorija `public/`.
- `test/gateway.test.js` provjerava istovremeni rad dvaju klijenata, povratak na prethodno stanje nakon greške, izmjene definicija, HTTP usluge i ograničenja zahtjeva iz drugih izvora.

Pokrenite `pnpm test` u korijenskom direktoriju projekta. Nakon izmjena upravljačke ploče u Vueu pokrenite `pnpm run build` i ponovo pokrenite pristupnik. Za ažuriranje pozadinske instalacije ponovite postupak instalacije.

## §7. Daljnji planovi

[Plan razvoja](../../ROADMAP.md) obuhvata autorizaciju, oporavak sesija, podršku za resurse i predloške upita, migraciju konfiguracije i planove za objavljivanje novih verzija.

## §8. Zahvale

NBDatsuya je integrisao i prilagodio alate. Hvala autorima i saradnicima sljedećih projekata.

- [1MCP](https://github.com/1mcp-app/agent) pruža i implementacije pretrage alata, brojanja argumenata i podjele popisa na stranice koje koristi `list_tools`. Kontekst autorizacije putem OAuth-a i dijagnostika grešaka zasad su prošli samo zasebne testove i još nisu uključeni u pristupnik.
- [MCP Router](https://github.com/mcp-router/mcp-router) poslužio je kao uzor pri organizaciji funkcija i oblikovanju interakcija na upravljačkoj ploči. [Licenca za MCP Router](https://github.com/mcp-router/mcp-router/blob/main/LICENSE.md)
- [shadcn-vue](https://github.com/unovue/shadcn-vue) pruža komponente Button, ScrollArea i ScrollBar koje koristi upravljačka ploča. [Licenca MIT](https://github.com/unovue/shadcn-vue/blob/dev/LICENSE)

## §9. Licenca

Za integracijski kod projekta vrijede uslovi licence MITNC-1.0 iz datoteke [LICENSE](../../LICENSE). Preuzeti kod i drugi materijali zadržavaju izvorne licence. Dodatna ograničenja licence MITNC-1.0 na njih se ne primjenjuju.

- Za preneseni i prilagođeni kod projekta 1MCP te testni kod naveden u [popisu izvora](../../vendor/1mcp/ORIGIN.md) vrijedi [licenca Apache-2.0](../../vendor/1mcp/LICENSE).
- Za preuzeti kod komponenti shadcn-vue vrijedi [licenca MIT](../../LICENSE).
- The Inter Project Authors objavili su font Inter pod [licencom SIL Open Font License 1.1](../../frontend/public/fonts/Inter-LICENSE.txt).
