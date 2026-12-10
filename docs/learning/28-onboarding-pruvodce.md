# 28 – Onboarding: průvodce aplikací po prvním přihlášení

Hlavně **nové** věci:

- „spotlight“ (ztmavená obrazovka s dírou) jedním `box-shadow`
- jak cílit na prvky, které existují dvakrát (Sidebar vs. BottomNav)
- kroky, které čekají na **skutečný klik** uživatele (jako v Robloxu)
- sledování pozice přes `requestAnimationFrame`
- `createPortal`
- příznak „už viděl“ v databázi + `localStorage` jako cache

## 1. Co bylo uděláno

```
┌──────────────────────────────────────────────────────────┐
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│  ← ztmavení
│░░░░░░░░░░░░░░░░░░░░░┌───────────────────────────┐░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░│ Learn                   ✕ │░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░│ Now let’s learn something.│░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░│ Click Learn.              │░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░│ ▓▓▓░░░░░  Back [Click it] │░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░└───────────────────────────┘░░░░░░░░│
│░░░░░░░░░░░░░░░░░ ╭──────────────────────╮ ░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░ │ 🏠 💬 🧩 (📖) 🧭 🎓  │ ░░░░░░░░░░░░░░░│  ← díra s jemným rámečkem
└──────────────────────────────────────────────────────────┘
```

- Po prvním přihlášení se průvodce spustí sám (za 0,7 s, aby se nejdřív vykreslil dashboard).
- **13 kroků:** Welcome → Overview → Skills → Learn → Chats → Discover → Teach → SkillCoins & XP → Notifications → Search → Profile → AI helper → Hotovo.
- Většina kroků má **podkroky** (tečky v kartě). Typicky: (1) „klikni na Learn“, kdy se čeká na skutečný klik, (2) stránka se zvýrazní a karta vysvětlí, co na ní je.
- **Discover** má navíc podkrok „Discover is growing“ a **AI helper** je samostatný krok. Oba nesou štítek **Coming soon**, protože tyhle funkce teprve přibudou.
- Skip (✕ nebo Escape) i Finish uloží `onboarding_completed_at`, takže se průvodce už sám nespustí.
- **Help → Replay app tour** ho pustí znovu kdykoli.

## 2. Soubory

| Soubor | Co dělá |
|---|---|
| [20261207001_onboarding.sql](../../supabase/migrations/20261207001_onboarding.sql) | sloupec `profiles.onboarding_completed_at` |
| [onboarding/tour-steps.ts](../../apps/web/src/components/onboarding/tour-steps.ts) | **obsah**: kroky, podkroky, texty, cíle. Upravuje se jen tady. |
| [onboarding/OnboardingTour.tsx](../../apps/web/src/components/onboarding/OnboardingTour.tsx) | ztmavení, díra, karta, logika kroků |
| `layout/Sidebar.tsx`, `BottomNav.tsx`, `TopBar.tsx`, `DashboardLayout.tsx` | značky `data-tour="…"` a vložení `<OnboardingTour />` |
| `lib/app-events.ts`, `pages/HelpPage.tsx` | událost `tour:start` a tlačítko Replay |

## 3. Jak přidat nebo změnit krok

```ts
{
  id: 'learn',
  title: 'Learn',
  subs: [
    { target: 'nav-learn', click: true, route: '/dashboard/learn', body: 'Click Learn.' },
    { target: 'main', route: '/dashboard/learn', body: 'Every skill has its own learning pages…' },
  ],
},
```

| Pole | Význam |
|---|---|
| `target` | hodnota `data-tour` prvku, který se zvýrazní. Bez něj je karta uprostřed. |
| `click` | průvodce čeká, až uživatel na prvek klikne. Tlačítko Next se nahradí „Click it“. |
| `route` | stránka podkroku. Bez `click` se na ni průvodce přepne sám, s `click` tam vede klik. |
| `soon` | štítek „Coming soon“ |

Chceš zvýraznit něco uvnitř stránky (třeba tlačítko „Add skill“)? Přidej mu `data-tour="add-skill"` a do kroku `target: 'add-skill'`.

## 4. Díra ve ztmavení jedním stínem

```tsx
<div style={{ ...hole, boxShadow: '0 0 0 9999px rgba(17,12,46,.62)' }} className="rounded-2xl" />
```

Prvek je průhledný a velký jako zvýrazněné místo. Jeho stín bez rozmazání (`0 0` offset, `9999px` spread) pokryje celou obrazovku **kolem** něj. Díra tak má zakulacené rohy zadarmo a `transition-all` ji plynule posouvá mezi kroky.

Stín ale nezachytává kliky. Proto jsou nad ním **blokátory**:

