# 30 – Vyhledávač: chybějící RPC, „Create skill" na konec + plně naplněná rubikovka

## Co bylo rozbité

Globální vyhledávač (TopBar, Ctrl+K) při hledání „cube" ukazoval **jen** akci
„Create skill“, žádné moje skilly ani nové skilly.

**Příčina:** frontend volá RPC `global_search` (migrace
`20261125001_global_search.sql` z commitu „Smart Search“), ale ta migrace se
**nikdy nespustila v databázi**. Volání padalo na „function does not exist“
a `GlobalSearch.tsx` chybu tiše spolkl (`.catch(() => setServer({ data: {} }))`),
takže zbyly jen klientské výsledky – a mezi nimi vždy přítomná akce Create.

Je to stejný vzorec jako u Learning Progress (poznámka 26): **migrace v repu ≠
migrace v DB**. Supabase u tohohle projektu migrace nesleduje
(`list_migrations` je prázdné), takže je potřeba je spouštět ručně.

## Co se změnilo ve frontendu

`apps/web/src/components/search/GlobalSearch.tsx`

1. **Nová kategorie `create`** – „Create skill “…”“ už není mezi Actions, ale
   má vlastní sekci *Not what you need?*, která se přidá **až za všechny
   ostatní sekce** (i za pořadí podle stránky, kde se zrovna nacházíš).
2. Sekce se **neukáže**, když:
   - hledání ještě běží (aby neproblikla sama),
   - už existuje skill s přesně stejným názvem (v mých nebo nových skillech),
   - je zúžený rozsah na jinou kategorii než skilly (`@` lidé, `>` akce…).
3. Chyba RPC se loguje do konzole (`console.error('global_search failed', …)`),
   takže příště chybějící funkci uvidíš v DevTools hned.

## Plně naplněný skill: Rubik's Cube (3x3x3)

Seed `supabase/migrations/20261210002_seed_rubiks_cube.sql`, vzorem byl
Bouldering (jediný skill vyplněný přes UI). Skill má teď všechno, co aplikace
umí zobrazit:

| Tabulka | Kde se ukáže | Obsah |
|---|---|---|
| `skill_attribute_defs` | Add/Edit skill na profilu | 10 atributů: best single / ao5 / ao12 (s), metoda (enum), OLL x/57, PLL x/21, kostka, roky, WCA ID, počet soutěží |
| `skill_learning_pages` + `skill_learning_blocks` | Learn stránka | 21 bloků, všech 6 typů: heading, text, callout, checklist, flashcards, resource_list |
| `skill_levels` | Level Up | 7 levelů (First Solve → Elite) s kritérii |
| `skill_progress_items` | Progress | 102 položek ve 14 sekcích (Cross, F2L, OLL, PLL, Finger Tricks, Competition…) |

Zajímavosti v seedu:

- Skill se hledá **podle jména**, ne podle UUID – seed tak funguje i v jiné DB.
- Je **idempotentní a nedestruktivní**: když už skill má Learn stránku, levely
  nebo progress položky, nic neudělá. Nikdy tedy nepřepíše úpravy z aplikace.
- `jsonb_build_object('text', '…')` u textů s apostrofy, ručně psaný JSON jen
  tam, kde je potřeba pole (checklist, flashcards). Apostrof v SQL se zdvojuje
  (`R''` → `R'`).

## Nalezená nesrovnalost (neopraveno)

DB check `skill_attribute_defs_type_check` povoluje `multiselect` a `multi`,
ale UI (`AddSkillModal`, `EditSkillModal`) vykresluje výběr z více hodnot jen
pro `multi_select`. Atribut typu „vyber víc možností“ tedy teď nejde reálně
použít – proto ho rubikovka nemá. Oprava = sjednotit název typu na jednom místě.

## Jak spustit

V Supabase SQL Editoru spusť v tomto pořadí:

1. `supabase/migrations/20261125001_global_search.sql`
2. `supabase/migrations/20261210002_seed_rubiks_cube.sql`
