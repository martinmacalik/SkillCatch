# 23 – Teach: knihovna materiálů

Navazuje na [21 – úkoly a odevzdání](21-teach-ukoly-odevzdani.md) a [22 – editor bloků Learn](22-learn-editor-bloku.md). Hlavně **nové** věci:

- kdy stačí RLS pro zápis a kdy je potřeba RPC
- `jsonb @>` (obsahuje)
- unikátní index se sloupcem, který může být NULL
- past s `INSERT … RETURNING` a RLS
- znovupoužití editorů z Learn

Plán: [plan](../superpowers/plans/2026-11-29-teach-materials.md) · návrh: [spec §6](../superpowers/specs/2026-11-27-teach-classroom-design.md)

## 1. Co bylo uděláno

```
TEACH (dashboard)                      STRÁNKA TŘÍDY            LEARN (žák)
┌ Materials        [+ New material] ┐  [Assignments][Students]  ┌ YOUR TEACHER ───────┐
│ [All] [Guitar] [Piano]            │  [Materials]              │ Assignments …       │
│ 📖 Základní akordy · Guitar · 4 b │   📖 Akordy · Whole class │ Materials           │
│ ▶ Jak držet trsátko · 2 blocks    │   ✓ Rytmus · Only Petr  × │  📖 Základní akordy │
└───────────────────────────────────┘   [+ Share material]      └─────────────────────┘
        └ klik → editor (stejné bloky jako Learn) → [Share…] → třída / vybraní žáci
FORMULÁŘ ÚKOLU: Materials [Add from library] → příloha 📖, žák ji otevře ve čtečce
```

- **Materiál** se skládá z názvu, druhu (Lesson, Video nebo Exercise, jen štítek a ikona) a bloků. Bloky jsou **stejné jako na stránce Learn**: nadpis, text, callout, odkazy, checklist a flashcards.
- **Sdílení** jde s celou třídou (včetně žáků, kteří přibudou později) nebo s vybranými žáky. Žák dostane notifikaci.
- **Příloha úkolu:** materiál z knihovny jde přiložit k úkolu. Když ho učitel upraví, žák uvidí novou verzi, protože se nekopíruje.
- **Žák** vidí materiály v kartě „Your teacher“ a otevře je ve čtečce přes `?material=<id>`.

## 2. Soubory

| Soubor | Co dělá |
|---|---|
| [20261129001_teach_materials.sql](../../supabase/migrations/20261129001_teach_materials.sql) | tabulky `teach_materials` a `teach_material_shares`, `can_see_material`, RLS, RPC pro sdílení, notifikace `material_shared` |
| [lib/teach-materials-queries.ts](../../apps/web/src/lib/teach-materials-queries.ts) | typy a dotazy |
| [teach/materials/](../../apps/web/src/components/teach/materials/) | `MaterialEditorModal`, `ShareMaterialModal`, `MaterialReader` (+ `MaterialBlocks`), `MaterialPicker`, `ClassMaterialsTab` |
| [dashboard/MaterialsSection.tsx](../../apps/web/src/components/teach/dashboard/MaterialsSection.tsx) | knihovna místo „Coming soon“ |
| [learn/editors/templates.ts](../../apps/web/src/components/learn/editors/templates.ts) | prázdné šablony bloků, vytažené z LearnPage, aby je sdílel Learn i Teach |

## 3. RLS pro zápis, nebo RPC? Podle toho, jestli jde o stavový automat

V [21](21-teach-ukoly-odevzdani.md) měly úkoly a odevzdání **jen** RPC. Odevzdání je stavový automat (nezačato → odevzdáno → vráceno → splněno) a jeden krok mění víc tabulek najednou.

Materiál takový není. Je to obyčejný dokument, který vlastník edituje. Proto stačí přímé zápisy chráněné RLS:

```sql
CREATE POLICY teach_materials_update ON teach_materials FOR UPDATE TO authenticated
  USING (teacher_id = auth.uid())        -- které řádky smíš měnit
  WITH CHECK (teacher_id = auth.uid());  -- jak smí vypadat po změně (nepředáš ho jinému)
```

