# 25 – Strom skillů: Knowledge, Creativity a oprava Recreational

Kategorie Knowledge byla prázdná a v Creativity byla jen testovací data. Migrace obě kategorie naplní a opraví rozbitý `path` u Recreational & Personal. Hlavně **nové** věci:

- jak spolu souvisí `parent_id` a `ltree` `path`, a co se stane, když se rozejdou
- přepsání prefixu cesty přes `subpath` a `||`
- seed stromu ze dvojic „rodič → pole jmen“ a smyčka `FOREACH … IN ARRAY`
- generování labelu ze jména (`split_part`, `translate`, `regexp_replace`)
- idempotentní seed přes `ON CONFLICT (path) DO NOTHING`

Migrace: [20261201001_knowledge_creativity_seed.sql](../../supabase/migrations/20261201001_knowledge_creativity_seed.sql)

## 1. Co bylo uděláno

```
Knowledge                                   Creativity
├─ Mathematics → Arithmetic → Fractions …   ├─ Creative Thinking → Design Thinking …
├─ Languages                                ├─ Visual Design → Typography …
│   ├─ Czech → Listed Words (Vyjmenovaná…)  ├─ Photography, Film & Video, Animation
│   ├─ German → German Cases (Fälle) …      ├─ Digital Art, Fine Arts
│   └─ English, French, Spanish, …          ├─ Fashion & Textile, Spatial & Product
├─ Physics, Chemistry, Biology, Geography   ├─ Creative Writing, Music Creation
├─ History (vč. Czech History)              └─ Performing Arts
├─ Social Sciences (ZSV), Computer Science
└─ Arts & Culture, Study Skills
```

- **Knowledge** kopíruje dělení předmětů ve škole: jako páteř slouží český systém, ale tak, aby dával smysl i v zahraničí. Všechno je anglicky. Pojem, který existuje jen v daném jazyce, má původní název v závorce: `Listed Words (Vyjmenovaná slova)`, `German Cases (Fälle)`. Obecné dovednosti nesou jméno jazyka (`German Grammar`, ne jen `Grammar`), aby se ve vyhledávání daly rozlišit.
- **Creativity** obsahuje jen obory, které ještě nejsou v Recreational. Drawing, Painting, hudební nástroje nebo psaní povídek tam už jsou.
- **Recreational & Personal:** kořen měl `path = recreational_personal`, ale všech 206 potomků mělo `recreation_personal_skills.…`.

## 2. `parent_id` vs. `path`

Strom je v tabulce uložený **dvakrát**:

| Sloupec | K čemu | Dotaz |
|---|---|---|
| `parent_id` | přímý rodič | `WHERE parent_id = $1` (o úroveň níž) |
| `path` (ltree) | celá cesta od kořene | `WHERE path <@ 'sports'` (celý podstrom najednou) |

Databáze nehlídá, že spolu souhlasí. U Recreational se rozešly: procházení po úrovních přes `parent_id` fungovalo, ale cokoli přes `path <@ kořen` (počty, hledání v podstromu) našlo 0. Oprava:

```sql
UPDATE skill_nodes
   SET path = 'recreational_personal'::ltree || subpath(path, 1)   -- zahoď 1. label, přilep nový kořen
 WHERE path <@ 'recreation_personal_skills';
```

`subpath(path, 1)` vrátí cestu bez prvního labelu a `||` spojí dvě ltree.

## 3. Seed: rodič → pole jmen

Místo stovek řádků `INSERT` je seed tabulka dvojic:

```sql
('knowledge.languages.czech', ARRAY['Listed Words (Vyjmenovaná slova)', 'Syntax (Skladba)', …])
```

Smyčka pro každý řádek najde rodiče podle `path` a vloží děti. Label se počítá ze jména: vezme se část před `(`, převede se na malá písmena, odstraní se diakritika (`translate`) a vše kromě `a-z0-9` se nahradí `_`. Takže `Přemyslid Dynasty` → `premyslid_dynasty` a slug je `premyslid-dynasty`.

Rodiče musí v seedu být **před** dětmi, protože se dohledávají v tabulce. Když rodič chybí, migrace skončí chybou (`RAISE EXCEPTION`) a nic se nezapíše. Nový uzel dostane `is_leaf = true`. Jakmile dostane děti, přepne se na `false`.

`ON CONFLICT (path) DO NOTHING` funguje díky unikátnímu indexu `skill_nodes_path_unique`, takže migraci jde bezpečně pustit znovu.

## 4. Co zbývá

- Nové podkategorie nemají `image_url`. Na úrovni 2 ho mají ostatní kategorie skoro všechny, takže obrázky pro Knowledge a Creativity je potřeba doplnit.
