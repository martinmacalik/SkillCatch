# 27 – Teach: materiály jako soubory a složky (Drive styl)

Navazuje na [23 – knihovna materiálů](23-teach-knihovna-materialu.md). Hlavně **nové** věci:

- materiál může být nahraný **soubor** (mp4, pdf, docx, pptx, txt…), ne jen bloky
- **složky** jako strom v jedné tabulce (`parent_id`) a hlídání cyklů triggerem
- storage policy, která čte práva **z řádku v tabulce** (kdo vidí materiál, vidí i soubor)
- drag & drop a Ctrl+V v prohlížeči (`DataTransfer`, `ClipboardEvent`)
- stromový dropdown (jako Průzkumník Windows)

## 1. Co bylo uděláno

```
TEACH → Materials                                  [≡|▦] [New folder] [+ New material]
My materials › Kytara › Akordy                      ← drobečky, dají se na ně pustit dlaždice
▾ Folders
  [📁 Rytmus ⋮] [📁 Stupnice ⋮]                      ← klik = otevřít, přetažení dlaždice = přesun
▾ Files
  ┌🎬 Úvod.mp4 ⋮┐ ┌📄 Akordy.pdf ⋮┐ ┌📊 Plán.pptx ⋮┐ ┌📖 Lekce 1 ⋮┐
  │  náhled     │ │   ikona       │ │   ikona      │ │   ikona    │
  └ 2. 12. · Guitar┘ …
Přetáhni soubor kamkoli na sekci / Ctrl+V → nahraje se do otevřené složky

NEW MATERIAL                                        SHARE MATERIAL (třída, úkol)
┌──────────────────────────────┐ ┌────────────┐     🔍 Search your materials…
│   ☁  Drop files here         │ │ ✎ Create   │     ▸ 📁 Kytara
│   or Ctrl + V, or browse     │ │ your own   │     ▾ 📂 Klavír
│   … up to 50 MB each         │ │ (bloky)    │         🎬 Úvod.mp4
└──────────────────────────────┘ └────────────┘         📖 Lekce 1
 🎬 Úvod.mp4   12.3 MB   ⟳ / ✓ / ⚠                   📄 Pravidla.pdf
```

- **Nový materiál**: velké okno, kam soubor přetáhneš, vložíš přes Ctrl+V (z clipboardu soubor, nebo text → `.txt`) nebo ho vybereš přes „browse“. **Každý soubor = jeden materiál**, název se vezme z názvu souboru. Vedle je tlačítko **Create your own**, které otevře původní editor bloků.
- **Knihovna jako Google Drive**: složky nahoře, soubory jako dlaždice s náhledem (u obrázků a videí skutečný, u ostatních barevná ikona podle typu). Přepínání mřížka/seznam si pamatuje `localStorage`.
- **Složky**: vytvořit, přejmenovat, přesunout (⋮ → Move to… nebo přetažením), smazat. Smazání složky smaže i všechno uvnitř, stejně jako na Drive.
- **Čtečka / editor souboru**: video a audio se přehrají, obrázek a PDF se zobrazí, txt/md/csv se vypíše. docx, pptx a xlsx mají Open / Download.
- **Výběr materiálu ke sdílení** (záložka třídy Materials i „Add from library“ u úkolu) je teď strom: klikneš na složku a ve stejném dropdownu se rozbalí.

## 2. Soubory

| Soubor | Co dělá |
|---|---|
| [20261203001_teach_material_files_folders.sql](../../supabase/migrations/20261203001_teach_material_files_folders.sql) | tabulka `teach_material_folders`, sloupce `folder_id` a `file_*`, druh `file`, triggery, RPC `delete_material_folder`, bucket `teach-materials` a jeho policies |
| [lib/teach-materials-queries.ts](../../apps/web/src/lib/teach-materials-queries.ts) | upload, signed URL, ikony podle typu, dotazy na složky, `folderPath` / `folderSubtree` |
| [dashboard/MaterialsSection.tsx](../../apps/web/src/components/teach/dashboard/MaterialsSection.tsx) | Drive knihovna: drobečky, složky, dlaždice, ⋮ menu, drag & drop, Ctrl+V |
| [materials/NewMaterialModal.tsx](../../apps/web/src/components/teach/materials/NewMaterialModal.tsx) | drop zóna + Create your own + fronta uploadů |
| [materials/FilePreview.tsx](../../apps/web/src/components/teach/materials/FilePreview.tsx) | přehrávač / náhled / stažení |
| [materials/FolderDialogs.tsx](../../apps/web/src/components/teach/materials/FolderDialogs.tsx) | `NameDialog` (nová složka, přejmenovat), `MoveDialog` (strom složek) |
| [materials/MaterialPicker.tsx](../../apps/web/src/components/teach/materials/MaterialPicker.tsx) | stromový dropdown |
| `MaterialReader.tsx`, `MaterialEditorModal.tsx` | u `kind = 'file'` místo bloků ukážou `FilePreview` |

