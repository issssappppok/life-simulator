# Life Simulator

An open-ended, deeply interconnected life simulation for **macOS and Windows** (and Linux).
Be born, grow up, study, work, fall in love, raise a family, build wealth or go broke, grow old — and
continue the story as your children.

![Title screen](docs/screenshots/title.png)

| Character creation | Career | World |
|---|---|---|
| ![](docs/screenshots/character-creator.png) | ![](docs/screenshots/career.png) | ![](docs/screenshots/world-map.png) |

## What's in the game

| System | Highlights |
|---|---|
| **Life & time** | Real calendar and clock, birth → old age through 8 life stages. Pause, 4 speeds, advance a day/week/month/year. Time stops automatically for every decision. |
| **Character** | Name, gender, orientation, date of birth, nationality, birthplace, skin/hair/eyes/height, Big-Five personality, 5 talents, 24 strengths & weaknesses, interests. Procedural portrait that ages, greys and reflects mood. |
| **Lifestyle** | Daily habits (sleep, diet, exercise, study, social life, hobby, work effort, smoking, drinking, spending, commute) drive health, weight, skills, grades, performance, stress and happiness every day. A 168-hour weekly time budget. |
| **Education** | Kindergarten → primary → middle → high school (tracks, clubs, exams, held back, graduation), admissions test, university/college applications with acceptance odds & scholarships, tuition and student loans, master's & PhD, dropping out, 28 courses/certifications (bootcamps, police academy, pilot training, GED…). |
| **Careers** | **84 career paths / 341 occupations** with education, degree, certificate, experience, skill and fitness requirements; monthly job market per city; applications → interviews → offers → negotiation (salary, holiday, remote); performance, reviews, raises, promotions, layoffs, firing, retirement & pensions; fame careers (musician, actor, writer, influencer), athletes, elected politics. |
| **Business** | 12 business types with a monthly P&L: staff, marketing, pricing, owner hours & salary, reputation, cash crunches, lawsuits, competitors, acquisition offers, selling or closing. |
| **Money** | Real progressive tax schedules for 26 countries, social contributions, monthly bills (rent, utilities, groceries, insurance, transport, subscriptions, childcare…), statements, savings interest, retirement account with employer match, credit cards, credit score, loans & mortgages with approval rules, overdrafts → collections, bankruptcy, a 15-security stock market with dividends and capital-gains tax. |
| **Relationships** | Every NPC has personality, background, job, interests, goals, opinions and memories of you. 35 interactions; friendships fade without contact; dating → exclusivity → moving in → engagement (prenups) → wedding → divorce with asset splits and custody. |
| **Family** | Family tree to grandchildren, pregnancy, births (you name the baby), childcare choices, parenting style/time/budget shaping children's grades and bond, adoption, IVF, traditions, ageing parents & elder care, inheritance, a will. |
| **Legacy** | When you die you get an obituary, and can continue as a child or grandchild who inherits according to your will. Dynasty score across generations. |
| **NPC AI** | NPCs live whether you interact or not: study, get jobs, promotions and lay-offs, date, marry, divorce, have children, move cities, age, fall ill and die — and invite you, ask for help, or confront you. A "right now" routine shows what everyone is doing. |
| **Housing** | Rent or buy (mortgages, closing costs), neighbourhoods with prices/commute/safety, renovations, furniture tiers & home comfort, landlording & tenants, building on land, a moving property market. |
| **Vehicles** | 18 models (bikes to supercars), new & used, loans, fuel, insurance, maintenance, upgrades, depreciation, accidents, breakdowns, licence and police stops. Commute mode choice. |
| **Health** | Health, fitness, weight/BMI, stress, 16 conditions (cold → cancer, depression, burnout, dementia) with onset driven by age & habits, silent diseases caught by check-ups, treatment costs by healthcare system, addiction, Gompertz mortality. |
| **World** | 26 countries, 78 cities/towns/villages on an interactive world map; distinct costs, wages, property prices, taxes, healthcare, culture; travel/holidays; relocation with immigration rules (citizenship, EU free movement, work/student/spouse/investor visas, naturalisation). |
| **Events** | **102 event types** (48 random, weighted by your circumstances; the rest raised by the systems). Every choice runs real code; the resulting changes (money, health, happiness, stress, bonds, career) are shown after you decide. |
| **Game modes** | Normal Life, Sandbox (start age, money, city, education), Legacy (dynasty play), Realistic (harsher economy and lenders). |
| **Saves** | Multiple slots, manual save / save-as, autosave (monthly + on window close), load, delete, 5 rotating backups per slot with restore. |