Klient pak volá rovnou `supabase.from('teach_materials').update({ blocks })` a žádnou funkci psát nemusíme.

**Sdílení ale jde přes RPC** (`share_material`). Musí ověřit, že žáci jsou opravdu tvoji aktivní žáci v tomto skillu, a poslat notifikace jen nově pokrytým žákům. To policy neudělá.

Pravidlo: **jednoduché CRUD vlastníka → RLS. Kontroly napříč tabulkami, vedlejší efekty nebo stavy → RPC.**

## 4. Past: `INSERT … RETURNING` a RLS funkce

`createMaterial` dělá `.insert(...).select().single()`, tedy SQL `INSERT … RETURNING`. Postgres u vráceného řádku kontroluje i **SELECT policy**. Kdyby byla jen:

```sql
USING (public.can_see_material(id, auth.uid()))
```

insert by selhal s „new row violates row-level security policy“. Funkce `can_see_material` hledá materiál dotazem do tabulky, a protože je `STABLE`, vidí data **z okamžiku začátku příkazu**, kdy nový řádek ještě neexistoval. Řešení je ověřit vlastníka **přímo přes sloupec** a funkci použít až pro ostatní:

```sql
USING (teacher_id = auth.uid() OR public.can_see_material(id, auth.uid()))
```

Sloupec `teacher_id` se čte z nového řádku samotného, takže to funguje hned.

## 5. `jsonb @>`: „je tento materiál přiložený k úkolu?“

Přílohy úkolu jsou JSON pole, třeba `[{kind:'file',…}, {kind:'material', material_id:'…', title:'…'}]`. Žák smí materiál číst, když je přiložený k úkolu, který vidí. Na to se hodí operátor **`@>` („obsahuje“)**:

```sql
a.attachments @> jsonb_build_array(jsonb_build_object('kind', 'material', 'material_id', m.id::text))
```

Platí, když pole obsahuje prvek, který má **aspoň** tyhle klíče s těmito hodnotami. Další klíče (`title`) nevadí. Proto `_teach_clean_attachments` ukládá `material_id` malými písmeny: porovnává se text a `m.id::text` je vždycky malými.

**Bezpečnostní detail:** podmínka navíc chce `a.teacher_id = m.teacher_id`. Jinak by učitel mohl do úkolu vložit id **cizího** materiálu (id není tajné) a jeho žáci by si ho přečetli.

## 6. Unikátní index se sloupcem, který může být NULL

`teach_material_shares.student_id` je `NULL`, když je materiál sdílený s celou třídou. Obyčejné `UNIQUE (material_id, skill_node_id, student_id)` by **nezabránilo** dvěma řádkům „celá třída“, protože v SQL `NULL ≠ NULL` a dva NULL se nepovažují za duplicitu. Řešení je unikátní index nad **výrazem**:

```sql
CREATE UNIQUE INDEX uq_teach_material_shares ON teach_material_shares
  (material_id, skill_node_id, coalesce(student_id, '00000000-0000-0000-0000-000000000000'::uuid));
```

`coalesce` nahradí NULL pevnou hodnotou, takže dva řádky „celá třída“ už kolidují. Díky tomu stačí `INSERT … ON CONFLICT DO NOTHING`: opakované sdílení nic nezdvojí a nespadne. (Postgres 15 umí i `UNIQUE NULLS NOT DISTINCT`, výraz s `coalesce` ale funguje všude.)

## 7. Znovupoužití editorů: proč se oddělení v [22](22-learn-editor-bloku.md) vyplatilo

Materiál ukládá bloky ve stejném tvaru jako Learn (`{id, type, content}`), takže editor materiálu je jen:

```tsx
<EditableBlockRow block={{ ...b, page_id: '', sort_order: i }} onChange={…} onDelete={…} />
<AddBlockMenu onAdd={addBlock} showRewards={false} />
```

a čtečka:

```tsx
<LearningBlockRenderer block={{ ...b, page_id: '', sort_order: i }} />
```

