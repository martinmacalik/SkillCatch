# 26 – Learn page: tracker času na skillu + „Also learning“

Hlavně **nové** věci:

- jedna komponenta, dva režimy (`LearningTracker` s volitelným `skillId`)
- `SECURITY DEFINER` funkce jako bezpečná „díra“ v RLS
- `count(*) OVER ()` – celkový počet i s `LIMIT` v jednom dotazu
- reset stavu komponenty přes `key` místo `setState` v `useEffect`

## 1. Co bylo uděláno

```
┌─ pravý panel Learn ─────────┐
│ Navigation                  │
│ Teachers                    │
│ ┌─────────────────────────┐ │
│ │ Python                  │ │  ← LearningTracker jen pro tento skill
│ │     12 : 07             │ │
│ │ Minutes  Seconds        │ │
│ │ ▓▓▓▓▓▓▓░░░░░░░░    🔥   │ │
│ └─────────────────────────┘ │
│ Also learning           14  │
│ (A) Anna Nová    Learning   │
│ (P) Petr         Watchlist  │
│ (J) Jana K.      Dormant    │
│        Show 9 more          │
└─────────────────────────────┘
```

- Pod Teachers je **stejný widget jako na dashboardu**, ale ukazuje jen dnešní čas na skillu, jehož stránka je otevřená. Čas se počítá sám (`useActivityTracker`), na Learn page přibývá každou sekundu. Pruh = podíl skillu na dnešním čase v aplikaci.
- Pod ním **Also learning**: ostatní lidé, kteří mají skill ve sloupci *Learning*, *Watchlist* nebo *Dormant*. Pořadí: learning → watchlist → dormant, uvnitř podle posledního otevření. Zobrazí se 5, zbytek (max 20) po kliknutí. Klik na člověka otevře jeho profil.
- *Learned* lidé schválně chybí – widget je o lidech, kteří jsou ještě „na cestě“.

## 2. Jedna komponenta, dva režimy

`LearningTracker` dostal volitelný prop:

```tsx
export function LearningTracker({ skillId }: { skillId?: string } = {})
```

- bez `skillId` (dashboard): první slide = celá aplikace, pak slide pro každý dnešní skill
- se `skillId` (Learn): jen jeden slide. Šipky se neukážou, protože ty se kreslí až při `slides.length > 1`.

V režimu se `skillId` má widget i **světlý vzhled** (bílá karta, šedý rámeček, fialový pruh) jako ostatní widgety v panelu. Na dashboardu zůstává fialový gradient. Přepíná se jednou proměnnou `light = !!skillId`, kterou dostanou i podkomponenty `TrackerSlide` a `TimeUnit`.

`= {}` na konci znamená, že `<LearningTracker />` bez propů dál funguje. Druhou kopii komponenty jsme tedy nepsali.

## 3. Proč RPC a ne obyčejný `select`

Na `user_skills` je RLS „vidíš jen své řádky“ (`user_id = auth.uid()`). Dotaz z prohlížeče na cizí řádky by vrátil prázdno. Řešením je funkce `get_skill_peers` s `SECURITY DEFINER`: běží s právy vlastníka (obejde RLS), ale **sama** rozhoduje, co vydá:

- jen `visibility = 'public'`
- jen stavy watchlist / learning / dormant
- nikdy volajícího (`user_id <> auth.uid()`)
- jen jméno, avatar a stav, nic dalšího (třeba úroveň)
- `LIMIT` max 50, i kdyby klient poslal víc

`SET search_path = public` je u `SECURITY DEFINER` povinná hygiena: bez ní by si někdo mohl podstrčit vlastní tabulku se stejným jménem.

## 4. `count(*) OVER ()`

```sql
SELECT ..., count(*) OVER () AS total_count
...
LIMIT 20
```

Okenní funkce se spočítá **před** `LIMIT`, takže každý řádek nese celkový počet (třeba 14 nebo 230), i když jich přijde jen 20. Druhý dotaz na počet tak nepotřebujeme. Číslo vpravo nahoře je `peers[0].total_count`.

## 5. Reset přes `key`

Při přepnutí skillu by se měl seznam vyprázdnit a sbalit. První verze volala `setPeers(null)` v `useEffect` a ESLint (`react-hooks/set-state-in-effect`) ji odmítl: vznikal zbytečný render navíc. Místo toho:

```tsx
<SkillPeersWidget key={skillNodeId} skillNodeId={skillNodeId} />
```

Jiný `key` znamená, že React komponentu zahodí a vytvoří novou, s čistým stavem (`peers = null` → „Loading…“, `expanded = false`).

## 6. Soubory

- `supabase/migrations/20261208001_skill_peers.sql` – funkce `get_skill_peers`
- `apps/web/src/lib/learn-queries.ts` – `fetchSkillPeers`
- `apps/web/src/components/learn/SkillPeersWidget.tsx` – nový widget
- `apps/web/src/components/dashboard/LearningTracker.tsx` – režim pro jeden skill
- `apps/web/src/components/learn/LearnRightPanel.tsx` – oba widgety pod Teachers

## 7. Redesign bloků Callout a Flashcards

### Callout (Tip / Warning / Note)

Dřív: černý „pruh“ (`rounded-full bg-gray-800`) se žlutým textem, který k ostatním bílým kartám neseděl. Teď je to světlá tónovaná karta:

```
  [💡]  TIP
        Text tipu v tmavě šedé, dobře čitelný.
```