## 3. Proč vlastní bucket a ne `teach-files`

`teach-files` (z [21](21-teach-ukoly-odevzdani.md)) má cesty `{assignment_id}/…` a práva odvozuje od úkolu. Materiál ale úkol mít nemusí. Navíc má limit 15 MB a nepouští video ani Office soubory.

Nový bucket **`teach-materials`** má cestu `{teacher_id}/{uuid}.{ext}`:

```sql
-- číst smí: ten, kdo soubor nahrál (první segment cesty = jeho id),
-- nebo kdokoli, kdo vidí materiál, který na soubor ukazuje
SELECT split_part(p_name, '/', 1) = p_uid::text
    OR EXISTS (SELECT 1 FROM public.teach_materials m
               WHERE m.file_path = p_name AND public.can_see_material(m.id, p_uid));
```

Díky tomu se **nemusela psát žádná nová logika sdílení**. Sdílení se třídou, se žákem i přes přílohu úkolu už řeší `can_see_material` a soubor ho prostě „zdědí“. Index `idx_teach_materials_file` drží dotaz `WHERE file_path = …` rychlý.

**Limit 50 MB** je zároveň strop jednoho souboru na free plánu Supabase. Delší video patří na YouTube nebo Drive a do lekce jako odkaz.

`allowed_mime_types` v bucketu umí zástupné znaky (`video/*`). Některé prohlížeče u `.md` nebo `.pptx` nechají `File.type` prázdné, proto ho `fileMime()` doplní podle přípony. Jinak by bucket soubor odmítl.

## 4. Strom složek v jedné tabulce

```sql
parent_id uuid REFERENCES public.teach_material_folders(id) ON DELETE CASCADE
```

- `NULL` = složka v kořeni („My materials“).
- `ON DELETE CASCADE` smaže podsložky. Materiály mají `folder_id … ON DELETE CASCADE`, takže zmizí taky.
- **Soubory v bucketu** ale cascade nesmaže (Storage je jiný systém). Proto RPC `delete_material_folder` nejdřív rekurzivním CTE posbírá `file_path` všech materiálů v podstromu, smaže složku a cesty **vrátí**. Klient je pak smaže ze Storage.

```sql
WITH RECURSIVE tree AS (
  SELECT id FROM teach_material_folders WHERE id = p_folder           -- start
  UNION ALL
  SELECT f.id FROM teach_material_folders f JOIN tree t ON f.parent_id = t.id  -- děti dětí…
)
```

**Cyklus** („přesuň složku A do její podsložky B“) by udělal smyčku, kterou nikdo nevidí. RLS umí říct jen „je to moje“, ne „nevznikne smyčka“. Proto to hlídá trigger: jde od nového rodiče nahoru, a když narazí na sám sebe, vyhodí chybu. Klient to hlídá taky (v `MoveDialog` nejde vybrat vlastní podstrom), ale to je jen pohodlí, ne ochrana.

Stejný trigger kontroluje, že rodič je **moje** složka. Jinak by šlo podstrčit cizí `parent_id`, a i když bych ji neviděl, vazba by vznikla.

## 5. Soubor se po nahrání nedá vyměnit

```sql
NEW.file_path := OLD.file_path;  -- v tg_teach_materials_touch
IF (OLD.kind = 'file') <> (NEW.kind = 'file') THEN NEW.kind := OLD.kind; END IF;
```