## Running and building

Requirements: Node.js 20+ (22 recommended).

```bash
npm install
```

```bash
npm run dev          # desktop app with hot reload
```

```bash
npm test             # engine tests incl. full simulated lifetimes
```

```bash
npm run dist:mac     # → release/*.dmg (+ .zip), arm64 & x64 — run on macOS
```

```bash
npm run dist:win     # → release/*.exe (NSIS installer + portable) — run on Windows
```

`npm run dist:linux` builds an AppImage. `npm run dev:web` runs the UI in a browser (saves go to `localStorage`).

**CI:** `.github/workflows/build.yml` builds the macOS `.dmg`, the Windows installer and the Linux AppImage on native runners
(manually, or when you push a `v*` tag, which also creates a GitHub Release). Builds are unsigned unless you add signing
certificates: on macOS right-click the app → *Open* the first time; on Windows choose *More info → Run anyway*.

## Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Pause / resume |
| 1–4 | Game speed |
| D / W / M / Y | Advance a day / week / month / year |
| Ctrl/⌘ + S, Ctrl/⌘ + O | Save, Load |
| G then a letter | Go to a page (L life, C character, F family, R relationships, J career, E education, $ finances, P properties, V vehicles, W world, A activities) |
| 1–9 in a decision | Pick a choice |
| ? | All shortcuts |

The native menus (File, Game, Go, View, Window, Help) mirror these with Ctrl/⌘ accelerators.

## Architecture

```
electron/          Main process: window, native menus, IPC, crash-safe SaveManager
src/engine/        Pure TypeScript simulation (no UI dependencies)
  data/            Countries & cities, tax tables, names, careers, education, assets, health
  systems/         finance, career, education, health, happiness, relationships, family,
                   npc (AI), housing, vehicles, business, economy, world, legacy, activities…
  events/          Event engine + definitions (system, family, life, misc)
  game.ts          newGame() and the daily/weekly/monthly/yearly tick
src/ui/            React app: screens, pages, components, game loop, saves
tests/             Vitest suite (systems + whole-lifetime simulations)
```

* **One connected model.** Systems read and write the same `GameState`. Happiness and stress are not free numbers —
  they drift toward targets computed from health, money, relationships, work, home, free time and recent events,
  and the Character page shows the exact breakdown.
* **Deterministic.** A seeded RNG lives inside the state, so a save reproduces the same future.
* **Money** is stored as USD-equivalent and always displayed in the local currency of where you live; prices follow a
  simulated price index (inflation) anchored to 2026.
* **Persistence (why not SQLite):** the whole state is one object graph that must live in memory for simulation anyway.
  Saves are gzip-compressed JSON written atomically (temp file → fsync → rename), plus a small metadata file per slot
  and 5 rotating backups. This avoids native modules that would need rebuilding per Electron ABI, OS and CPU architecture.
* **Security:** context isolation, sandboxed renderer, no Node in the renderer, strict CSP, a minimal typed preload bridge.

## Save files

| OS | Location |
|---|---|
| macOS | `~/Library/Application Support/Life Simulator/saves` |
| Windows | `%APPDATA%\Life Simulator\saves` |
| Linux | `~/.config/Life Simulator/saves` |

## Tests

`npm test` runs unit tests for taxes, loans, job applications, monthly finances, property purchase, romance and
activities, plus complete simulated lifetimes in four countries and modes driven by a random-choice auto-player. These
check for invalid numbers, crashes, JSON save round-trips, save size and performance (a full life simulates in about
1–2 seconds).
