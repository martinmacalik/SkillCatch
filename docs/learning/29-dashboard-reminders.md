# 29 – Dashboard: Reminders

Navazuje na [21 – úkoly a odevzdání](21-teach-ukoly-odevzdani.md) a [23 – knihovna materiálů](23-teach-knihovna-materialu.md). Hlavně **nové** věci:

- `date` + `time` místo `timestamptz`: kdy čas **nechceme** přepočítávat mezi zónami
- jedna funkce, která skládá různé druhy položek přes `UNION ALL`
- odškrtnutí s krátkým „undo“ oknem
- jeden hook pro dvě místa (dashboard a Learn)

## 1. Co bylo uděláno

```
DASHBOARD → Reminders                     [+]     LEARN → Kytara (pravý panel)
📋 2 submissions to review · Kytara         →     Reminders                 [+]
👤 1 student wants to join · Piano          →     ☐ Procvičit akordy  pá 17:00
🎓 Esej o rytmu · Due tomorrow 18:00 · Kytara     ☐ Naladit kytaru
☐ Procvičit akordy   Fri 12 Dec 17:00  [Kytara]
☐ Koupit lezečky                       ✎ 🗑
```

- **Vlastní připomínky:** text, volitelný den, volitelný čas (jen když je den) a volitelný skill. Upozornění nechodí, datum slouží jen k řazení a k červenému „po termínu“.
- **Napojení na skill:** štítek skillu vede na jeho Learn stránku. Na Learn stránce v pravém panelu jsou připomínky k tomu skillu a nové se tam ke skillu napojí samy.
- **Automatické položky** (bez zaškrtávátka, zmizí samy):
  - student: úkol od učitele s termínem, který ještě neodevzdal nebo mu ho vrátili (prošvihnutý max. 30 dní, budoucí max. 14 dní dopředu)
  - učitel: počet odevzdání ke kontrole a počet žádostí o přijetí, vždy po třídách
- **Pořadí:** nahoře věci pro učitele (čekají na tebe teď), pak všechno s datem od nejbližšího (úkoly i vlastní připomínky dohromady), nakonec připomínky bez data.
- Streak a dlouho neotevřené skilly záměrně **ne**: při 50 skillech by kartu zahltily.

## 2. Soubory

| Soubor | Co dělá |
|---|---|
| [20261210001_reminders.sql](../../supabase/migrations/20261210001_reminders.sql) | tabulka `user_reminders` (RLS jen vlastník) a funkce `my_dashboard_tasks()` |
| [lib/reminders-queries.ts](../../apps/web/src/lib/reminders-queries.ts) | dotazy, řazení, „po termínu“, formát data |
| [reminders/useReminders.ts](../../apps/web/src/components/reminders/useReminders.ts) | stav vlastních připomínek (přidat, upravit, odškrtnout, smazat) |
| [reminders/RemindersCard.tsx](../../apps/web/src/components/reminders/RemindersCard.tsx) | karta na dashboardu |
| [reminders/SkillRemindersWidget.tsx](../../apps/web/src/components/reminders/SkillRemindersWidget.tsx) | widget na Learn stránce |
| `ReminderForm.tsx`, `ReminderRow.tsx` | formulář a řádek, sdílené oběma místy |
| `time-tracker/SkillFilterCombobox.tsx` | nový prop `emptyLabel` („No skill“ místo „All skills“), aby šel použít i jako výběr skillu |

## 3. Proč `date` + `time`, a ne `timestamptz`

Úkol od učitele má `due_at timestamptz`, což je **okamžik**: „odevzdat do 18:00 pražského času“ platí stejně pro každého, i pro studenta v Londýně (tomu se ukáže 17:00).

Vlastní připomínka „v pátek 17:00“ je ale **čas na mých hodinách**. Kdyby se uložila jako okamžik a já odjel do jiné zóny, posunula by se. Proto:

```sql
due_date date,   -- 2026-12-12
due_time time,   -- 17:00, jen když je den
CHECK (due_time IS NULL OR due_date IS NOT NULL)
```

Prohlížeč to porovnává s místním časem (`new Date(y, m - 1, d, hh, mm)`), takže „po termínu“ odpovídá tomu, co uživatel vidí na hodinách.