Kdyby šlo přes UPDATE změnit `file_path`, mohl by učitel nasměrovat materiál na **cizí** soubor. Čtecí policy by pak tomu, kdo vidí jeho materiál, pustila i cizí soubor. CHECK `file_path LIKE teacher_id || '/%'` to hlídá při INSERTu a trigger zajistí, že se cesta už nezmění.

## 6. Drag & drop: soubory zvenku vs. dlaždice uvnitř

Obojí je stejná HTML5 událost `drop`. Rozliší se podle `dataTransfer.types`:

| Co táhneš | `types` obsahuje | Co se stane |
|---|---|---|
| soubor z plochy | `'Files'` | sekce ukáže overlay → otevře se New material s nahráváním |
| dlaždici materiálu | `'application/x-skillcatch-material'` | puštění na složku nebo drobečky → `moveMaterial` |
| složku | `'application/x-skillcatch-folder'` | → `moveFolder` |

Vlastní MIME typ v `setData` je trik: v `dragover` nejde číst data (z bezpečnostních důvodů), ale `types` ano. Podle toho se pozná, jestli cíl má drop přijmout (`preventDefault`).

`onDragLeave` na sekci se volá i při přejetí na dítě. Proto `e.currentTarget.contains(e.relatedTarget)` zjistí, jestli kurzor sekci opravdu opustil, a overlay neblikne.

## 7. Ctrl+V

```ts
document.addEventListener('paste', e => {
  const files = Array.from(e.clipboardData?.files ?? [])   // zkopírovaný soubor / screenshot
  …
})
```

- **V okně New material** se vloží soubory, a když je ve schránce jen text, vytvoří se z něj `Pasted text ….txt`.
- **Na stránce** (bez otevřeného dialogu) jen soubory, a ne když píšeš do inputu (`target.closest('input, textarea, [contenteditable]')`). Jinak by vložení textu do jiného pole vyrobilo materiál.

## 8. Fronta uploadů a StrictMode

Uploady jdou **jeden po druhém** (`queue.current = queue.current.then(...)`), stejně jako ukládání v editoru z [23](23-teach-knihovna-materialu.md). Seznam se pak plní v pořadí a velké video nezahltí linku souběžně s deseti PDF.

Soubory přetažené přímo do knihovny se předají jako `initialFiles`. React StrictMode ve vývoji spouští efekty **dvakrát**, takže by se nahrály dvakrát. Pomůže `useRef(false)`: ref přežije i to dvojí spuštění, takže druhý průchod pozná, že už se začalo.

## 9. Jak si to vyzkoušet

1. Spusť migraci `20261203001_teach_material_files_folders.sql` (potřebuje `20261129001`).
2. Teach → **New material** → přetáhni mp4, pdf a docx. Vzniknou tři dlaždice, u videa s náhledem.
3. Zkopíruj soubor v Průzkumníku a na stránce Teach dej **Ctrl+V**. Otevře se okno a nahraje se.
4. **New folder** → „Kytara“, otevři ji, vytvoř v ní „Akordy“. Přetáhni dlaždici na složku a pak zpátky na drobečky „My materials“.
5. Složka → ⋮ → Move to… → zkus ji dát do vlastní podsložky. V seznamu nebude.
6. Stránka třídy → **Share material**. Strom: rozbal složku a vyber video. Žák ho v „Your teacher“ přehraje.
7. Smaž složku s materiály a zkontroluj ve Storage (`teach-materials`), že soubory zmizely.
8. Zkus nahrát soubor nad 50 MB. Hláška se ukáže hned, bez uploadu.

## 10. Kontrolní otázky

1. Proč soubory nemohly jít do bucketu `teach-files`?
2. Jak se žák dostane k souboru, když storage policy nezná tabulku sdílení?
3. Proč `ON DELETE CASCADE` nestačí ke smazání souborů složky a co s tím dělá `delete_material_folder`?
4. Jaký útok by umožnilo, kdyby šel `file_path` změnit UPDATEm?
5. Proč se cyklus ve složkách hlídá triggerem, a ne RLS?
6. Proč se v `dragover` musí rozhodovat podle `dataTransfer.types`, a ne podle `getData()`?
7. Proč by bez `useRef` guardu šly přetažené soubory ve vývoji nahrát dvakrát?
