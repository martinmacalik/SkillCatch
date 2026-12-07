# 24 – Teach: XP, připomínky termínů a přehled třídy

Navazuje na [21 – úkoly a odevzdání](21-teach-ukoly-odevzdani.md) a [23 – knihovna materiálů](23-teach-knihovna-materialu.md). Hlavně **nové** věci:

- naplánované úlohy v databázi (`pg_cron`)
- „jen jednou“ pomocí primárního klíče a `INSERT … ON CONFLICT DO NOTHING RETURNING`
- smyčka `FOR r IN INSERT … RETURNING` v plpgsql
- tabulka s RLS, ale bez policy, jako „interní“ tabulka
- matice (pivot) poskládaná na klientu z řádků

Návrh: [spec §7 a §11](../superpowers/specs/2026-11-27-teach-classroom-design.md)

## 1. Co bylo uděláno

```
STRÁNKA TŘÍDY: [Assignments] [Overview] [Students] [Materials]

Overview          Akordy        Rytmus        Píseň
                  Po 1. 12.     St 3. 12.     No due date
Petr Novák       [ Done   ]    [ Review ]    [   –    ]
Jana Malá        [Returned]    [ – late ]       ·          ← · = úkol jí nebyl zadán
                     └ klik → detail úkolu otevřený rovnou na vlákně tohoto žáka

NOTIFIKACE (žák)
  ⏰ Rytmus is due St 3. 12. 18:00. Don’t forget to hand it in.
  ✅ Akordy was marked done. +25 XP
```

- **XP:** když učitel úkol označí jako hotový, žák dostane 25 XP.
- **Připomínka:** každou celou hodinu databáze sama zkontroluje úkoly, kterým termín končí do 24 hodin. Žák, který neodevzdal (nebo má úkol vrácený), dostane notifikaci. Na každý termín jen jednou.
- **Overview:** tabulka žáci × úkoly s barvou stavu. Barvy jsou stejné jako v detailu úkolu, takže červená znamená, že čeká na tebe.

## 2. Soubory

| Soubor | Co dělá |
|---|---|
| [20261130001_teach_extras.sql](../../supabase/migrations/20261130001_teach_extras.sql) | `review_submission` s XP, `teach_due_reminders` + `teach_send_due_reminders()` + cron, `class_gradebook` |
| [teach/class/ClassGradebook.tsx](../../apps/web/src/components/teach/class/ClassGradebook.tsx) | tabulka Overview |
| [pages/TeachClassPage.tsx](../../apps/web/src/pages/TeachClassPage.tsx) | nová záložka |
| [NotificationsBell.tsx](../../apps/web/src/components/notifications/NotificationsBell.tsx) | `assignment_due_soon` a „+25 XP“ |

## 3. `pg_cron`: úloha, kterou spouští databáze

Do teď se v aplikaci všechno dělo, **protože někdo klikl**. Připomínka termínu ale musí přijít, i když nikdo nic nedělá. Možnosti:

| Kde | Výhoda | Nevýhoda |
|---|---|---|
| prohlížeč | nic nového | běží jen, když má někdo otevřenou stránku |
| Edge Function + externí plánovač | libovolný kód | další služba, tajné klíče |
| **`pg_cron`** ✅ | běží přímo v Postgresu, SQL už máme | jen SQL |

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('teach-due-reminders', '0 * * * *', 'SELECT public.teach_send_due_reminders()');
```

- `'0 * * * *'` je cron zápis: minuta 0, každá hodina, každý den. Pole jsou `minuta hodina den měsíc den_v_týdnu`.
- Úloha má **jméno**. Když `cron.schedule` zavoláš znovu se stejným jménem, úlohu přepíše, takže migraci jde pustit víckrát.
- Běží jako `postgres`, takže `auth.uid()` je **NULL**. Funkce proto nic nečte z přihlášeného uživatele a `EXECUTE` je odebraný všem rolím, které používá web.
- Kontrola v Supabase: `SELECT * FROM cron.job;` a historie běhů v `cron.job_run_details`.

## 4. „Jen jednou“ přes primární klíč

Úloha běží každou hodinu a termín je v okně 24 h, takže stejného žáka „najde“ až 24×. Notifikaci ale chceme jednou.

```sql
FOR r IN
  INSERT INTO teach_due_reminders (assignment_id, student_id, due_at)
  SELECT … kdo má termín do 24 h a neodevzdal …
  ON CONFLICT DO NOTHING          -- už jsme ho upozornili → řádek se přeskočí
  RETURNING assignment_id, student_id, due_at   -- vrátí JEN opravdu vložené řádky