- ikona ve čtverečku + nadpis tónu, bez barevného proužku vlevo (působil jako šablona)
- Tip = jantarová, Warning = růžovo-červená, Note = fialová (barva aplikace)
- barvy jsou na **jednom místě** v `blocks/calloutTones.ts`. Používá je blok (zobrazení) i `CalloutEditor` (úprava), takže editor vypadá přesně jako výsledek. Dřív byly tóny zkopírované ve dvou souborech s komentářem „mirrors CalloutBlock“, a přesně taková kopie se časem rozjede.

### Flashcards – 3D otočení

```
 ┌ QUESTION ─────────┐         ┌ ANSWER ───────────┐
 │                   │  klik   │   (fialové pozadí)│
 │   Co je ltree?    │  ───▶   │  Typ pro stromové │
 │                   │  ⟲      │  cesty v Postgres │
 │ ⟲ Click to reveal │         │ ⟲ Click to see …  │
 └───────────────────┘         └───────────────────┘
        ‹    ● ━ ● ●  2 / 4    ›
```

Jak funguje otočení (Tailwind 4 to umí bez vlastního CSS):

- `perspective-[1200px]` na rodiči: bez perspektivy by rotace vypadala jako plochá „zúžení“, ne jako otočení karty
- `transform-3d` (= `transform-style: preserve-3d`) na kartě: děti zůstanou ve 3D prostoru
- obě strany mají `backface-hidden`: odvrácená strana se nekreslí
- zadní strana je předem otočená `rotate-x-180`. Když se otočí celá karta o 180°, dostane se dopředu.
- otáčí se kolem **vodorovné** osy (`rotate-x`, překlopí se shora dolů), ne kolem svislé (`rotate-y`). Karta je široká a nízká, takže otočení do strany působilo jako „facka“ přes celou šířku stránky. Překlopení přes kratší rozměr je klidnější.
- obě strany leží ve **stejné buňce gridu** (`col-start-1 row-start-1`), takže karta má výšku delší strany a při otočení neposkočí

Detail: při Next/Prev na otočené kartě by se nová karta animovaně otáčela zpátky a na půl vteřiny by ukázala **odpověď další karty**. Proto má karta `key={i}`: nová karta se vytvoří rovnou lícem nahoru, bez animace. Je to stejný trik s `key` jako v bodě 5.

`motion-reduce:transition-none` vypne animaci lidem, kteří mají v systému „omezit pohyb“.

## 8. Oprava: Learning Progress ukazoval každý den 0 minut

**Příčina:** v aplikaci jsou dva způsoby měření času a každý ukládá jinam:

| | tabulka | kdo ji plní |
|---|---|---|
| ruční stopky (Start/Stop) | `time_sessions` | `TimeTrackerCard`, ten už na dashboardu **není** |
| automatické měření | `user_daily_activity` (celá aplikace), `user_skill_daily_time` (po skillech) | `useActivityTracker`, běží pořád |

Graf Learning Progress (RPC `timer_heatmap` + `timer_day_breakdown`) četl **jen** `time_sessions`. Tam byla za celou dobu jediná session (9. 11.), takže graf ukazoval nuly. Learning Tracker vedle četl automatické tabulky, a proto ukazoval 6 minut.

**Oprava** (`20261208002_progress_from_activity.sql`): obě funkce mají stejný název i parametry (frontend se nemusel měnit), ale data skládají přes `UNION ALL` ze tří zdrojů:

```sql
WITH src AS (
  SELECT day, app_seconds FROM user_daily_activity   ...   -- všechny skilly = čas v aplikaci
  UNION ALL
  SELECT day, seconds     FROM user_skill_daily_time ...   -- vybraný skill
  UNION ALL
  SELECT ..., duration_seconds FROM time_sessions    ...   -- staré ruční session, ať se historie neztratí
)
SELECT day, round(sum(seconds) / 60.0) ... GROUP BY day
```

Trik: řádek „celá aplikace“ má podmínku `p_skill_node_id IS NULL` a řádek „skill“ má `skill_node_id = p_skill_node_id`. Pro daný parametr tedy vždy platí jen jedna z větví, bez `IF`.

**Ověření bez rizika:** migraci jsem pustil v `BEGIN … ROLLBACK` a přes `set_config('request.jwt.claims', '{"sub": "<user id>"}', true)` jsem nasimuloval přihlášeného uživatele, aby `auth.uid()` něco vrátilo. Funkce vrátila 14 dní s časem (např. 27. 11. = 108 min). Po `ROLLBACK` se v databázi nic nezměnilo.

**Dnešek živě:** server dostává čas po 30 s dávkách, takže by dnešní sloupec „skákal“. Karta proto bere i živou hodnotu z `useTodayActivity()` (stejný store jako Learning Tracker) a pro dnešek použije vyšší z obou čísel.

**Tooltip:** u „všech skillů“ je součet za skilly menší než čas v aplikaci (dashboard, chaty… nejsou žádný skill). Rozdíl je vidět jako řádek *Elsewhere in the app*.

**Dvě drobnosti v grafu:**

- *Tooltip jen nad sloupcem.* `onMouseLeave` byl na celé mřížce sloupců, takže tooltip zůstal viset, i když myš jela po prázdném místě karty. Teď je `onMouseLeave` přímo na každém sloupci (`button`).
- *7 minut = plný sloupec.* Výška je poměr k nejvyššímu dni v týdnu. Když je v týdnu jen jeden den s časem, je sám sobě maximem, a proto měl 100 %. Teď má měřítko spodní hranici `SCALE_MIN = 60` minut: `max = Math.max(60, ...dny)`. 7 minut je tak zhruba 12 % výšky. Když má některý den přes hodinu, měřítko se řídí podle něj jako dřív.