- `page_id` a `sort_order` zobrazovací komponenty nepoužívají. Doplníme je, aby seděl typ `LearningBlock`.
- `AddBlockMenu` dostal přepínač `showRewards`. Na Learn ukazuje XP a SkillCoins za přidání obsahu, u materiálů žádné odměny nejsou.
- Šablony nových bloků se přesunuly do `editors/templates.ts`, takže obě místa začínají stejně prázdným blokem.

## 8. Fronta zápisů a „nejnovější stav“ v refu

Bloky materiálu jsou v **jednom** sloupci `blocks`. Každá změna proto ukládá celé pole. Dvě rychlé změny (odchod z pole a hned klik na koš) musí:

1. **stavět na sobě:** druhá musí vycházet z výsledku první, ne ze stavu z posledního renderu,
2. **dorazit ve správném pořadí:** jinak starší zápis přepíše novější.

```ts
const latest = useRef(material)                       // 1. vždy aktuální verze, hned čitelná
const queue = useRef(Promise.resolve())               // 2. zápisy za sebou

const save = (patch) => {
  const next = { ...latest.current, ...patch }
  latest.current = next                               // další změna už staví na této
  setM(next)                                          // překreslení
  queue.current = queue.current.then(() => updateMaterial(id, patch))
}
const setBlocks = fn => save({ blocks: fn(latest.current.blocks) })
```

Proč ne `setM(prev => …)` a výpočet uvnitř: React **negarantuje**, že se funkce v `setState` spustí hned. Může ji odložit na další render, a vedlejší efekty (`onChanged`, ukládání) v ní navíc ve StrictMode proběhnou dvakrát. Ref se mění okamžitě a synchronně.

Smazání materiálu nejdřív počká na frontu (`await queue.current`), aby rozjetý zápis nedorazil až po smazání.

### Zavření dialogu nesmí spolknout rozepsaný text

Editory ukládají při `blur`. Revize našla past: **Escape** nebo **klik vedle dialogu** dialog zavře, zatímco je pole pořád zaměřené. React komponentu odmontuje dřív, než by `blur` vůbec nastal, takže se text neuloží (tlačítka Done a × to nemají, protože klik na tlačítko nejdřív pole odostří). Proto se zavírá přes obal:

```ts
const close = () => {
  ;(document.activeElement as HTMLElement | null)?.blur()   // vyvolá onBlur → save() hned teď
  onClose()
}
```

`el.blur()` spustí událost synchronně, takže uložení odejde ještě před zavřením. Stejně tak editor vždy posílá **všechna** pole (název, druh, skill, bloky) z `latest`, takže případný dřívější neúspěšný zápis opraví ten další.

## 9. Jak si to vyzkoušet

1. Spusť migraci `20261129001_teach_materials.sql`.
2. Teach → **New material**, přejmenuj ho, přidej nadpis, text a checklist a přetáhni bloky. Zavři a otevři znovu: všechno drží.
3. **Share…** → třída → Whole class. Žák dostane notifikaci a v kartě „Your teacher“ uvidí sekci Materials.
4. Na stránce třídy → záložka **Materials** → × u sdílení. Žák materiál přestane vidět.
5. Nový úkol → **Add from library** → žák v úkolu klikne na materiál a otevře se čtečka.
6. Smaž materiál, který je přiložený k úkolu. V úkolu se ukáže „This material is no longer available“.

## 10. Kontrolní otázky

1. Proč materiály zapisuje klient rovnou přes RLS, ale odevzdání úkolu jen přes RPC?
2. Proč by SELECT policy jen s `can_see_material(...)` rozbila `INSERT … RETURNING`?
3. Co přesně kontroluje `attachments @> '[{"kind":"material","material_id":"…"}]'` a proč nevadí klíč `title`?
4. Proč by `UNIQUE (material_id, skill_node_id, student_id)` nezabránil dvěma sdílením „celá třída“?
5. Proč `can_see_material` u příloh chce, aby úkol a materiál měly stejného učitele?
6. Proč editor drží `latest` v refu, a nepočítá další stav uvnitř `setM(prev => …)`?
7. Proč by se po stisku Escape bez `close()` rozepsaný odstavec neuložil?