LOOP
  PERFORM _teach_notify(…);       -- notifikace jen pro nové
END LOOP;
```

- Rozhoduje o tom **databáze** (unikátní klíč), ne dotaz typu `IF NOT EXISTS`. Kdyby se dva běhy překryly, `IF NOT EXISTS` by v obou prošlo, kdežto klíč pustí jen jeden.
- V klíči je i `due_at`. Když učitel termín posune, vznikne nový klíč a žák dostane připomínku znovu, což dává smysl.
- Stejný vzor už používá XP (`xp_transactions_once_idx` v [poznámce o XP](../../supabase/migrations/20261106001_xp_once_per_reference.sql)). Proto `award_xp(..., 'assignment_done', submission_id)` stačí zavolat a víc se nehlídá.

**Proč smyčka a ne jeden `SELECT`?** První verze dělala `SELECT count(*) FROM (SELECT _teach_notify(…) …)`. Postgres ale smí výraz ve sloupci, který nikdo nečte, vynechat, a notifikace by se tiše neposlaly. `PERFORM` ve smyčce se provede vždy.

## 5. Tabulka s RLS a bez policy

```sql
ALTER TABLE teach_due_reminders ENABLE ROW LEVEL SECURITY;  -- a žádná CREATE POLICY
```

RLS bez policy znamená, že web (role `anon` a `authenticated`) nevidí ani nezapíše **nic**. Do tabulky píše jen funkce `SECURITY DEFINER`, protože ta běží jako vlastník a RLS obchází. Hodí se to na pomocné tabulky, které klient nemá potřebovat.

## 6. Matice z řádků (Overview)

SQL vrací plochý seznam buněk `(assignment_id, student_id, state, late)`. Klient z něj udělá mapu:

```ts
new Map(rows.map(c => [`${c.assignment_id}:${c.student_id}`, c]))
// buňka v tabulce: cells.get(`${a.id}:${s.student_id}`)  → undefined = úkol nebyl zadán
```

- Řádky tabulky (žáci) a sloupce (úkoly) už stránka má z jiných dotazů, takže RPC vrací jen to, co chybí, totiž stavy.
- Chybějící klíč má svůj význam: úkol pro vybrané žáky, mezi kterými tenhle žák není.
- „Late“ se počítá **stejně** jako v `assignment_progress`: rozhoduje první odevzdání a nováček, který přibyl po termínu, není „pozdě“. Když se pravidlo jednou změní, musí se změnit na obou místech.
- Sloupec se jménem je `sticky left-0`, takže při scrollování do strany zůstane vidět.

## 7. Jak to vyzkoušet

1. Spusť migraci `20261130001_teach_extras.sql` v SQL editoru Supabase. Zapne i `pg_cron`. Kdyby to hlásilo chybu oprávnění, zapni pg_cron v Database → Extensions a pusť migraci znovu.
2. `SELECT * FROM cron.job;` → je tam `teach-due-reminders`.
3. Dej úkolu termín za pár hodin a pusť `SELECT public.teach_send_due_reminders();`. Vrátí počet poslaných připomínek. Druhé spuštění vrátí 0.
4. Označ odevzdání jako Done → žák má v notifikaci „+25 XP“ a v hlavičce o 25 XP víc.
5. Třída → **Overview** → klik na buňku otevře vlákno žáka. Po ohodnocení se barva buňky změní.
