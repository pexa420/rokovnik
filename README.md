# Rokovnik

Planer ispita i kolokvijuma. Samo ukucaš rečenicu, npr. „29. decembar kolokvijum iz Algebre u 10h sala 102", a Rokovnik sam razume datum, predmet, vrstu, vreme i salu.

*A Windows exam planner with a Serbian natural-language quick entry, calendar, countdowns, desktop card and reminders. UI in Serbian.*

![Rokovnik, kalendar sa obavezama](slike/kalendar.png)

## Šta zna

- **Brzi unos na srpskom**: „sutra test iz Engleskog", „20. januar usmeni iz Matematike u 9h"... Pre upisivanja pokaže šta je razumeo i koliko je dana ostalo.
- **Kalendar** po mesecima i pregled celog **semestra**, a sa strane lista obaveza po mesecima sa brojem dana do svake.
- **Vrste obaveza**: ispit, kolokvijum, test, usmeni, domaći, projekat, vežbe, prijava, ostalo. Uz **ispitne rokove**.
- **Gradivo**: lista tema za svaku obavezu, koje štikliraš dok učiš.
- **Ocene**: poeni, ocene i prosek.
- **Srpski praznici** su u kalendaru, a gusto zauzete nedelje se vide.
- **Deljenje**: kopiraš listu obaveza i pošalješ je društvu (npr. na Discord), a oni je zalepe u svoj Rokovnik.
- **Podsetnici**: Windows obaveštenje 7, 3 i 1 dan ranije i mala kartica na desktopu sa sledećom obavezom. Ovo je opciono i uključuje se u programu.
- Sve se čuva u `Dokumenti\Rokovnik\rokovnik.json`, uz rezervnu kopiju.

![Brzi unos](slike/unos.png)

## Instalacija

**Najlakše:** preuzmi `Rokovnik.zip` sa stranice [Releases](../../releases), raspakuj ga u neku fasciklu (npr. Dokumenti) i pokreni `Rokovnik.exe`.

> Windows može da prikaže „Windows protected your PC" jer program nije digitalno potpisan. Klikni **More info → Run anyway**.

**Iz izvornog koda** (kompajler je već u Windowsu):

```powershell
git clone https://github.com/pexa420/rokovnik.git
cd rokovnik
powershell -ExecutionPolicy Bypass -File napravi.ps1
```

Program ide u `%LOCALAPPDATA%\Programs\Rokovnik`, sa prečicom na Desktopu i u Start meniju.

**Treba ti:** Windows 10 ili 11 (64-bit) i WebView2 Runtime (već je u Windowsu 11).

## Kako je napravljen

- `host/Rokovnik.cs`: C# program (WinForms + WebView2), kompajlira ga `csc.exe` koji dolazi sa Windowsom. Isti exe pokrenut sa `/tiho` je pozadinski deo koji crta karticu na desktopu i šalje podsetnike, bez WebView2, pa troši malo memorije.
- `app/js/parse.js`: parser srpskih rečenica (datumi, padeži, vreme, sala), čist i pokriven testovima.
- `app/`: izgled u čistom JavaScriptu, bez frameworka i bez build koraka.
- Testovi: `node --test test/logic.test.mjs` i `node test/e2e.mjs` (vozi pravi Edge mišem i tastaturom).

## Licenca

MIT, vidi [LICENSE](LICENSE). Fajlovi u `host/lib` su Microsoftovi WebView2 SDK DLL-ovi (NuGet paket `Microsoft.Web.WebView2`) i važi za njih Microsoftova licenca tog paketa.