- **krok s klikem:** čtyři průhledné obdélníky (nad, pod, vlevo, vpravo od díry). Klik projde jen dírou na skutečné tlačítko.
- **ostatní kroky:** jeden blokátor přes celou obrazovku, aby uživatel neodklikl někam jinam.

**Chyba z první verze:** celý průvodce byl zabalený v `<div class="fixed inset-0">`. Ten je sám neviditelný, ale **přes celou obrazovku zachytí každý klik**, takže na tlačítko v díře se nedalo kliknout. Oprava: obal má `pointer-events-none` a kliky chytají jen prvky, které to mají dělat (blokátory a karta), přes `pointer-events-auto`. `pointer-events` se dědí, takže to stačí nastavit na obalu a výjimky povolit u dětí.

## 5. Jeden cíl, dvě navigace

Boční menu (`Sidebar`) je vidět až od `2xl` (1536 px). Pod tím je plovoucí lišta dole (`BottomNav`). Obě dostaly **stejné** `data-tour="nav-learn"` a průvodce vezme první prvek, který je **opravdu vidět**:

```ts
for (const el of document.querySelectorAll(`[data-tour="${name}"]`)) {
  const r = el.getBoundingClientRect()
  if (r.width > 0 && r.height > 0) return r   // skrytý (display:none) má rozměry 0
}
```

Když prvek na dané obrazovce není vůbec (pilulka s XP je na mobilu skrytá), karta je uprostřed a místo „Click it“ má **Next**, které na stránku přejde samo.

## 6. Proč `requestAnimationFrame` smyčka

Pozice prvku se mění: stránka se načítá, přibude obsah, změní se velikost okna, po kliku se přepne route. Místo hlídání každé z těchto událostí se pozice **přeměří každý snímek**. `setState` dostane stejný objekt, pokud se nic nezměnilo (`sameBox`), a React pak nic nepřekresluje. Smyčka běží jen během průvodce.

Box se ukládá s klíčem podkroku (`{ key, box }`). Bez toho by po přepnutí kroku jeden snímek svítila díra na **starém** místě.

## 7. Čekání na skutečný klik

```ts
document.addEventListener('click', e => {
  if (e.target.closest('[data-tour="nav-learn"]')) setTimeout(next, 50)
}, true)   // true = capture fáze: dozvíme se o kliku dřív, než ho cokoli zastaví
```

Klik normálně proběhne (NavLink přepne stránku) a průvodce jen „poslouchá“. `setTimeout` dá routeru čas stránku přepnout, takže další podkrok už zvýrazní novou stránku.

## 8. `createPortal`

Průvodce se vykreslí přímo do `document.body`, ne do layoutu. Rodiče v layoutu mají `overflow-hidden` a vlastní vrstvy (`z-index`), které by `position: fixed` mohly oříznout nebo překrýt. `z-[80]` je nad modaly (`z-60`) i spodní navigací (`z-50`).

## 9. Kdo už průvodce viděl

- **Databáze** (`onboarding_completed_at`) je pravda, takže platí i na jiném zařízení.
- **`localStorage`** (`onboarding-done:<id>`) je cache. Po prvním zjištění se už při každém načtení stránky nemusí volat Supabase.
- Když dotaz selže (např. migrace ještě není spuštěná), průvodce se **sám nespustí**. Raději nic, než aby vyskakoval při každém přihlášení. Replay z Help funguje vždy.
- Existující uživatelé **nejsou** předvyplnění, takže průvodce jednou uvidí i oni.

## 10. Jak si to vyzkoušet

1. Spusť migraci `20261207001_onboarding.sql`.
2. Přihlas se. Průvodce naskočí sám. Projdi ho na širokém monitoru (Sidebar) a pak zúžené okno (BottomNav).
3. U kroku „Click Skills“ zkus kliknout jinam. Nic se nestane, projde jen klik na zvýrazněné tlačítko.
4. Escape → zavřeno. Obnov stránku: už nenaskočí.
5. Help → **Replay app tour**.
6. Znovu ho spustíš i tak, že v Supabase nastavíš `onboarding_completed_at = NULL` a v DevTools smažeš `localStorage` klíč `onboarding-done:<id>`.

## 11. Kontrolní otázky

1. Jak `box-shadow` vyrobí díru a proč k němu jsou potřeba ještě blokátory kliků?
2. Proč stejné `data-tour` na dvou prvcích nevadí?
3. Co by se stalo bez klíče `key` u uloženého boxu?
4. Proč posluchač kliku běží v capture fázi a proč je tam `setTimeout`?
5. Proč se průvodce nespustí sám, když dotaz na profil selže?
6. K čemu je `createPortal`, když komponenta stejně používá `position: fixed`?