Řazení na kartě míchá obojí. Okamžik úkolu se proto převede na stejný tvar `YYYY-MM-DDTHH:MM` v místním čase (`localIso`) a pak se jen porovnávají řetězce.

## 4. Jedna funkce, tři druhy položek

`my_dashboard_tasks()` vrací **jednu tabulku**, ve které má každý řádek `kind`:

```sql
SELECT 'assignment', a.id, a.title, … , NULL::int  FROM …   -- úkoly studenta
UNION ALL
SELECT 'to_review', NULL, NULL, …, count(*)::int  FROM … GROUP BY třída
UNION ALL
SELECT 'requests',  NULL, NULL, …, count(*)::int  FROM … GROUP BY třída
```

- `UNION ALL` slepí výsledky pod sebe. Musí mít **stejné sloupce ve stejném pořadí a typech**, proto ta `NULL`. Kde druh sloupec nepotřebuje, dostane prázdnou hodnotu. `NULL::int` v první části říká, jakého typu je sloupec `count`.
- `ALL` = bez odstraňování duplicit. Žádné tu nejsou a Postgres nemusí nic porovnávat.
- V TypeScriptu tomu odpovídá **diskriminovaný union**: podle `kind` TypeScript ví, které sloupce jsou vyplněné:

```ts
type DashboardTask =
  | { kind: 'assignment'; ref_id: string; title: string; due_at: string; … }
  | { kind: 'to_review' | 'requests'; count: number; … }
```

Funkce je `SECURITY DEFINER`, protože čte cizí řádky (odevzdání studentů, žádosti). Vždy ale filtruje přes `auth.uid()`, takže vrátí jen to, co se týká volajícího. Úkoly studenta hledá jen u učitelů, se kterými má **aktivní** vazbu (`teacher_students.status = 'active'`). U úkolu „vybraným studentům“ navíc musí být mezi vybranými.

## 5. Odškrtnutí s „undo“

```ts
toggleDone(r) → done_at = teď  (hned v DB)
             → řádek zůstane 1,5 s přeškrtnutý
             → pak zmizí ze seznamu
klik znovu během 1,5 s → done_at = null, časovač se zruší
```

Zápis do databáze jde **hned**, takže zavřená stránka nic neztratí. Časovač řeší jen to, kdy řádek zmizí z obrazovky. Kdyby zápis selhal, stav se vrátí zpátky a ukáže se chyba.

## 6. Jeden hook, dvě místa

`useReminders(skillNodeId?)` drží seznam a akce. Dashboard ho volá bez skillu (všechny připomínky), Learn stránka se skillem (`.eq('skill_node_id', …)`). Widget na Learn se montuje s `key={skillNodeId}`: při přepnutí skillu React vytvoří novou instanci a hook začne načítat od nuly, bez zbytků předchozího skillu.

## 7. Jak si to vyzkoušet

1. Spusť migraci `20261210001_reminders.sql`.
2. Dashboard → Reminders → **+** → „Procvičit akordy“, pátek 17:00, skill Kytara → Add.
3. Přidej i připomínku bez data. Je až na konci.
4. Dej připomínku na včerejšek: datum je červené.
5. Odškrtni ji a do 1,5 s klikni znovu. Vrátí se.
6. Otevři Learn → Kytara: v pravém panelu je tvoje připomínka. Přidej tam další, sama se napojí na Kytaru.
7. Jako student s učitelem: úkol s termínem do 14 dní se objeví s 🎓. Po odevzdání zmizí.
8. Jako učitel: po odevzdání studenta se objeví „1 submission to review“. Po kontrole zmizí.

## 8. Kontrolní otázky

1. Proč má úkol od učitele `timestamptz`, ale vlastní připomínka `date` + `time`?
2. Proč musí mít všechny části `UNION ALL` stejné sloupce a co tam dělá `NULL::int`?
3. Proč jsou automatické položky bez zaškrtávátka?
4. Proč se `done_at` ukládá hned, a ne až po 1,5 s?
5. K čemu je `key={skillNodeId}` u widgetu na Learn stránce?
