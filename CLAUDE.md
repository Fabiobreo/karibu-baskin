# CLAUDE.md — Karibu Baskin

App web per la squadra di Baskin di Montecchio Maggiore (VI). Gestione allenamenti, iscrizioni, generazione squadre bilanciate, pannello admin.

## Stack

- **Framework:** Next.js 16.2.1, App Router, Turbopack, `src/` directory
- **UI:** Material-UI v6 (MUI) con tema custom arancione/nero, Emotion CSS-in-JS. **Tema chiaro/scuro:** `src/theme.ts` esporta `lightTheme` e `darkTheme`; lo switch è gestito da `ThemeContext` (persistito in `localStorage`, default "system")
- **Font:** Inter (via Next.js font)
- **Database:** PostgreSQL via [Neon](https://neon.tech) + Prisma ORM v6
- **Auth:** Auth.js v5 (`next-auth@beta`) con Google OAuth + PrismaAdapter
- **Deployment:** Vercel (branch `develop`)
- **PWA:** manifest.json + service worker (`public/sw.js`) con offline support
- **Push notifications:** Web Push API + `web-push` npm package (VAPID)
- **Upload immagini:** Vercel Blob (`@vercel/blob`) + `sharp` per resize/ottimizzazione — vedi `src/lib/blob.ts` (cartelle: avatars, teams, matches, events, posts) e `POST /api/upload`
- **Rating giocatori:** sistema TrueSkill custom in `src/lib/rating/` (`trueskill.ts`, `ratingEngine.ts`, `ratingTrend.ts`) + ottimizzatore formazioni (`lineupOptimizer.ts`) + badge (`badges.ts`)
- **Analytics:** Vercel Analytics
- **Error monitoring:** Sentry (`@sentry/nextjs`) — browser in `src/instrumentation-client.ts` (replay, `ignoreErrors`), server ed edge in `sentry.server/edge.config.ts` via `src/instrumentation.ts`, plugin in `next.config.ts` (`withSentryConfig`). Source map caricate solo in CI (`SENTRY_AUTH_TOKEN`)
- **i18n:** next-intl (it/en) **cookie-based** — vedi sezione [Internazionalizzazione](#internazionalizzazione)
- **Validazione input:** Zod v4 (schemi in `src/lib/schemas/`)
- **Data fetching client:** TanStack React Query (`useQuery`/`useMutation`); `fetch` diretto nei Server Component
- **Email transazionali:** Resend + React Email (template in `src/emails/`)
- **Storybook:** v10 (`.storybook/`, file `*.stories.tsx` accanto al componente) — `npm run storybook`
- **Linter / Formatter:** ESLint (eslint-config-next) + Prettier (`.prettierrc`: semi, double quotes, 2 spazi, printWidth 100, trailingComma es5, LF)
- **Testing:** Vitest (file `*.test.ts` accanto al sorgente — es. `src/lib/schemas/session.test.ts`, `src/app/api/sessions/route.test.ts`)
- **Date:** `date-fns` v4 con locale dinamico (`it`/`enUS`) via `src/lib/dateLocale.ts` + hook `useActiveDateLocale`
- **State management:** nessuna libreria globale di stato — solo `useState`/`useReducer` locali + Context (`ToastContext`, `NotificationContext`, `ThemeContext`, `LocaleContext`) + cache React Query

> **Data fetching client:** usare **solo** TanStack React Query. `QueryClientProvider` è in `Providers.tsx` (con `ReactQueryDevtools`). Letture con `useQuery` (polling via `refetchInterval`, `refetchOnWindowFocus`), scritture con `useMutation`; invalidare/aggiornare la cache con `queryClient.invalidateQueries`/`setQueryData`. Non reintrodurre SWR né altre librerie di fetching.

## Comandi principali

```bash
npm run dev          # dev server (Turbopack)
npm run dev:clean    # cancella .next e riavvia (fix cache Turbopack corrotta)
npm run build        # prisma migrate deploy + prisma generate + next build
npm run db:migrate   # prisma migrate dev (sviluppo — crea una nuova migration)
npm run db:deploy    # prisma migrate deploy (applica le migration pendenti)
npm run db:generate  # prisma generate
npm run db:studio    # Prisma Studio
npm run lint         # ESLint su src/
npm run format       # Prettier --write su src/
npm run format:check # Prettier --check (CI)
npm test             # Vitest run (one-shot)
npm run test:watch   # Vitest watch
npm run a11y         # axe-core su pagine fisse (anonimo/atleta/admin, desktop+mobile, tema chiaro+scuro, larghezza a 360 px) contro il dev server con ENABLE_TEST_LOGIN=true; fallisce su violazioni gravi non in e2e/a11y-baseline.json (--update-baseline per riscriverla, --only=anon,athlete,admin)
npm run email:dev    # Preview React Email (porta 3333)
npx tsc --noEmit     # type check — SEMPRE prima di fare push
```

> **Ticket UX:** audit, riaudit e ticket stanno in `docs/ux-audit/`. "Lavoriamo sul prossimo ticket" = il primo ticket disponibile secondo la tabella "Ordine di lavoro" in `docs/ux-audit/README.md` (regole di scelta e di lavoro sono lì).

> **Accessibilità:** `npm run a11y` (script `e2e/a11y.mjs`) misura con axe-core le pagine elencate nel ticket UX-01 e scrive il dettaglio in `test-results/a11y/report.json`. Utenti da `E2E_ATHLETE_EMAIL`/`E2E_ADMIN_EMAIL`, altrimenti il primo ATHLETE e il primo ADMIN del DB. Quando un ticket risolve delle violazioni, rigenerare la baseline con `npm run a11y -- --update-baseline` e committarla.

> **Importante:** eseguire sempre `tsc --noEmit` (dopo aver eliminato `.next/`) prima di committare. Il `build` script esegue `prisma migrate deploy`, che applica al DB di produzione **solo** le migration committate in `prisma/migrations/` non ancora applicate. **Non** sincronizza più lo schema automaticamente: ogni modifica a `schema.prisma` deve essere accompagnata da una migration (vedi [Workflow migrazioni](#workflow-migrazioni-db)).

## Struttura cartelle

```
src/
├── app/
│   ├── api/
│   │   ├── auth/[...nextauth]/            # Auth.js handler
│   │   ├── admin/export/                  # Export dati allenamenti (admin-only)
│   │   ├── admin/audit/                   # Lettura audit log (admin-only)
│   │   ├── sessions/                      # CRUD allenamenti + conclude/ + close/open-registrations/ + match-results/
│   │   ├── registrations/                 # CRUD iscrizioni + claim/ + attendance/
│   │   ├── teams/[sessionId]/             # Generazione squadre
│   │   ├── users/                         # Gestione utenti + me/ (children, availabilities, notif-prefs, export) + lookup + season-stats
│   │   ├── children/[childId]/            # Modifica/elimina figlio + season-stats/
│   │   ├── competitive-teams/             # CRUD squadre agonistiche + members/ + seasons/current
│   │   ├── matches/                       # CRUD partite ufficiali + [matchId]/stats + callups/ + availability/ + mvps/
│   │   ├── groups/[groupId]/              # Gironi + matches/ + teams/ + competitive-teams/
│   │   ├── opposing-teams/                # CRUD squadre avversarie
│   │   ├── events/                        # CRUD eventi generici
│   │   ├── posts/                         # CRUD news/post (+ admin/) — bacheca
│   │   ├── polls/[id]/vote/              # Voto sondaggi (poll abbinati ai post)
│   │   ├── gallery/                       # Moderazione Gallery: sync/ (trigger), [id]/ (hide/delete)
│   │   ├── albums/                        # Album foto da cartelle Drive: preview/, [id]/ (+ sync/, photos/)
│   │   ├── upload/                        # Upload immagini su Vercel Blob (+ sharp)
│   │   ├── calendar/                      # GET calendario + export.ics/
│   │   ├── link-requests/                 # Richieste collegamento genitore-figlio + respond/
│   │   ├── notifications/                 # Notifiche in-app (read, read-all, unread-count)
│   │   ├── push/                          # Web Push (subscribe, notify, vapid-public-key)
│   │   ├── cron/                          # Cron Vercel (CRON_SECRET): cleanup-notifications,
│   │   │                                  #   birthday-notifications, training-open-reminder,
│   │   │                                  #   match-availability-reminder, match-callup-reminder,
│   │   │                                  #   match-coverage-alert, gallery-sync
│   │   └── test-login/                    # Login fittizio per test (solo ENABLE_TEST_LOGIN=true)
│   ├── actions/
│   │   └── contact.ts                     # Server action form contatti (Resend)
│   ├── admin/
│   │   ├── login/                         # Login admin (solo Google)
│   │   └── (dashboard)/                   # Route group protette (COACH o superiore)
│   │       ├── page.tsx                   # Dashboard admin
│   │       ├── allenamenti/               # Gestione allenamenti
│   │       ├── partite/                   # Gestione partite ufficiali (+ [matchId]/convocazioni, /statistiche)
│   │       ├── eventi/                    # Gestione eventi generici
│   │       ├── squadre/                   # Gestione squadre agonistiche (+ [teamId]/rosa)
│   │       ├── gironi/                    # Gestione gironi (+ [groupId])
│   │       ├── avversarie/                # Gestione squadre avversarie
│   │       ├── news/                      # Gestione news/post + sondaggi
│   │       ├── gallery/                   # Gestione Gallery (sync IG + moderazione)
│   │       ├── esporta/                   # Export dati
│   │       ├── audit/                     # Audit log azioni admin
│   │       ├── metriche/                  # Metriche d'uso dai dati del gestionale (KB-32)
│   │       ├── giochi/                    # Chi vede i giochi (UX-66) + quiz/ e quiz/[id] (quiz e domande, UX-67), solo admin
│   │       ├── sviluppo/                  # Tracker sviluppo giocatori (rating)
│   │       └── utenti/                    # Gestione utenti + /nuovo + /[userId]
│   ├── allenamento/[session]/             # Pagina allenamento pubblico
│   ├── allenamenti/                       # Lista allenamenti pubblica
│   ├── calendario/                        # Calendario (allenamenti + partite + eventi)
│   ├── classifiche/                       # Classifiche ufficiali stagione (gironi, inline)
│   ├── marcatori/                         # Classifica marcatori interna (statistiche giocatore)
│   ├── giocatori/[slug]/                  # Profilo pubblico giocatore
│   ├── partite/[slug]/                    # Dettaglio partita pubblica
│   ├── partite/                           # Prossime partite
│   ├── risultati/                         # Risultati partite
│   ├── avversarie/[slug]/                 # Profilo pubblico squadra avversaria
│   ├── squadre/                           # Lista squadre agonistiche
│   ├── squadre/[season]/[slug]/           # Profilo squadra
│   ├── squadre/archivio/                  # Archivio squadre stagioni passate
│   ├── news/                              # Bacheca news (+ [slug] dettaglio)
│   ├── gallery/                           # Gallery: album da Drive (+ [slug]), feed Instagram mirrorato, video YouTube
│   ├── giochi/                            # Giochi (UX-61): quiz/[slug] (quiz del club, UX-67), card del pronostico, sfida/ (simulatore, UX-66)
│   ├── faq/                               # FAQ
│   ├── guida/                             # Guida all'app per genitori e atleti
│   ├── notifiche/                         # Centro notifiche utente
│   ├── il-baskin/                         # Regole del Baskin
│   ├── il-club/                           # "Chi siamo": presentazione, valori, storia, dati dell'associazione
│   ├── la-squadra/                        # Redirect → /squadre (legacy)
│   ├── contatti/                          # Contatti + mappa
│   ├── sponsor/                           # Sponsor
│   ├── privacy/                           # Informativa privacy
│   ├── login/                             # Login utente Google
│   ├── profilo/                           # Profilo utente + dati atleta + notifiche + figli (+ /disponibilita)
│   ├── error.tsx                          # Pagina errore runtime (500)
│   ├── global-error.tsx                   # Errore critico root layout
│   └── not-found.tsx                      # Pagina 404
├── components/                            # Componenti riutilizzabili — organizzati per dominio
│   ├── admin/                             # Pannello admin (Admin*Client, AuditLogClient…)
│   ├── training/                          # Allenamenti + iscrizioni + generazione squadre
│   ├── matches/                           # Partite ufficiali, stats, convocazioni
│   ├── teams/                             # Squadre agonistiche, gironi, classifiche
│   ├── news/                              # Post + sondaggi
│   ├── gallery/                           # Feed Instagram + YouTube
│   ├── games/                             # Quiz del Baskin e pronostico della partita (UX-61)
│   ├── rating/                            # TrueSkill, badge, sviluppo
│   ├── calendar/                          # Calendario + .ics
│   ├── profile/                           # Profilo utente, avatar, figli, prefs
│   ├── layout/                            # Header, footer, nav, providers, SW
│   ├── notifications/                     # Bell, dropdown, centro notifiche
│   └── common/                            # Componenti trasversali (hero, dialog, empty state…)
├── context/
│   ├── ToastContext.tsx                   # Toast globali
│   ├── NotificationContext.tsx            # Notifiche in-app (unread count, mark read)
│   ├── ThemeContext.tsx                   # Tema chiaro/scuro/system (persistito in localStorage)
│   └── LocaleContext.tsx                  # Lingua it/en (cookie karibu-locale) — useLocaleSwitch()
├── i18n/                                  # next-intl (cookie-based)
│   ├── locales.ts                         # LOCALES, DEFAULT_LOCALE, LOCALE_COOKIE, isValidLocale
│   ├── request.ts                         # getRequestConfig (cookie → it, niente Accept-Language)
│   └── messages/it.json, en.json          # Dizionari traduzioni
├── emails/                                # Template React Email
│   ├── ContactConfirmationEmail.tsx       # Conferma all'utente
│   └── ContactNotificationEmail.tsx       # Notifica all'admin
├── hooks/
│   ├── useRegistrationForm.ts             # Hook logica form iscrizione
│   ├── useConfirmDialog.tsx               # Dialog di conferma riutilizzabile
│   ├── useCookieConsent.ts                # Stato consenso cookie
│   ├── useEntityLabels.ts                 # Label dominio tradotte (client) — ruolo/genere/risultato
│   └── useActiveDateLocale.ts             # Locale date-fns corrente (it/enUS)
├── lib/                                   # Infra cross-cutting a root; sottosistemi di dominio in sottocartelle
│   ├── apiAuth.ts                         # Helper auth per API route (isCoachOrAdmin, isAdminUser)
│   ├── audit.ts                           # Audit logging (AuditEvent)
│   ├── authjs.ts                          # Config Auth.js v5
│   ├── authRoles.ts                       # Gerarchia ruoli + helper hasRole()
│   ├── blob.ts                            # Upload/ottimizzazione immagini (Vercel Blob + sharp)
│   ├── colorMode.ts / colorUtils.ts       # Helpers colore / contrasto tema
│   ├── constants.ts                       # ROLE_COLORS, ROLES (label tradotte via entityLabels)
│   ├── dateUtils.ts / dateLocale.ts       # Helpers date + locale date-fns (it/enUS)
│   ├── db.ts                              # Prisma singleton
│   ├── entityLabels.ts                    # Label dominio tradotte (server) — getEntityLabels()
│   ├── heroStyles.ts                      # Stili condivisi hero/PageHero
│   ├── rateLimit.ts                       # Rate limiting per API route
│   ├── registrationRestrictions.ts        # Logica restrizioni iscrizioni (shared server+client)
│   ├── slugUtils.ts                       # Generazione slug URL
│   ├── useHasMounted.ts                   # Hook anti-SSR hydration mismatch
│   ├── validators.ts                      # Validatori generici
│   ├── rating/                            # Sistema rating TrueSkill
│   │   ├── trueskill.ts                   #   Implementazione TrueSkill
│   │   ├── ratingEngine.ts / ratingTrend.ts  # Motore rating + andamento
│   │   ├── lineupOptimizer.ts             #   Ottimizzatore formazioni
│   │   ├── badges.ts                      #   Calcolo badge giocatore
│   │   └── loanDetection.ts               #   Rilevamento prestiti tra squadre
│   ├── matches/                           # Logica partite ufficiali
│   │   ├── callupContext.ts / callupStats.ts # Convocazioni
│   │   ├── matchCoverage.ts / matchQuality.ts # Copertura ruoli + qualità/bilanciamento
│   │   ├── matchResults.ts                #   Helpers risultati partite
│   │   ├── mixedTeam.ts                   #   Karibu di stagione: creazione, rose da leggere, regole
│   │   └── myAvailabilities.ts            #   Partite dell'utente/figli + disponibilità pendenti
│   ├── notifications/                     # Notifiche push + in-app
│   │   ├── webpush.ts                     #   Invio push (sendPushToAll/Team/Filter)
│   │   ├── appNotifications.ts            #   Creazione notifiche in-app
│   │   ├── notifPrefs.ts                  #   Preferenze per tipo evento
│   │   └── sessionNotify.ts               #   Notifiche legate agli allenamenti
│   ├── season/                            # Stagioni, classifiche, generazione squadre
│   │   ├── seasonUtils.ts                 #   Calcolo stagione corrente (YYYY-YY)
│   │   ├── standings.ts                   #   Calcolo classifiche gironi
│   │   └── teamGenerator.ts               #   Mulberry32 PRNG seeded shuffle
│   ├── gallery/                           # Gallery: instagram.ts (Graph API + mirror Blob), youtube.ts (RSS),
│   │                                      #   drive.ts + albums.ts + albumRules.ts (album da cartelle Drive)
│   ├── content/                           # Contenuti statici: faqs.ts, baskinInfo.ts, loSapevi.ts
│   └── schemas/                           # Schemi Zod per validazione input API
│       ├── child.ts, competitiveTeam.ts, event.ts, group.ts, post.ts
│       ├── match.ts, opposingTeam.ts, registration.ts, session.ts
│       └── entities.ts                    # Tipi condivisi tra schemi
├── proxy.ts                               # Middleware pass-through (matcher vuoto — auth nei layout/API)
├── theme.ts                               # MUI theme arancione/nero (lightTheme + darkTheme)
├── instrumentation.ts                     # Init Sentry per runtime (nodejs/edge)
└── types/
    └── next-auth.d.ts                     # Augmentazione tipi sessione

# (root, fuori da src/)
sentry.server.config.ts                    # Sentry server — SENTRY_DSN
sentry.edge.config.ts                      # Sentry edge runtime
```

## Convenzioni di codice

- **Componenti:** PascalCase (`RegistrationForm.tsx`), con `"use client"` esplicito se necessario
- **Utilities/pages/API:** lowercase (`route.ts`, `page.tsx`, `constants.ts`)
- **Costanti:** UPPER_SNAKE_CASE
- **Alias import:** `@/` → `src/` (es. `import { prisma } from "@/lib/db"`)
- **Lingua UI:** testo pubblico tradotto via next-intl (it/en) — mai stringhe hardcoded, usare `useTranslations`/`getTranslations` + dizionari `it.json`/`en.json`. Admin solo in italiano. Vedi [Internazionalizzazione](#internazionalizzazione)
- **Tipi:** interface per oggetti, type per union; mai `as any` senza commento
- **Stile MUI:** usare `sx` prop + colori dal tema (`primary.main`, `text.secondary`), mai colori hardcoded
- **Colore = significato (UX-29), palette chiusa.** Ogni tinta ha un solo significato, il resto è neutro. **Arancio** (`primary`) solo su ciò che si tocca e sullo stato attivo/selezionato (eccezioni di marchio: logo, parola "Baskin" dell'hero, filo pieno di 3 px sotto l'header, OG del sito, `theme_color`, e il **blocco d'invito** `BrandCta` da `@/components/common/BrandCta`: arancio pieno con testo bianco e bottone bianco, al massimo uno per pagina, in fondo, solo dove il blocco esiste per un'azione). **Nero del marchio** (`secondary`) per le superfici di marchio e il neutro invertito. **Pesca** (`warmSurface.bg` con il suo bordo `warmSurface.border`, da `WARM_SURFACE` in palette) è la superficie di marchio chiara: una fascia di sezione non interattiva per pagina (in home "Chi siamo"; su "Prossime partite" è stata scartata dal committente), mai un elemento che si tocca e mai testo verde di vittoria sopra (4,48:1). **Verde/ambra/rosso** (`success`/`warning`/`error`, per le partite `match.win/draw/loss`: stessi valori) solo per la valenza: positivo, a metà, negativo; mai per stati, tipi o identità. **Tinte squadra** (`palette.team`, per famiglia di maglia: Viola, Verde, Blu, Arancio, Oro, Lampone, più l'Ardesia della Karibu; stesso hex nei due temi) solo per l'identità della squadra di una stagione, come grafico o riempimento, mai come testo: sempre da `teamColor()` (hex) o `teamFill()` (fondo + etichetta bianca o scura + anello per l'Oro sulle superfici chiare) di `@/lib/teamColors`, che restituiscono `null` senza colore (nessun segno, mai l'arancio come ripiego); nel DB `CompetitiveTeam.color` è la chiave della tinta, i vecchi hex si mappano in lettura per famiglia. Verde, Arancio e Oro condividono la famiglia con vittoria, bottoni e pareggio: li separano la tonalità (ΔE ≥ 12,5) e il nome della squadra, sempre accanto al colore. **Metalli** (`medal`) solo per livelli e onori, con una forma. Ruoli Baskin: cinque tinte scure ma vive con il numero bianco (`roleColor`/`roleColorSx`, `RoleBadge`), sotto le squadre per luminanza; il numero è sempre il secondo segnale. `info` è neutro. **Ruolo utente** (ospite, atleta, genitore, allenatore, admin): chip tonale da `appRoleChipSx(role)` in `@/components/common/appRoleIcons` (blu atleta, viola genitore, petrolio allenatore da `palette.appRole`; nero del marchio pieno per l'admin; neutro contornato per l'ospite), sempre con icona e parola. **Calendario**: il tipo di impegno ha un colore di fondo (`palette.calendar`, eccezione chiusa: vale solo nel calendario e nella sua legenda). Altrove tipi, categorie, stati temporali (`StatusPill`), KPI e statistiche sono neutri e si distinguono con icona, forma o parola; la tinta squadra può accompagnarli come segno grafico dell'identità (riga della nostra squadra in classifica, filo sulle tessere e linea del grafico nel profilo giocatore; l'Oro sulla carta resta in inchiostro). Eccezioni chiuse: casacche d'allenamento (`bib`, sempre col nome) e marchi altrui (`socialBrandColor`, `GOOGLE_BRAND`). Ogni colore ha un secondo segnale (testo, icona o forma, WCAG 1.4.1). **I valori stanno solo in `@/lib/palette`** (tema, hero, OG, email e `global-error` leggono da lì; ESLint segnala hex e `rgb()` altrove, ombre escluse; `palette.test.ts` tiene fermi i contrasti). Una tinta o un significato nuovo si discutono prima con il committente. Dettagli e numeri: [UX-29](docs/ux-audit/tickets/UX-29-palette-semantica.md)
- **Tinta squadra come superficie, non come puntino:** dove c'è una squadra, la tinta si vede. Gli avatar dei giocatori sono `TeamAvatar` (`@/components/teams/TeamAvatar`: iniziale sul riempimento della squadra, neutro senza tinta), nelle liste per squadra l'intestazione è `TeamSectionHeader` (fascia piena con il nome), gli entity hero di giocatore e squadra passano `accent={teamColor(...)}` oltre a `heroTint`. Nelle amichevoli interne (due squadre nostre) gli avatar di convocati e marcatori restano neutri. Le icone decorative dei titoli di sezione nelle sezioni chiare sono `primary.main` (UX-28, opzione B). Righe e card cliccabili al passaggio del mouse prendono bordo (o fascia a sinistra) e freccia arancio
- **Dimensioni del testo:** dalla scala del tema (`variant`, oppure `sx={{ typography: "caption" }}`), mai `fontSize` letterali nuovi: la regola ESLint li segnala. **Minimo 12 px** per qualunque testo (`caption`); `stat` per i numeri grandi. Il colore di testo secondario e' `text.secondary`, mai `text.disabled` (2,67:1)
- **Pesi del testo:** tre, dalla variante o da `FONT_WEIGHT` di `@/lib/fontWeight` (`regular` 400 testo, `semibold` 600 etichette, titoli di card, bottoni, chip, `h6`, `<strong>`; `bold` 800 per `h1`-`h5` e `stat`), mai numeri: la regola ESLint li segnala in `sx`, `style`, `*TypographyProps`, costanti e nella prop `fontWeight`. Se la variante dà già il peso giusto, niente `fontWeight` locale
- **Raggi:** dalla scala `RADIUS` di `@/lib/radius` (`sm` 6 chip e badge, `md` 8 bottoni, campi ed elementi interni, `lg` 14 card e superfici, `pill`), mai numeri negli `sx` (verrebbero moltiplicati per `shape.borderRadius`): la regola ESLint li segnala. Liberi solo `0` e `"50%"`
- **Bottoni:** tre enfasi (`contained` una per schermata, `outlined` secondaria, `text` terziaria e mai unica azione di un modulo), due taglie (40 px default, `size="large"` 48 px per CTA di pagina e invio dei moduli pubblici; `small` solo per azioni dense e admin). Niente `boxShadow` (il tema usa `disableElevation`), niente freccia "→" dentro un bottone pieno. Sugli hero scuri il bottone secondario è `variant="outlined" color="inherit"` (variante "fantasma" del tema), senza riscriverne bordo e fondo negli `sx`
- **Intestazioni di pagina (UX-32): tre modelli, nessun altro.** (1) **Hero con foto** (`HeroSection`): solo la home, per tutti; foto scoperta in alto, testo in basso a sinistra sopra una velatura che parte solo lì (UX-33). La foto cambia una volta al giorno, uguale per tutti, a rotazione fra quelle di `HERO_PHOTOS` in `@/lib/heroPhotos` (la sceglie il server con `todaysHeroPhoto()`, mai a ogni caricamento): ogni voce ha un file orizzontale per il desktop e uno verticale per il telefono, già ritagliato sul gruppo con le facce nella metà alta, perché la metà bassa è sotto il testo. L'h1 è sempre il nome del club, "Karibu Baskin" con "Baskin" arancione, a 64 px su desktop in basso a sinistra (mai al centro a 96 px sopra le facce, mai assente: chi entra si aspetta di leggerlo). Anonimi e staff che non gioca: hero alta, sotto il nome la riga "Basket inclusivo a Montecchio Maggiore", la frase, una CTA piena e un link di testo sotto il testo (mai a lato: variante scartata dal committente). Tesserati e account in attesa: hero un po' più bassa (`greeting`, 62vh su desktop e 60svh su telefono) con il saluto sopra il nome del club, senza bottoni, perché la CTA è la card che sale sopra il bordo basso dell'hero (`heroOverlapSx` in `@/lib/heroStyles`). (2) **Page header** (`PageHero` da `@/components/common/PageHero`) per le liste e le pagine pubbliche di contenuto: fascia di 120 px su desktop e 96 su mobile in grafite un gradino sopra l'header (`heroGradient.band`, senza bagliore), testo a sinistra, `maxWidth` uguale al Container del contenuto; props `title`, `subtitle` (una riga), `breadcrumb`, `nav` (navigazione di sezione), `action`; niente chip, icone o allineamento centrato. Le quattro pagine della sezione Partite (`/partite`, `/risultati`, `/classifiche`, `/marcatori`) passano a `nav` le stesse tab `MatchesSectionNav` (link con `aria-current`, sul bordo basso della fascia, UX-36) hanno tutte un sottotitolo di una riga e la fascia nella colonna piena (anche `/partite` e `/risultati`, che hanno il contenuto in `main`: eccezione a UX-37 scelta dal committente), così le tab restano ferme da una pagina all'altra; voce di menu, tab e h1 dicono la stessa parola. La stagione si sceglie con `SeasonSelector` (`@/components/common/SeasonSelector`), che porta anche l'unico avviso di stagione della pagina; `/partite` non lo ha, mostra solo la stagione in corso. I `loading.tsx` usano `PageLoadingSkeleton` (stessa fascia, `PageHeroFrame`). (3) **Entity hero** (`EntityHero`) per il dettaglio di allenamento, evento, partita, giocatore, squadra e avversaria: breadcrumb su una riga con "Gestisci" dello staff (`manage`), titolo allineato al breadcrumb, `leading` (avatar), `badges`, `meta` (voci `HeroMeta`: data, ora, luogo), contenuto proprio e `actions` (condivisione); la partita ha il tabellino come contenuto e l'h1 nascosto. Area utente (`/profilo`, `/profilo/*`, `/notifiche`), admin e articolo news: **nessuna fascia**, `PageHeader` da `@/components/common/PageHeader` (breadcrumb, h1 nel contenitore, azione). Nelle intestazioni scure le azioni dello staff sono sempre `StaffManageButton` (nello slot `action` o `manage`, mai un bottone nel contenuto) e la condivisione è una riga di bottoni fantasma con etichetta (`ShareSection dark`, `PlayerShareButtons`). Titoli di sezione (h2) con `variant="h4"`: 24 px su telefono, 28 da `md`
- **Pannello staff (UX-40): un solo livello di navigazione.** In `/admin` l'header del sito, il footer e la barra in basso non ci sono (`HideInAdmin`); c'è `AdminHeader` (`@/components/admin/AdminHeader`, montato dal layout radice in `OnlyInAdmin`, fuori dal `<main>`): da `lg` i link delle sezioni più usate e "Altro", sotto `lg` il menu `AdminNavDrawer` e la scritta "Admin · <sezione>". Il logo porta sempre alla home del sito ed è l'unica uscita nella barra (un tocco, anche su telefono): niente bottone "Torna al sito", la scritta sta solo in fondo al menu. Campanella a ogni larghezza, tema nel menu dell'avatar, niente ricerca globale (esclude ospiti e minori) e niente lingua. Le sezioni si aggiungono in `@/lib/adminNav` (`ADMIN_NAV`), non nel componente; il titolo `h1` di una pagina admin è la stessa parola della voce di menu ("Partite", non "Gestione Partite"). Le pagine admin non mettono un `Container` loro: c'è quello del layout. **Ruoli utente:** chi può assegnare cosa lo dice `canAssignAppRole` in `@/lib/authRoles` (l'allenatore approva solo gli ospiti come atleta o genitore, il resto è dell'admin, nessuno cambia il proprio); l'interfaccia non mostra a un allenatore azioni che l'API gli rifiuta. **Righe delle liste admin:** una sola azione con l'etichetta, scelta dallo stato (`MatchRowActions` con `@/lib/matches/adminRowAction` per le partite), e il resto in un menu "⋯" da 44 px; mai file di icone senza nome né cestini rossi in riga. Il componente è `RowActions` (`@/components/admin/RowActions`, UX-47): `subject`, `primary` (azione con l'etichetta), `items` del "⋯", `onDelete` sempre ultima voce dopo il divisore, con conferma e `focusAfterDelete`; le scelte che dipendono dallo stato stanno in `@/lib/adminRowActions` (`MatchRowActions` e `PersonRowMenu` ne sono involucri). Il bottone principale di una pagina admin sta nello slot `action` di `PageHeader` (a destra sulla riga del titolo, su telefono su una riga sua a destra, 44 px), anche quando la pagina la disegna un componente client. Nelle liste di persone il nome apre la scheda (`PersonNameButton`, su telefono `PersonCardButton`) e il "⋯" è `PersonRowMenu`; il ruolo utente si legge in riga e si cambia nella scheda. Sulle barre degli strumenti dense, i controlli `small` prendono 44 px su telefono con `TOUCH_TARGET_ON_PHONE` / `TOUCH_FIELD_ON_PHONE` di `@/lib/touchTarget`. **Livello stimato:** allo staff non si mostrano μ, σ né un numero accanto a un nome, e le parole "Skill", "TrueSkill", "rating" non compaiono in UI; l'unico numero è la forza di una formazione (`formationStrength` in `@/lib/rating/staffLevel`), sulla scala dell'avversaria. Le fasce ("terzo più alto", `levelBand` in `@/lib/rating/levelBands`) valgono come filtro di lista e, nelle squadre di un allenamento, come segno accanto al nome per allenatori e admin (UX-54), dove l'equilibrio fra due squadre si dice in percentuale (`teamBalance` in `@/lib/rating/teamBalance`)
- **Card degli allenamenti (UX-43):** `SessionCard` è sempre contornata, senza ombra, con il corpo sulla stessa superficie delle righe; la testata scura (`palette.heroGradient.cardHead`: grafite delle fasce in chiaro, `#3D3D3D` in scuro) dice "questo è il prossimo". Niente card piatta senza testata e niente testata nera pura (scartate dal committente). Nelle righe lo stato dell'iscrizione è testo, mai un chip che sembra un bottone
- **Footer e sponsor (UX-39):** `Footer` chiude ogni pagina pubblica, anche su telefono (sopra la barra in basso), e ha `SponsorBanner` come fascia superiore: tessere bianche tutte uguali sul grafite, senza didascalie (nome nell'`alt`). Il nastro scorre sulle pagine di contenuto e sta fermo in griglia sulle pagine d'uso (`isTaskPath` in `@/lib/taskPages`). Sotto, tre colonne (dove e quando, link, contatti) con i dati di `@/lib/clubContacts` e `@/lib/clubVenue`. Stessi sponsor e stesso ordine su ogni pagina: è la visibilità promessa, non si riduce. L'elenco sta solo in `@/lib/sponsors` (nastro, `/sponsor` e `/contatti`), categoria e descrizione in `pages.sponsor.sponsorsData.<id>`; `squareLogo` è il logo per i riquadri quadrati quando quello del nastro è orizzontale
- **Larghezze delle pagine (UX-37):** header e fasce a tutta larghezza (scelta del committente); dentro, `Container maxWidth="lg"` (1.200 px, margini 16/24/32 px dal tema) e una **colonna centrata** larga quanto serve al contenuto, la stessa per intestazione e contenuto, così la pagina resta simmetrica. Tre colonne da `@/lib/layout` (`columnSx(column)`): **piena** (1.136 px) per griglie e tabelle (marcatori, classifiche, calendario, eventi, gallery, archivio, home); **`main`** (880 px) per le pagine a colonna singola (allenamenti, partite, risultati, squadre, sfida, confronto, contatti, profilo e sottopagine, notifiche escluse, e tutti i dettagli con `EntityHero`); **`reading`** (760 px) per i testi lunghi (il Baskin, FAQ, privacy, sponsor, news, notifiche, questionario). Si passa a `PageHero column=…`, `EntityHero column=…` (default `main`), `PageLoadingSkeleton column=…`, e nel contenuto `<Box sx={columnSx("main")}>` dentro il `Container`. Le righe partita (`/partite`, `PlayedMatchRow`) da `sm` in su sono una griglia a colonne fisse (data | noi | punteggio o "vs" | loro | esito o meta): il punteggio sta alla stessa x in tutte le righe
- **Server vs Client:** le pagine in `app/` sono Server Components di default; aggiungere `"use client"` solo dove serve interattività
- **Icone dentro un componente client, da un Server Component:** mai nelle prop `icon`/`avatar` di `Chip` (o simili che fanno `isValidElement`): l'elemento può arrivare non ancora risolto, il componente lo scarta sul server e lo disegna nel browser, e l'idratazione fallisce a intermittenza. L'icona va dentro `label`/`children`, oppure il pezzo diventa un Client Component
- **Bottoni che portano a una pagina:** `<Button href="/x">` (anche `IconButton`, `MuiLink`), in Server e Client Component. **`MenuItem` e `ListItemButton` vogliono anche `component={LinkBehavior}`**: non sono `<button>`, e senza il tema non li fa diventare link (`href` resta un attributo morto su un `<li>`/`<div>` e il clic non porta da nessuna parte). Il tema monta `LinkBehavior` (`src/components/common/LinkBehavior.tsx`) come link di default: rende `next/link` (navigazione lato client) e un `<a>` semplice per esterni, `mailto:`/`tel:`/`webcal:`, `/api/*` e `download` (regole in `@/lib/linkTarget`). Mai `<Link><Button>` (HTML non valido, due fermate di Tab) né `<Button component={Link}>` in un Server Component (errore runtime)
- **Select con valore vuoto:** usare `displayEmpty` + `InputLabel shrink` + `notched` per evitare sovrapposizione etichetta

## Modelli Prisma principali

| Modello Prisma         | Tabella DB             | Scopo                                                   |
| ---------------------- | ---------------------- | ------------------------------------------------------- |
| `TrainingSession`      | `TrainingSession`      | Allenamenti                                             |
| `Registration`         | `Registration`         | Iscrizioni (userId o childId o anonimo)                 |
| `User`                 | `User`                 | Utenti Auth.js + dati atleta                            |
| `Session`              | `Session`              | Sessioni OAuth (Auth.js)                                |
| `Account`              | `Account`              | Provider OAuth (Google)                                 |
| `Child`                | `Child`                | Figli senza account, gestiti da uno o più genitori      |
| `ChildGuardian`        | `ChildGuardian`        | Collegamento genitore ↔ figlio (più genitori paritari)  |
| `LinkRequest`          | `LinkRequest`          | Richiesta collegamento genitore-figlio                  |
| `SportRoleHistory`     | `SportRoleHistory`     | Storico cambi ruolo sportivo                            |
| `PushSubscription`     | `PushSubscription`     | Subscription Web Push                                   |
| `Season`               | `Season`               | Stagioni sportive (es. "2025-26")                       |
| `CompetitiveTeam`      | `CompetitiveTeam`      | Squadre agonistiche per stagione                        |
| `TeamMembership`       | `TeamMembership`       | Appartenenza giocatore (User o Child) a una squadra     |
| `PastTeamMembership`   | `PastTeamMembership`   | Squadra lasciata, con il periodo (storico dei cambi)    |
| `Match`                | `OfficialMatch`        | Partite ufficiali                                       |
| `OpposingTeam`         | `OpposingTeam`         | Squadre avversarie                                      |
| `PlayerMatchStats`     | `PlayerMatchStats`     | Statistiche giocatore per partita                       |
| `Event`                | `Event`                | Eventi generici (tornei, trasferte…)                    |
| `EventAttendance`      | `EventAttendance`      | RSVP a un evento (User o Child) + note                  |
| `EventOption`          | `EventOption`          | Sotto-opzione di un evento articolato (sessione/pasto…) |
| `EventOptionSelection` | `EventOptionSelection` | Selezione di una sotto-opzione (User, Child o esterno)  |
| `EventGuest`           | `EventGuest`           | Esterno (+1) portato a un evento da chi risponde        |
| `EarnedBadge`          | `EarnedBadge`          | Badge/traguardi sbloccati (User o Child)                |
| `AppNotification`      | `AppNotification`      | Notifiche in-app                                        |
| `AppNotificationRead`  | `AppNotificationRead`  | Tracking lettura notifiche per utente                   |
| `Group`                | `Group`                | Gironi di campionato                                    |
| `GroupCompetitiveTeam` | `GroupCompetitiveTeam` | Nostre squadre iscritte a un girone                     |
| `GroupTeam`            | `GroupTeam`            | Squadre avversarie iscritte a un girone                 |
| `GroupMatch`           | `GroupMatch`           | Partite di girone                                       |
| `MatchCallup`          | `MatchCallup`          | Convocazioni giocatore per partita                      |
| `MatchAvailability`    | `MatchAvailability`    | Disponibilità giocatore a una partita                   |
| `MatchMvp`             | `MatchMvp`             | MVP votati per partita                                  |
| `MatchOpponentNote`    | `MatchOpponentNote`    | Nota dello staff sull'avversaria in una partita giocata |
| `RatingUpdate`         | `RatingUpdate`         | Storico aggiornamenti rating TrueSkill                  |
| `Post`                 | `Post`                 | News/post della bacheca                                 |
| `Poll`                 | `Poll`                 | Sondaggi abbinati ai post                               |
| `PollOption`           | `PollOption`           | Opzioni di un sondaggio                                 |
| `PollVote`             | `PollVote`             | Voti dei sondaggi                                       |
| `TrainingMatchResult`  | `TrainingMatchResult`  | Risultati partitelle a fine allenamento                 |
| `AuditEvent`           | `AuditEvent`           | Log azioni admin (audit trail)                          |
| `InstagramPost`        | `InstagramPost`        | Post Instagram mirrorati per la Gallery                 |
| `PhotoAlbum`           | `PhotoAlbum`           | Album foto da una cartella Google Drive                 |
| `AlbumPhoto`           | `AlbumPhoto`           | Indice delle foto di un album (i file restano su Drive) |
| `VerificationToken`    | `VerificationToken`    | Token verifica Auth.js                                  |

> **Genitori dei figli:** un `Child` ha uno o più genitori in `ChildGuardian`, tutti paritari. Ogni controllo "è suo genitore?" passa da `@/lib/guardians` (`guardianOf`, `isGuardian`); dettagli in [`docs/workflows/06-genitore-figlio.md`](docs/workflows/06-genitore-figlio.md).
> **Figlio con un account = una persona sola** (`@/lib/person`): chi ha un account può avere una scheda figlio collegata (`Child.userId`), che è il legame con i genitori. I dati sportivi stanno sull'**account** (al collegamento lo storico della scheda ci passa, `@/lib/childHistory`), e i genitori agiscono sull'account passando dalla scheda: disponibilità, iscrizioni e notifiche valgono per entrambi. Una funzione nuova che riguarda un atleta non guarda una chiave sola: in lettura `personRows(child)`, per i destinatari `withGuardians(userIds)`, in scrittura la riga va sull'account se c'è. Eccezione: le risposte agli eventi stanno sulla scheda.
> **Cambi di squadra:** togliere qualcuno da una rosa cancella la riga di `TeamMembership` e ne scrive il periodo in `PastTeamMembership` (`recordTeamExit`, stessa transazione). I calcoli che guardano indietro chiedono "in che squadra era quel giorno?" a `@/lib/matches/teamHistory` (`loadTeamPeriods`, `wasMemberAt`): le presenze nelle convocazioni (`callupStats`) e i prestiti (`loanDetection`). Chi ha lasciato una squadra nella stessa stagione è nella nuova solo da quando ci è entrato. Le righe di prima del 10/11/2026 sono ricostruite dal registro attività ("Rimozione membro squadra").
> **Attenzione naming:** `prisma.trainingSession` = allenamenti; `prisma.session` = sessioni Auth.js. Non confonderli.
> **`Match` → `OfficialMatch`:** il modello si chiama `Match` in Prisma ma la tabella DB è `OfficialMatch` (via `@@map`).

**Campi atleta su User:** `sportRole Int?` (1-5), `sportRoleVariant String?`, `gender Gender?`, `birthDate DateTime?`, `slug String?` (URL leggibile), `sportRoleSuggested Int?` (in attesa di conferma admin)

**Campi Registration:** `role Int`, `note String?`, `anonymousEmail String?` (per riconoscimento iscrizioni anonime), `userId String?`, `childId String?` (al più uno non-null)

## Sistema di autenticazione

**Due provider** (Auth.js v5) — **nessun CredentialsProvider, nessuna password**:

1. **Google OAuth** — via principale, usata dalla maggior parte degli utenti.
2. **Magic link via Resend** (`next-auth/providers/resend`) — link monouso inviato per email. Esiste perché una parte della rosa usa indirizzi Alice/Libero/Yahoo/Hotmail, che non sono account Google e non potrebbero altrimenti accedere. Implementazione in `src/lib/authEmail.ts` (`sendMagicLinkEmail`: template React Email `MagicLinkEmail`, lingua dal cookie `karibu-locale`, rate limit 5 richieste / 15 min **per indirizzo**), template in `src/emails/MagicLinkEmail.tsx`, UI in `MagicLinkForm` + pagina `/login/verifica` (`pages.verifyRequest`). Token valido 24h, monouso, richiede `VerificationToken` (già a schema).

> **Nome di chi entra col magic link:** il magic link funziona anche per chi non è stato pre-creato dallo staff (Auth.js crea un utente GUEST), ma porta solo l'email e l'utente nasce **senza nome**. Il layout radice monta allora `MissingNameDialog` ("Come ti chiami?", non chiudibile, con "Esci") su qualunque pagina. Il nome si salva con `PUT /api/users/me { name }` → `setOwnName` in `@/lib/userName`: genera lo slug la prima volta, e per i GUEST manda allo staff la notifica "nuovo utente", che per questi utenti **non** parte da `createUser` (lì ci sarebbe solo l'email). Il nome si modifica dal profilo anche con un account Google collegato: Google lo riempie solo se manca, non lo riscrive a ogni accesso. Rete di sicurezza: il form d'iscrizione chiede il nome se manca, e la POST `/api/registrations` lo salva sul profilo.

> La pagina `/login/verifica` non conferma mai se l'indirizzo esiste: stesso testo in ogni caso, per non trasformare il form in un oracolo di enumerazione degli iscritti.

- **Ruoli:** `GUEST | ATHLETE | PARENT | DIRECTOR | COACH | ADMIN`
- **Gerarchia:** `GUEST(0) < ATHLETE(1) < PARENT(2) < DIRECTOR(3) < COACH(4) < ADMIN(5)`
- **Dirigente (`DIRECTOR`):** chi fa parte della direzione senza allenare. È un tesserato (vede quello che vedono atleti e genitori, può collegare figli) ma sta sotto l'allenatore: nessuna scrittura da staff, e nel pannello entra in **sola lettura** solo nelle sezioni con `director: true` in `ADMIN_NAV` (Dashboard, Allenamenti, Partite senza convocazioni né statistiche, Eventi con il riepilogo risposte, News, Gallery, Utenti come sola rosa, Squadre con le rose, Metriche, Esporta dati; mai Registro attività, Sviluppo giocatori, Avviso urgente, e nemmeno Gironi, Avversarie, Suggerimenti). Le sezioni con `adminOnly: true` (Giochi) non le vede nemmeno l'allenatore: `adminNavFor` e `requireAdminPage` le chiudono a chi non è admin. **Ogni `page.tsx` sotto `/admin` comincia con `await requireAdminPage(href)` da `@/lib/adminAccess`** (`{ staffOnly: true }` per le sottopagine di lavoro di una sezione che il dirigente legge, come convocazioni e statistiche): il layout fa entrare anche il dirigente e da solo non basta, `adminNav.test.ts` lo controlla. `readOnly` che ne esce toglie dalla pagina ogni comando di scrittura. Le letture API che il dirigente può fare usano `panelGuard()` di `@/lib/apiAuth` (livello `panel` in `routeAccess.test.ts`); una scrittura mai. Lo assegna solo l'admin. È atleta solo se ha un ruolo Baskin (card "prossima cosa da fare", dati atleta e traguardi nel profilo, profilo pubblico con le regole del genitore). Chip neutro pieno, senza tinta propria. I ruoli dei tesserati per i filtri Prisma sono `MEMBER_APP_ROLES` in `@/lib/authRoles`, mai un elenco scritto a mano
- **Accesso admin panel:** `COACH` o superiore per gestire; `DIRECTOR` in sola lettura (vedi sotto). Helper: `isStaffRole`, `canViewAdminPanel` in `@/lib/authRoles`
- **Protezione API route:** usare `isCoachOrAdmin()` o `isAdminUser()` da `@/lib/apiAuth`. Per le GET di staff preferire `staffGuard()`, che distingue 401 (nessuna sessione) da 403 (sessione senza permessi)
- **Tesserato non vuol dire autenticato:** il login è aperto a qualunque account Google e un nuovo utente nasce `GUEST` (default dello schema). Per i dati nominativi dei tesserati (rose, iscritti, statistiche per nome, minori) il controllo è `isMember()` da `@/lib/apiAuth` o `isMemberRole(appRole)` da `@/lib/authRoles` (ATHLETE o superiore), **mai** la sola presenza della sessione
- **Protezione layout:** usare `auth()` da `@/lib/authjs` nei Server Component
- **`proxy.ts`:** matcher vuoto — non fa auth (Edge Runtime non supporta Prisma)
- **Account linking:** `allowDangerousEmailAccountLinking: true` sul provider Google — permette di collegare account Google a utenti pre-creati dall'admin
- **Slug al primo accesso:** la POST `/api/users` (creazione admin) non genera lo `slug`. Lo fa il callback `signIn` in `authjs.ts`, che ha **due rami**: Google (aggiorna la foto e riempie il nome solo se manca) e magic link (genera solo lo slug dal nome già a DB, non essendoci profilo OAuth). Toccando uno dei due, verificare l'altro.
- **Sessione:** database strategy, 90 giorni con rinnovo a scorrimento (`updateAge` 24h): chi usa l'app resta collegato, un dispositivo abbandonato decade da solo. "Esci da tutti i dispositivi" in `/profilo` → Privacy (`SignOutEverywhereButton`, `DELETE /api/users/me/sessions`)
- **Immagine profilo:** aggiornata ad ogni login tramite callback `signIn` in `authjs.ts` (salva `image` da Google profile; `name` solo se vuoto, così non sovrascrive il nome scritto dallo staff o dall'utente). Richiede `lh3.googleusercontent.com` in `next.config.ts` `images.remotePatterns`.

**Test login (solo sviluppo):** `src/app/api/test-login/route.ts` + `src/components/TestLoginForm.tsx`.

- Abilitato solo se `ENABLE_TEST_LOGIN=true` nell'env.
- Crea manualmente una riga `Session` nel DB e imposta il cookie `authjs.session-token` via header raw `Set-Cookie` (non `NextResponse.cookies.set()` — bug Turbopack).
- Cookie name: `authjs.session-token` (dev) / `__Secure-authjs.session-token` (prod).

**Preview ruolo:** rimosso completamente. File eliminati: `PreviewBanner.tsx`, `PreviewRoleContext.tsx`, `effectiveSession.ts`, `api/admin/preview/route.ts`.

## Restrizioni iscrizione allenamenti

La logica è in `src/lib/registrationRestrictions.ts` — usata sia server-side (API `POST /api/registrations`) che client-side (`RegistrationForm`).

Campi su `TrainingSession`:

- `allowedRoles Int[]` — ruoli sportivi ammessi (vuoto = tutti)
- `restrictTeamId String?` — restringe a membri di una squadra specifica (null = nessuna restrizione)
- `openRoles Int[]` — ruoli esenti dalla restrizione di squadra (es. ruolo 1 sempre ammesso)

Comportamento `checkRegistrationAllowed()`:

- COACH e ADMIN: sempre ammessi
- GUEST / anonimo: bypass del controllo squadra, sottoposti solo a `allowedRoles`
- ATHLETE/PARENT: controllo `allowedRoles` poi controllo squadra
- Server-side: usa `user.sportRole ?? role` come ruolo effettivo (ignora il ruolo inviato nel form se l'utente ha un ruolo assegnato)

## Push notifications

- **Library:** `web-push` npm package
- **VAPID keys:** generate con `node -e "require('web-push').generateVAPIDKeys()..."`
- **Invio:** `sendPushToAll(payload, adminOnly?, type?)` / `sendPushToTeam(teamId, ...)` / `sendPushToFilter({ sportRoles, gender }, ...)` da `@/lib/notifications/webpush.ts`
- **Niente dati nominativi in `sendPushToAll`:** raggiunge anche le iscrizioni push anonime (`PushSubscription.userId` nullo) e gli account GUEST. Nomi, compleanni e simili vanno ai soli tesserati con `sendPushToUsers` + `createTargetedAppNotifications` (vedi il cron `birthday-notifications`)
- **Trigger automatici:** iscrizioni aperte o chiuse e allenamento aggiornato (tutti, o chi può iscriversi se è riservato; "aggiornato" solo se cambiano data, orario o luogo), squadre fatte la prima volta ("Squadre pronte!" a chi è in squadra e ai genitori), poi solo a chi entra o cambia squadra ("Sei nei Neri", UX-54, `@/lib/notifications/teamsNotify`: "Aggiungili alle squadre", "Ricrea da capo" e, per la modifica a mano, su "Fatto" con `POST /api/teams/[sessionId]/notify`), statistiche partita (un avviso personale, con dentro i traguardi nuovi, a chi entra nelle statistiche la prima volta, o ai suoi genitori: UX-58, `@/lib/notifications/statsNotify`), convocazione e suo ritiro (il giocatore e i genitori), disponibilità segnata dallo staff (la famiglia), suggerimento nuovo (allenatori e admin), nuova nota o risposta su un suggerimento (lo staff che ha già scritto lì), risposta (chi ha scritto il suggerimento), nuovo utente GUEST (allenatori e admin, `notifyStaffOfNewUser`); inoltre i cron giornalieri (vedi sotto) inviano promemoria
- **Spunta "Avvisa" e "Avvisa di nuovo":** creare un evento e pubblicare una news o un sondaggio avvisano tutti solo con la spunta accesa (`notify` nel body, accesa di default; un evento con data passata non avvisa mai). `lastNotifiedAt` su `Event`, `Post` e `TrainingSession` dice quando è partito l'ultimo avviso (null = mai). Lo staff rimanda l'avviso con `POST /api/{events,posts,sessions}/[id]/notify`: evento in programma, post uscito da non più di un mese, allenamento con iscrizioni aperte e non iniziato; fra due avvisi passano almeno dieci minuti (409, la condizione sta nell'`updateMany`). Il promemoria ha un titolo proprio ("Promemoria evento", "News da leggere", "Sondaggio ancora aperto", "Iscrizioni ancora aperte") e in lista sostituisce l'avviso precedente (`removeAppNotifications`). Testi in `@/lib/notifications/announce` e `sessionNotify` (`kind: "reminder"`), regole condivise con il pannello in `renotifyRules.ts`, etichette e conferma in `notifyActionLabel` / `notifyConfirm` di `@/lib/adminRowActions`. Nel pannello: voce del "⋯" per eventi e news, bottone di testo accanto a "Chiudi iscrizioni" per l'allenamento; niente campo per riscrivere il testo (per quello c'è "Avviso urgente")
- **Destinatari:** per avvisare delle persone (iscritti, convocati, chi ha statistiche) passare da `playerRecipientIds` di `@/lib/notifications/recipients`, che aggiunge i genitori dei figli; per lo staff `staffUserIds` (allenatori e admin). Push e in-app vanno sempre alle stesse persone
- **Subscribe UI:** `NotificationPrefsPanel` nella pagina profilo. A ogni apertura dell'app `ServiceWorkerRegistrar` chiama `syncPushSubscription` (`@/lib/pushSubscription`): ripresenta al server l'iscrizione del dispositivo (il browser la rinnova senza avvisare) e la ricrea se è sparita e l'utente le aveva attivate su quel dispositivo (scelta in `localStorage`, "off" se le ha spente)
- **Consegna:** ogni push parte con `PUSH_OPTIONS` (`urgency: "high"`, TTL un giorno): senza alta priorità Android in Doze la ritarda di ore. Gli invii dalle rotte passano da `inBackground` (`@/lib/background`, `after()`), mai una promessa lasciata a sé; i fallimenti diversi da 404/410 finiscono nei log come `[webpush] invii non riusciti per stato`
- **Cron Vercel** (autorizzati via `CRON_SECRET`, in `src/app/api/cron/`):
  - `cleanup-notifications` — pulizia notifiche vecchie (domenicale)
  - `birthday-notifications` — auguri di compleanno
  - `training-open-reminder` — promemoria apertura iscrizioni allenamento
  - `match-availability-reminder` — promemoria conferma disponibilità partita
  - `match-callup-reminder` — promemoria convocazioni
  - `match-coverage-alert` — alert copertura ruoli insufficiente
  - `gallery-sync` — aggiorna la Gallery: prima gli album da Drive degli ultimi 30 giorni, poi il feed Instagram (giornaliero, 06:00 — il piano Vercel Hobby consente cron al massimo 1 volta/giorno)
  - **I cron sono 7 ed è il massimo del piano Hobby:** un lavoro periodico nuovo va dentro un cron esistente (come gli album in `gallery-sync`), non in un ottavo, altrimenti il deploy fallisce

## Sottosistemi recenti

- **Rating / TrueSkill:** in `src/lib/rating/` — `trueskill.ts` (implementazione), `ratingEngine.ts` (applicazione ai risultati), `ratingTrend.ts` (andamento), `RatingUpdate` (storico). Usato da `lineupOptimizer.ts` per suggerire formazioni bilanciate (UI: `LineupOptimizerSection`) e dal tracker sviluppo (`/admin/sviluppo`, `DevelopmentTracker`). Badge derivati in `badges.ts`.
- **News / bacheca:** modelli `Post` + `Poll`/`PollOption`/`PollVote`. API `posts/` (+ `posts/admin/`) e `polls/[id]/vote`. Admin: `/admin/news` (`AdminNewsClient`, `PostEditor`, `PollEditor`). Pubblico: `/news` e `/news/[slug]`. Widget: `PollWidget`, `LatestNewsHero`.
- **Disponibilità & convocazioni:** `MatchAvailability` (l'atleta dichiara la disponibilità per una partita) e `MatchCallup` (lo staff convoca). API `matches/[matchId]/availability` e `/callups`, più `users/me/availabilities`. UI utente: `/profilo/disponibilita` (`MieDisponibilitaClient`), raggiungibile da bottone del profilo e menu dell'header solo per chi può avere partite a cui rispondere (`showsAvailabilities` in `@/lib/matches/availabilityAudience`: atleti, genitori, staff che gioca o con figli; mai gli ospiti), esposto nella sessione come `session.user.showsAvailabilities`; UI staff: `/admin/partite/[matchId]/convocazioni` (`ConvocazioniClient`). Logica: `callupContext.ts`, `callupStats.ts`, `matchCoverage.ts`. Le partite per cui l'utente (e i figli) può dichiarare la disponibilità le calcola solo `loadMyAvailabilityMatches` in `myAvailabilities.ts`, condiviso da pagina, API e contatore. In un'amichevole interna un giocatore sta su un solo lato: la PUT `/callups` lo toglie dall'altro. **Prima della partita** si convoca chi ha detto di sì e chi non ha risposto (in elenco col chip "Non ha risposto"; "Tutti" seleziona solo i sì); chi ha detto di no sta in "Non disponibili" e non si convoca finché lo staff non segna la sua disponibilità: toccando il nome, con conferma, `PUT /api/matches/[matchId]/availability/staff` salva la riga con `setByStaff`, finisce nel registro (`SET_AVAILABILITY`) e avvisa la famiglia, che in "Le mie disponibilità" legge "Segnata dallo staff" e, finché non ci sono convocazioni, può correggere (la sua risposta rimette `setByStaff` a false). **Dopo le convocazioni le risposte si chiudono** (`callupsLocked` in `@/lib/matches/availability`: basta una convocazione salvata): la PUT `/availability` risponde 409, profilo e pagina partita mostrano la risposta come testo, contatori, solleciti e promemoria non chiedono più niente. Scelta della committente: le risposte devono restare quelle che lo staff aveva davanti quando ha convocato ("non hai risposto, quindi è no"); un cambio dopo (chi sta male) passa dallo staff, che tocca le convocazioni o segna la disponibilità. Un convocato segnato "no" dallo staff resta convocabile (non blocca il salvataggio) e compare in elenco con "Ha detto di no". Le risposte si leggono e si scrivono solo con `@/lib/matches/availability` (`loadAvailabilityLookup`, `saveAvailability`: persona unica, account prima della scheda). **Avvisi di convocazione** (`MATCH_CALLUP`, `@/lib/notifications/matchNotify`): al salvataggio, prima della partita, a chi entra nella lista (mai a chi cambia lato in un'amichevole interna) e a chi ne esce (non nelle amichevoli interne, che si salvano un lato alla volta); il giocatore legge "Sei fra i convocati", i genitori "Marco è fra i convocati". Il promemoria `match-availability-reminder` smette appena ci sono convocazioni. **"Avvisa i convocati"** (pagina partita e pagina convocazioni, solo staff, prima della partita): rimanda a tutta la lista salvata l'avviso con il titolo "Promemoria convocazione" (`POST /api/matches/[matchId]/callups/notify`, `notifyAllCallups`), dieci minuti fra due avvisi (`Match.callupsNotifiedAt`, regola `canNotifyCallups` in `renotifyRules.ts`). **Distinta convocati** nella pagina partita: una card per ruolo con `RoleBadge` (due affiancate da `md`, giocatori in due colonne su telefono), ordine da `groupCallupsByRole` (`@/lib/matches/callupGroups`), riga di chi guarda con "Tu" o "Famiglia"; le azioni dello staff (`CallupsActions`: Condividi, Avvisa, Gestisci) stanno sulla riga del titolo. "Condividi" crea l'immagine per WhatsApp con `CallupsShareCard` (html2canvas, helper `shareElementAsImage` di `@/lib/shareImage`, condiviso con le squadre degli allenamenti). In home le card delle prossime partite dicono al tesserato se lui o un figlio è convocato, o se manca la sua risposta (`loadHomeCallupStatus` in `@/lib/matches/homeCallupStatus`). **Partite già giocate e storico:** la disponibilità serve per convocare solo finché la partita non è iniziata (`hasStarted` in `@/lib/matches/matchPhase`); dopo, lo staff registra chi ha giocato e tutta la rosa è selezionabile, così si inseriscono le partite vecchie. Per una partita di oltre un mese fa (`isHistoricMatch`) risultato, statistiche e MVP si salvano senza push né notifiche, badge compresi.
- **Scheda dell'avversaria:** forza complessiva (`OpposingTeam.ratingMu`, da Debole/Media/Forte), valutazione per ruolo e nota (`scoutingProfile`), con `scoutingUpdatedAt`. Sta **sulla squadra, non sulla partita**: si compila quando si vuole, anche senza averci giocato, da `/admin/avversarie` e dal "⋯" di ogni partita con un'avversaria in anagrafica (`OpponentProfileDialog`, un solo `PUT /api/opposing-teams/[id]`, allenatore compreso). Dentro ogni ruolo si possono segnalare dei giocatori (`OpponentPlayerNotes`) con **numero di maglia, iniziali (al massimo 4 lettere) e una nota: mai il nome intero**, perché sono persone di altre società, anche minori; lo impongono il campo e lo schema Zod. Regole e helper in `@/lib/matches/opponentSheet`. È solo dello staff: le letture pubbliche dell'avversaria usano `omit: OPPONENT_SHEET_OMIT` (lo controlla `routeAccess.test.ts`) e il dirigente non la riceve nel payload. **Nota di partita** (`MatchOpponentNote`, una per partita, in una tabella a parte così una riga di `Match` letta intera non la porta con sé): aprendo la scheda da una partita già iniziata, in cima c'è "Nota di questa partita" (`PUT /api/matches/[matchId]/opponent-note`, allenatore compreso), e in fondo alla scheda si rileggono le note delle altre partite, dalla più recente. La scheda si salva solo se è stata toccata, così "aggiornata il" dice quando è cambiata davvero. Per 14 giorni dopo una partita con risultato e statistiche la riga di `/admin/partite` propone "Nota sull'avversaria" (`isMatchNoteDue`), poi smette. Cambiare l'avversaria di una partita ne cancella la nota. `Match.opponentProfile` conserva le vecchie schede compilate dopo la partita: non si legge né si scrive più. **Nelle convocazioni** la scheda si rilegge nel riquadro "Avversaria" (`OpponentBriefing`: forza, ruoli fuori dalla media, giocatori segnalati, ultima nota, ultimo precedente; da lì si compila) e dà al massimo un suggerimento per ruolo (`roleHints` in `@/lib/matches/opponentBriefing`): se loro sono forti e fra i non convocati c'è qualcuno con un livello stimato nettamente più alto di un convocato (`LEVEL_GAP`), o se sono deboli e c'è chi ha giocato meno (`ROTATION_GAP` convocazioni in stagione). Il confronto è solo fra i nostri, mai con i loro; il suggerimento **non fa nomi e non entra nel calcolo della formazione consigliata**: filtra l'elenco su quel ruolo (per livello stimato o per convocazioni) e sceglie l'allenatore. Prima si guarda chi ha detto che c'è; solo se lì non c'è nessuno si guarda chi non ha risposto, e il testo lo dice ("Fra chi non ha ancora risposto…"); chi ha detto di no non si suggerisce mai. In elenco chi non ha risposto ha il chip neutro "Non ha risposto". La fisicità è solo informazione.
- **Squadra Karibu di stagione (`CompetitiveTeam.isMixed`, nome del campo storico):** ogni stagione ha una squadra "Karibu" che l'app crea da sola (`ensureClubTeam`, id fisso `karibu-<stagione>`, chiamato da `/admin/partite` per la stagione in corso). Non ha una rosa propria: gioca con **tutti i giocatori della stagione** (i tesserati delle altre squadre di quella stagione), solo amichevoli e tornei (mai `LEAGUE`, mai un girone). È **nascosta ovunque** (`/admin/squadre`, `/squadre`, archivio, sitemap, ricerca, `GET /api/competitive-teams`; il suo URL pubblico risponde 404) tranne che nel form partita dello staff, dove compare solo con tipo Amichevole o Torneo. Non si crea, modifica o elimina a mano (le API lo rifiutano: eliminarla cancellerebbe a cascata le sue partite) e non conta nel limite di 2 squadre. Nei testi per lo staff si chiama "Karibu, tutti i giocatori della stagione", mai "squadra mista". Ovunque si ricavano i giocatori di una squadra dai `TeamMembership`, passare da `@/lib/matches/mixedTeam`: `rosterTeamIds` (squadra → rose da leggere) e `withMixedTeams` (giocatore → squadre per cui può giocare). Per la Karibu nessun tesserato della stagione è "in prestito". **Stagione a squadra unica (`CompetitiveTeam.playsLeague`, solo sulla Karibu):** lo staff può decidere, stagione per stagione, che il club gioca il campionato come Karibu (interruttore in `/admin/squadre`, `PUT /api/competitive-teams/seasons/club-team`; non si spegne finché la Karibu ha partite di campionato o un girone). Allora tutto quanto sopra su "nascosta" e "solo amichevoli e tornei" non vale: la Karibu ha pagina pubblica (rosa = tutti i giocatori della stagione), card in `/squadre`, girone, partite `LEAGUE`, e in menu e in `/squadre` le altre squadre della stagione compaiono sotto di lei come "gruppi". Dell'anagrafica si scrivono solo campionato, colore (la tinta della maglia, fra tutte quelle di `palette.team`, Ardesia compresa, che resta quella di partenza), descrizione e stemma. **L'immagine di una squadra (`CompetitiveTeam.imageUrl`) è il suo stemma**: sta intera nel cerchio dell'entity hero (`OpponentCrest`, lo stesso delle avversarie, `size="lg"` con l'anello nella tinta), mai come sfondo della fascia, dove di un logo quadrato resterebbe una striscia. La rosa resta l'unione dei gruppi. **Per decidere se una squadra è visibile usare `isPublicTeam` / `PUBLIC_TEAM_WHERE`, per i limiti su campionato e gironi `isRestrictedClubTeam`, mai `isMixed` da solo**; `isMixed` resta giusto dove conta la rosa (restrizioni degli allenamenti, destinatari delle notifiche, simulatore, limite di 2 squadre).
- **Vieni a provare + luogo (UX-15):** la sezione `TryItSection` in `/contatti#vieni-a-provare` (costante `TRY_IT_HREF` in `@/lib/clubVenue`) mette in una schermata i prossimi allenamenti veri (`GET /api/sessions?upcoming=true&limit=3`), la sede, cosa portare e il modulo contatti; tutte le CTA per chi non è tesserato puntano lì (hero anonimo con `HeroSection visitor`, `JoinUsCta`, home senza allenamenti, `/squadre`). `TrainingSession.location` è facoltativo: null = sede abituale, `trainingLocation()` e `CLUB_VENUE` in `@/lib/clubVenue`; il form staff lo precompila con la sede e l'hero dell'allenamento lo mostra con un link a Google Maps (niente embed, niente cookie). Dopo l'iscrizione `RegistrationSummary` resta in cima alla pagina: i dati vengono da `GET /api/registrations?sessionId=…&mine=1`, che per chiunque abbia fatto l'accesso (GUEST compresi) restituisce solo le iscrizioni proprie e dei figli
- **Home uguale per tutti + prossima azione (UX-16):** stesso ordine di sezioni per anonimi, GUEST e tesserati (allenamenti, partite, eventi, news, "Lo sapevi", chi siamo; "Unisciti a noi" solo senza account). La sezione eventi (`ProssimiEventiHome`, dati da `loadHomeEvents` in `@/lib/homeEvents`) mostra al massimo due eventi del prossimo mese in righe compatte, la copertina solo sul primo se ce l'ha, e a chi ha fatto l'accesso lo stato delle risposte della famiglia come testo; senza eventi non c'è. Cambia solo la testa: atleti e genitori (e lo staff che gioca) hanno la hero con la foto e il saluto (`HeroSection greeting`, senza bottoni, UX-33) e la card `NextActionCard` sovrapposta al suo bordo basso (dati da `loadNextAction` in `@/lib/nextAction`, una sola azione in ordine di urgenza: disponibilità da dare, allenamento aperto a cui iscriversi o iscrivere un figlio, prossimo allenamento a cui si è iscritti, "Sei a posto"); la stessa card sta in `/profilo` sotto l'identità. **Niente doppioni:** l'allenamento di cui parla la card (o la card degli ospiti) non compare nella sezione "Prossimi allenamenti" sotto, che mostra il successivo (o sparisce se non ce n'è un altro): `HomeSessions headCard=…` lo chiede a `actionSessionId` / `onboardingSessionId`, e `loadNextAction` e `loadGuestOnboarding` sono in cache per richiesta, quindi card e sezione non raddoppiano le query. Lo staff che non gioca tiene la hero con la foto e il banner delle disponibilità. Ai tesserati niente "Vieni a provare"
- **Accoglienza account in attesa (GUEST):** la home dei GUEST non è quella istituzionale: `HeroSection greeting` (hero con la foto e il saluto per nome, senza bottoni, UX-33), sovrapposta al suo bordo basso la card "I tuoi primi passi" (`GuestOnboardingCard` + `GuestOnboardingSection`, dati da `loadGuestOnboarding` in `@/lib/guestOnboarding`: account, ruolo, primo allenamento, conferma staff), poi allenamenti prima di partite e news, niente `JoinUsCta`. La stessa card sta in cima a `/profilo`. Quando l'account diventa ATHLETE la card sparisce da sola. Date della card formattate con `timeZone: "Europe/Rome"` (render anche sul server)
- **Questionario del ruolo fuori dagli allenamenti:** `/profilo/ruolo` (`RoleQuizClient`, riusa `SportRoleQuestionnaire`) salva il suggerimento con `PUT /api/users/me/sport-role-suggestion` (409 se lo staff ha già confermato un ruolo). Il form d'iscrizione, con un suggerimento già salvato, parte dal riepilogo invece di rifare le domande
- **Notifiche in lista (UX-42):** in una riga il contenuto è il titolo e il tipo è l'occhiello. Nel DB `title` e `body` non hanno un ruolo fisso (a volte il titolo è generico, a volte è già il contenuto): la regola per tipo sta in `notificationDisplay` (`@/lib/notifications/notificationDisplay`), usata da `NotificationItem` per pagina e campanella. Un tipo nuovo va classificato lì (è un `Record` sull'enum: senza, non compila). Negli allenamenti solo "Nuovo allenamento" è un'etichetta; "Iscrizioni chiuse" e "Allenamento aggiornato" restano titolo. Niente "Segna tutte come lette" e niente timer: la pagina segna tutto come letto all'apertura, la tendina solo le notifiche che mostra; a schermo il segno "non letta" resta finché pagina o tendina sono aperte
- **Chi siamo (UX-36b):** valori e storia del club stanno in due pagine, la home e `/il-club`, per scelta del committente. Sono gli stessi componenti (`ClubValues`, `ClubHistory` in `@/components/common/`) con gli stessi testi (`home.values`, `home.storia`): un testo si cambia una volta sola, mai copiarlo in un'altra chiave. Il numero degli iscritti è testo del club ("oltre 80"), non si calcola dal database. Chi ha un account e una scheda figlio collegata è una persona sola nelle scelte "per chi?": `splitOwnChild` in `@/lib/registrationSubjects` (form d'iscrizione e card "prossima cosa da fare"). `/squadre` parla solo di squadre; nel menu Squadre la lista è "Tutte le squadre" e "Chi siamo" porta a `/il-club`
- **Luogo e calendario di una partita (UX-50):** il luogo si calcola solo con `matchLocation()` di `@/lib/clubVenue` (casa: `venue` o sede del club; trasferta: `venue` o indirizzo dell'avversaria, e se dell'avversaria si sa solo la città "Nove, indirizzo da confermare" senza link a Maps; senza dati "Luogo da confermare", mai "Casa" da solo), condiviso da hero, blocco "Dove e quando" (`MatchWhereWhen`), JSON-LD, feed `export.ics` e singolo evento `GET /api/matches/[matchId]/event.ics` (stesso UID del feed). Lo stato di una partita senza punteggio (futura, in corso fino a 3 ore, risultato in arrivo) lo dice `@/lib/matches/matchPhase`. Su una partita futura chi non è tesserato non vede il lucchetto dei convocati ma "Dove e quando" e una riga con "Accedi"
- **Guida all'app (`/guida`):** le basi di tutto quello che genitori e atleti possono fare, in linguaggio facile. I testi stanno in `@/lib/content/guide.ts` (`getGuide(locale)`, it e en, come `faqs.ts`), l'interfaccia in `pages.guida`. Ogni capitolo ha un'ancora uguale nelle due lingue (`/guida#notifiche`), che apre il capitolo da sola: serve a rispondere a una domanda con un link. Il capitolo "Installare" (`GuideInstall`) è il posto fisso dell'installazione, perché il banner `InstallPrompt` dopo tre comparse non torna. **Quando cambia un flusso o un'etichetta citata fra virgolette, si aggiorna il capitolo in tutte e due le lingue**; `guide.test.ts` tiene allineati capitoli e link, controlla che ogni link porti a una pagina esistente e che ogni etichetta citata esista nei dizionari. L'evento di installazione è uno solo, condiviso con il banner: si usa con `runInstallPrompt` di `@/lib/installPrompt`, e il banner non compare su `/guida`. Niente screenshot, per scelta: invecchiano; ogni capitolo ha un bottone che porta al punto giusto dell'app
- **Gironi e import dal foglio EISI:** `/admin/gironi/[groupId]` è un solo calendario per giornata con le nostre partite (`Match`, si gestiscono in Partite: la riga apre quello che manca) e quelle fra avversarie (`GroupMatch`), più classifica e squadre (`@/components/admin/girone/`, `buildCalendar` in `@/lib/groups/gironeCalendar`). "Importa dall'EISI" (solo admin, `POST /api/groups/[groupId]/sheet-import`, `apply: true` per salvare) ha due fonti con lo stesso piano di import. **Dalla stagione 2026-27 il sito eisi.it** (WordPress + SportsPress, API REST pubblica `eisi.it/wp-json/sportspress/v2`: `fetchEisiLeagues` / `fetchEisiLeague` in `@/lib/groups/eisiSite`, la `GET` della stessa rotta elenca i gironi, la gara si identifica con l'id dell'evento; il campo `day` del sito non si usa perché incoerente). **Fino al 2025-26** il foglio Google pubblicato dall'EISI (`sheetCsvUrl` accetta solo docs.google.com e ricostruisce l'URL CSV; parser in `@/lib/groups/eisiSheet`, fixture vere 2025-26 in `fixtures/`), propone gli abbinamenti dei nomi (`suggestTarget`: "Karibù Kapuleti" → Kapuleti) e calcola il piano in `@/lib/groups/sheetImport`: le partite già inserite si riconoscono per squadre e data vicina (45 giorni) e si completano; un punteggio diverso da quello salvato è un conflitto e resta quello salvato, salvo spunta. **Casa o trasferta lo dice il campo di gioco, non l'ordine delle squadre** (sul sito siamo spesso scritti per primi e si gioca fuori, anche su campi neutri): `isClubVenue` di `@/lib/clubVenue` (Montecchio, Gino Cosaro, via del Vigo) = in casa, ogni altro campo = trasferta, e solo senza campo vale l'ordine. Le "giornate" del foglio sono blocchi di dieci gare: le giornate si ricalcolano (`assignMatchdays`, in ordine di data, ogni squadra al più una volta). L'import non manda notifiche; se cambia un risultato ricalcola rating e badge. Nel campionato in corso le gare future entrano senza punteggio (le nostre diventano partite in programma, con disponibilità e promemoria come se inserite a mano), quelle senza data si segnalano e restano fuori, e un import successivo completa: una gara rinviata di mesi si ritrova perché le due squadre si incontrano una volta sola; "Tieni le giornate già salvate" non riscrive le giornate corrette a mano. **Classifica** (`computeStandings` in `@/lib/season/standings`, regole EISI ricavate dalla classifica ufficiale e verificate in `standings.test.ts` sul Gold 2025-26): vittoria 3, sconfitta 1 (pareggio 2, non capita), a pari punti la classifica avulsa degli scontri diretti (punti, poi quoziente canestri), poi il quoziente totale. Il forfait (0 punti) non è registrato: vale come sconfitta
- **MVP partita:** `MatchMvp` + `matches/[matchId]/mvps`, scelti solo dallo staff (il voto delle famiglie è stato scartato dal committente, UX-58). La classifica marcatori (`/marcatori`) mostra anche conteggio MVP stagionale e % di realizzazione.
- **Dopo la partita (UX-58):** la pagina di una partita con risultato non ha schede ma sezioni in quest'ordine: tabellino, "Per te" (`#per-te`, solo tesserati con un giocatore della famiglia in partita: `loadForYouRows` in `@/lib/matches/afterMatch`), MVP, foto, statistiche, convocati, precedenti e classifica, "E adesso" (prossima partita della squadra o prossimo allenamento, più la condivisione: `loadNextUp`). I traguardi "di questa partita" si calcolano con `badgesUnlockedByMatch` (`@/lib/rating/badgesOfMatch`), perché `EarnedBadge` non dice con quale partita sono arrivati. Le statistiche avvisano una volta sola per persona, con i traguardi dentro (la rotta chiama `reconcilePlayerBadges` con `notify: false`). In home, dal venerdì al martedì alle 23:59, la sezione partite apre con i risultati del fine settimana (`weekendResultsWindow` in `@/lib/matches/weekendResults`)
- **Badge / traguardi:** definizioni in `src/lib/rating/badges.ts` (`computeBadges`, `computeBadgeState` con avanzamento "prossimi traguardi"). Persistenza in `EarnedBadge` (User **o** Child, una riga per badge sbloccato). Il servizio `src/lib/rating/badgeService.ts` (`loadBadgeInput`, `reconcilePlayerBadges`) ricalcola, persiste i nuovi e notifica (in-app `BADGE_UNLOCKED` + push) il giocatore — o il **genitore** per i figli. Agganciato a `matches/[matchId]/stats` (senza avviso proprio: i traguardi entrano nell'avviso delle statistiche, UX-58) e `/mvps` dopo la risposta, con `inBackground` da `@/lib/background`. UI: `BadgeShowcase` (in `components/rating/`) usato dal profilo pubblico (`/giocatori/[slug]`) e dal proprio profilo (`/profilo`, anche per i figli). **Dopo il deploy eseguire una tantum `POST /api/admin/badges/backfill`** (admin) per popolare `EarnedBadge` dallo storico **senza notifiche**: salta questo passo e la prima modifica stats di un giocatore già "decorato" gli notificherebbe in blocco tutti i badge storici. **Traguardi degli allenamenti (UX-59):** categoria `allenamenti` (1, 10, 25, 50 presenze, "Mese pieno", "Stagione fedele"), calcolati dalle sole presenze segnate (`attended = true`) sugli allenamenti con le presenze segnate a cui la persona poteva iscriversi con la squadra di quel giorno (`loadTrainingRecords` in `badgeService.ts`); si ricalcolano al salvataggio delle presenze con `reconcileTrainingBadges` (`@/lib/rating/trainingBadges`), senza avvisi per gli allenamenti di oltre un mese fa. **Anche per questi, dopo il deploy, il backfill va eseguito prima che qualcuno salvi delle presenze**, altrimenti alla prima chiusura di un allenamento ogni atleta riceve in blocco i traguardi dello storico. L'avviso `BADGE_UNLOCKED` porta al traguardo nel profilo (`badgeNotificationUrl` in `@/lib/rating/badgeShare`: `/profilo#traguardo-<id>`, per i genitori la scheda Famiglia), dove "Condividi" (`BadgeShareButton` + `BadgeShareCard`, solo in `/profilo`, mai sul profilo pubblico) crea nel browser l'immagine 1080 × 1350 con il solo nome di battesimo; il link è il profilo pubblico o, per un minore o chi non ne ha uno, la home, con la campagna `traguardo`.
- **"La tua stagione" (UX-60):** riepilogo personale di fine stagione in `/profilo/stagione/[season]` (`SeasonRecapView`), privato: la persona e i genitori (`?per=<scheda figlio>`) dopo che l'admin l'ha pubblicato da `/admin/squadre` (`SeasonRecapPublishPanel`, `POST`/`DELETE /api/competitive-teams/seasons/recap`, campo `Season.recapPublishedAt`); prima, e per chiunque, solo allenatori e admin ("Anteprima riepilogo" nella scheda utente, `?utente=`). Agli altri 404. Calcoli puri in `@/lib/season/seasonRecap` (`buildSeasonRecap`, `recapAccess`), query in `loadSeasonRecap.ts`. **Regola di tono: nessun confronto con gli altri**, ogni numero è della persona e una voce a zero non compare; la quota di presenze si mostra solo se è alta. I traguardi della stagione si **ricalcolano** (`badgesOfSeason`), mai da `EarnedBadge.unlockedAt` (per lo storico è il giorno del backfill). Avviso `SEASON_RECAP` (`announceSeasonRecaps`) solo a chi ha presenze o partite nella stagione e ai genitori, con la spunta "Avvisa"; immagine 1080 × 1920 `SeasonRecapShareCard` con il link alla home (`utm_campaign=stagione`), mai alla pagina personale. In `/profilo` "Le tue stagioni" (`SeasonRecapLinks`); la card "prossima cosa da fare" la propone per 30 giorni al posto di "Sei a posto". Da aprile la dashboard admin conta gli allenamenti senza presenze segnate (`countUnmarkedTrainings`)
- **Giochi del club (UX-61):** `/giochi` con il quiz del Baskin (per tutti, anche senza account) e il pronostico della partita (solo tesserati). Per divertirsi: **niente tempo, niente classifiche di persone, mai i nomi di chi ha pronosticato** (scelta del committente), solo risultati personali e numeri. **Quiz (UX-67):** più quiz, creati e gestiti dall'admin in `/admin/giochi/quiz` (sezione `adminOnly`): `Quiz` (titolo, descrizione, inglese facoltativo, `visibility` come gli altri giochi, `position`) e `QuizQuestion` (tre risposte, quella giusta, spiegazione, livello `EASY`/`MEDIUM`, argomento da `QUIZ_TOPICS` in `@/lib/content/baskinQuiz`, testi inglesi facoltativi ma tutto o niente, stato `DRAFT`/`APPROVED`, contatori `shown`/`correctCount` senza persone). Il quiz del Baskin ha id e slug `baskin` (le sue 40 domande sono entrate nel database con la migration, tutte in prova). **Nel gioco entrano solo le domande approvate, in inglese solo quelle tradotte**; **le domande per partita le sceglie l'admin per ogni quiz** (`Quiz.questionCount`, da 3 a 10, 5 di partenza; il 60% facili, `roundShape`; si cambia dalla pagina delle domande con `QuizLengthControl`, che salva subito dopo una conferma, o da "Modifica…"): un quiz si accende solo con almeno 8 domande approvate e comunque 3 in più di una partita (`minApprovedToEnable`, controllato dalla PUT anche quando si alza il numero su un quiz acceso), e cambiare il numero azzera le migliori partite di quel quiz; si mostra solo con una partita intera nella lingua di chi guarda (`quizAccess`), e allo staff un quiz spento si apre in anteprima con anche le domande in prova (non conta e non salva). Regole pure in `@/lib/games/quizRules`, letture in `loadGameSettings.ts` (`loadQuizSummaries`, `loadQuizBank`, stessa cache con il tag `game-settings`: ogni scrittura del pannello passa da `afterQuizWrite`, che la svuota e scrive il registro). Lo stato del gioco "quiz" per menu, sitemap e `/giochi` è quello del quiz più aperto (`quizGameVisibility`); `PUT /api/admin/games/quiz` risponde 400. Una regola o un fatto che cambia su `/il-baskin` o nella storia del club va controllato anche nelle domande. **Chi vede ogni gioco lo decide l'admin in `/admin/giochi` (UX-66)**: `GameSetting` (una riga per gioco, senza riga vale il default), regole pure in `@/lib/games/gameSettings` (`GAME_RULES`: il quiz spento, solo tesserati o per tutti; pronostico e simulatore solo spenti o dei tesserati, **mai per tutti**, nemmeno dall'API), lettura con `loadGameSettings()` di `@/lib/games/loadGameSettings` (in cache con il tag `game-settings`, svuotata da `PUT /api/admin/games/[game]`: mai una query diretta a ogni pagina). `gameAccess(stato, ruolo)` dice `play`, `preview` (spento, ma allenatori e admin lo provano), `members` (anonimo o ospite su un gioco dei tesserati) o `hidden`; la usano `/giochi`, le pagine dei giochi, la pagina partita, la home, il profilo e le API del pronostico e del simulatore (spento = 404). La voce "Giochi" del menu (`showsGamesInMenu`, dal layout) c'è se chi guarda ne gioca almeno uno; sitemap e indicizzazione di `/giochi` e `/giochi/quiz` solo con il quiz per tutti (`gamesAreIndexable`). Il quiz del Baskin resta spento finché il club non approva le domande dal pannello. Il simulatore sta in `/giochi/sfida` (`/squadre/sfida` rimanda lì con gli stessi parametri). Regole in `@/lib/games/quiz`: ogni partita nasce da un codice, seme del PRNG di `@/lib/seededRandom` (lo stesso della generazione delle squadre), e le domande già fatte si ricordano sul dispositivo (`localStorage`, `quizSeenStorageKey`), con facili e medie che girano ognuna per conto suo (`nextSeen`), così si passano tutte prima di rivederne una; "Sfida un amico" (`/giochi/quiz/<slug>?sfida=<codice>&p=<punteggio>`, campagna UTM `quiz`) manda le stesse 5 domande, finché le domande approvate non cambiano; `/giochi/quiz` senza slug porta al quiz del Baskin. Migliore partita in `QuizBest` (persona e quiz, solo tesserati), partite completate in `GameDailyStat` con il gioco `quiz:<id del quiz>` (giorno, gioco, numero; mai chi); `POST /api/games/quiz/played` riceve le risposte e le ricontrolla sul server. **Pronostico:** `MatchPrediction` (uno per account e partita), regole in `@/lib/games/prediction` (`predictionWindow`: apre 3 giorni prima, chiude all'orario d'inizio, mai nelle amichevoli interne), letture in `@/lib/games/loadPredictions`; `GET/PUT /api/matches/[matchId]/prediction`, 409 fuori dalla finestra. **I totali non escono mai prima dell'inizio** (né nella pagina né nella GET), e mai con i nomi. Si fa nella pagina della partita (`MatchPredictionCard`, `#pronostico`), la home lo propone sulla card della partita ("Fai il tuo pronostico"), il profilo dice "Pronostici giusti in questa stagione"; nessuna notifica. Mai livello stimato, probabilità o "favorito" vicino al pronostico. In `/admin/metriche` la sezione "Giochi" (`loadGameMetrics`), solo per curiosità. **Pagina `/giochi` (UX-68):** una griglia di card (`GameCard` + disegno SVG `GameArt`, testata `heroGradient.cardHead`), una per gioco: titolo e una riga sola (record personale, partita del pronostico, "Accedi per giocare"), niente paragrafi. Due colonne da tablet, tre da desktop solo quando le card riempiono le righe (`gamesGridColumns`). Un gioco dei tesserati, a chi non lo è, ha il lucchetto e porta all'accesso; un gioco spento, allo staff, sembra spento (disegno in grigio, freccia neutra, mai la parola "spento") e sta in fondo. Il disegno di un quiz lo sceglie l'admin da un elenco chiuso (`Quiz.art`, `QUIZ_ARTS` in `@/lib/games/gameArt`), niente immagini caricate. **Sfida (`/giochi/sfida`, UX-69):** si apre con una partita pronta e si gioca con un tocco; due schede, "Partita intera" (4 tempi, di partenza) e "Sei contro sei", e due modi di fare le squadre, "Squadre della stagione" (nome e tinta veri) e "Tutti mescolati" (divisione a caso per ruolo e genere, mai per livello; nomi casuali da `simulator.names` e i colori delle casacche, eccezione chiusa della palette). Si cambia per sostituzione: il pannello dei cambi mostra solo chi lascia valida la formazione e una riga sul perché degli altri, quindi niente checklist delle regole. Nella partita intera ognuno gioca almeno un tempo e non c'è un massimo (il pivot unico gioca tutti e quattro i tempi; il generatore fa riposare chi può), quindi a una squadra basta poter fare una formazione valida. Se "Squadre della stagione" non si può fare, l'avviso dice quale squadra non basta e perché (`seasonShortfall`, `rosterShortfall`). Logica pura in `@/lib/games/sfida` (`randomLineup`, `quarterPlan`, `swapOptions`) e `sfidaState` (stato e link condiviso `?m=&g=&s=&na=&nb=&ta=&tb=&a=&b=` o `qa`/`qb`); il nome scritto a mano viaggia nel link (20 caratteri). Il calcolo resta sul server: `runSimulation` (sei contro sei, con probabilità) e `runMatchSimulation` (4 tempi, solo punteggi: niente probabilità per tempo, che confrontate direbbero il livello di una persona). Chi non ha un ruolo Baskin non entra nella Sfida. **Quiz da giocare (UX-70):** una card per domanda con la testata grafite (il disegno del quiz e 5 tacche: arancio quella di adesso, verde o rossa con spunta o croce quelle fatte), la domanda grande e tre risposte A/B/C da toccare: **un tocco è la risposta**, niente "Conferma" né "Indietro", e niente link "Scopri di più" (portava fuori dal gioco: tolto anche dal pannello e dal database). Il risultato è un tabellone col punteggio grande. La frase sotto il punteggio (tre varianti per fascia: tutte giuste, almeno il 60%, sotto) e il messaggio di "Sfida un amico" escono a caso fra le varianti dei dizionari (`tonePerfect1`…, `waWithScore1`…), scelte dal codice della partita con `pickVariant`: ricaricando la pagina non cambiano. Le frasi sono informali ma facili ("Ne sai a pacchi!"), scelte del committente. Nessun sottotitolo sotto il titolo. **Anteprima dello staff** (quiz o Sfida spenti): il chip neutro "Anteprima" (`PreviewChip`) nello slot `action` della fascia, mai una frase; nell'anteprima del quiz le domande non ancora approvate hanno il chip "In prova" (`QuizQuestion.draft`). **Pannello dei quiz (UX-71):** un quiz spento con abbastanza domande approvate si pubblica con "Pubblica" (azione della riga in `/admin/giochi/quiz` e bottone nella pagina delle domande, `QuizPublishDialog`: solo tesserati o per tutti), uno acceso si spegne con "Spegni". Stato del quiz e della domanda con `QuizStateChip` / `QuestionStateChip`: chip pieno nel nero del marchio per acceso e approvata, tratteggiato per spento e in prova (stati, quindi neutri, mai verde); le domande in prova hanno anche la card tratteggiata. Ogni domanda mostra le tre risposte, con la giusta segnata (spunta verde e "giusta"), e la spiegazione, senza aprire "Modifica"
- **Playbook (UX-72, prima "Lavagna"):** esercizi e schemi animati. Due macrocategorie ricavate dal tipo (`drillCategory` in `@/lib/board/category`): **esercizi** (Riscaldamento, Esercizio) e **schemi** (Attacco, Difesa, Transizione, Rimessa), il nostro gioco da partita. **Un esercizio può essere pubblico, per scelta esplicita** (`Drill.visibility`, `MEMBERS` di default, "Rendi pubblico" nel pannello): allora lo vede chiunque, anche su Google (pagina indicizzabile, in sitemap); **uno schema è sempre e solo dei tesserati**, anche se il dato dicesse altro (`effectiveVisibility`, `PUBLIC_DRILL_WHERE`; la rotta rifiuta "pubblico" su uno schema e lo toglie se un esercizio diventa schema). Lo staff li disegna in `/admin/playbook` (schede Esercizi e Schemi; editor `DrillEditor`: si spostano le pedine passo dopo passo, **le frecce non si disegnano**: movimento, palleggio, passaggio e tiro si ricavano da due passi con `deriveArrows`, solo il blocco è a mano). Pubblico: `/playbook/esercizi` (per tutti, con i soli esercizi pubblici a chi non è tesserato), `/playbook/schemi` (tesserati, `noindex`; agli altri l'avviso), dettaglio `/playbook/[slug]` (gli slug `esercizi` e `schemi` sono riservati), `/playbook` porta agli esercizi. Voce "Playbook" nel menu "Il Baskin" per i tesserati, e per tutti appena c'è un esercizio pubblico (`loadPublicExerciseCount`, in cache col tag `playbook`, svuotata da ogni scrittura). Negli allenamenti: "Cosa facciamo oggi", scaletta da "Scaletta" in `/admin/allenamenti`. **Le pedine sono posti (ruoli), mai persone**: niente nomi nel contenuto; i nomi li mette `trainingPieceNames` dalle squadre dell'allenamento, che arrivano già solo ai tesserati (`assignSlots`, seme `sessionId:drillId`, scambi dello staff in `TrainingDrill.assignments`, scritti con `placeAthlete`). Modelli `Drill` (contenuto JSON in metri, validato da `drillContentSchema(court)` in `@/lib/schemas/drill`) e `TrainingDrill`; uno usato in un allenamento si archivia, non si elimina. Campo in metri unico per il sito in `@/lib/board/court` (lo legge anche lo schema di `/il-baskin`); disegno `BoardSvg`, visore `DrillPlayer` (`@/components/board`), logica pura in `@/lib/board/`. Fuori dalla ricerca globale. Mancano ancora i settori del canestro laterale alto
- **Tema chiaro/scuro:** `ThemeContext` + `lightTheme`/`darkTheme` in `theme.ts`. Lo switch è nel menu utente (header) e nel drawer mobile. Usare sempre token semantici del tema (`text.primary`, `background.paper`, …): i colori hardcoded rompono il dark mode.
- **Eventi pubblici + RSVP:** il modello `Event` (con `slug` e `imageUrl`) è esposto pubblicamente su `/eventi` (lista prossimi/passati) e `/eventi/[slug]` (dettaglio con copertina, mappa, descrizione). RSVP via `EventAttendance` (status `GOING|MAYBE|NOT_GOING` + `note`, una riga per persona: User, Child o esterno). **In famiglia risponde uno per tutti:** `EventRsvp` mostra la famiglia di chi guarda (`loadFamily` in `@/lib/eventFamily`: figli, scheda figlio propria, genitori, fratelli, altro genitore, ricavati da `ChildGuardian` e `Child.userId`), e chiunque ne fa parte risponde per tutti, adulti compresi, con un solo salvataggio `PUT /api/events/[eventId]/rsvp` (`saveFamilyRsvp` in `@/lib/eventRsvp`). Ogni persona ha **una sola riga**, condivisa: per chi ha sia scheda figlio sia account la riga canonica è quella della scheda (`childId`), una vecchia riga sull'account si legge come ripiego e si cancella al salvataggio. `respondedById` dà il "Risposto da …"; si riscrivono solo le righe cambiate. **Opzioni** (`EventOption`: sessione/pasto/pernotto, dall'admin nel dialog evento): **indipendenti dalla presenza** (`EventOptionSelection`), si può venire all'evento senza il pranzo o solo al pranzo (No + Pranzo); Il modulo (`EventRsvp`) ha una scheda per persona con una domanda Sì/No per riga (presenza all'evento, poi ogni extra): **niente "Forse"** (resta nei dati per le risposte vecchie e nel riepilogo staff), e chi risponde all'evento deve rispondere anche a ogni extra, così "No al pranzo" e "non ci ho pensato" non si confondono; nei dati un extra non scelto da chi ha uno stato vale No. Il totale di un extra lo danno le risposte (niente campo "per quanti"). **Esterni** (`EventGuest`, +1 di chi non è nell'app, nome facoltativo): solo se lo staff li ammette (`Event.allowGuests`, massimo `maxGuests` per chi risponde). Li vede e modifica **solo chi li ha aggiunti** (e lo staff), non il resto della famiglia: scelta del committente, quindi due genitori possono aggiungere la stessa persona e lo si vede solo dal riepilogo staff. **Riepilogo staff:** in `/admin/eventi` la colonna "Risposte" apre `EventResponsesDialog` (totali, filtro per extra, elenco con note ed esterni, avviso sui possibili doppioni fra esterni, filtro "Solo chi gioca" = chi ha un ruolo Baskin anche se nell'app è un genitore, con i Ci sarò per ruolo) con "Scarica CSV"; lo stesso elenco sta nella pagina dell'evento per staff e direzione (`EventResponsesPanel`). L'elenco è uno solo, `EventResponsesList`, con due viste: **per famiglia** (di partenza: un riquadro per famiglia, al posto del suo ruolo più basso, dentro prima chi gioca in ordine di ruolo) e **per ruolo** (ogni giocatore una volta, con i parenti che giocano); ordini in `@/lib/eventResponsesView`. Si scrive solo chi non viene, mai "Ci sarò" su ogni riga; dati da `GET /api/events/[eventId]/responses[?format=csv]` (staff, `summarizeResponses` in `@/lib/eventResponses`, CSV con `@/lib/csv`). API vecchie `PUT /api/events/[eventId]/attendance` e `/selections` restano per le pagine ancora aperte; `PUT/GET /api/events/[eventId]/options` (staff, replace in blocco). Alla creazione l'evento notifica push + in-app (`NEW_EVENT`). Gli URL risolvono `slug OR id` (eventi vecchi senza slug funzionano via id; lo slug viene generato alla creazione/modifica). Il dialog del calendario linka al dettaglio pubblico.
- **Ricerca globale:** `GET /api/search?q=` cerca su giocatori, squadre, avversarie, news, eventi (rate-limited, `q ≥ 2`). **Privacy:** esclude account `GUEST` e i minori (User: età < 18 da `birthDate`, senza data = adulto; `Child`: minore salvo una data che provi il contrario). UI `GlobalSearch` (icona nell'header, dialog con risultati raggruppati, React Query debounced).
- **Tutela dei minori sulle superfici pubbliche:** chi non è tesserato (anonimo o `GUEST`) non vede i minori su `/marcatori`, rose squadra, dettaglio partita, `/giocatori/confronta` e nelle GET di partita, statistiche, MVP, convocazioni e squadra; il profilo pubblico di un minore risponde 404 e la sua immagine OG è generica. Le immagini condivisibili con cache CDN pubblica (il tabellino `/api/matches/[matchId]/tabellino`) sono uguali per chiunque le chieda e quindi **non contengono mai minori**, nemmeno se le genera un tesserato. I tesserati vedono tutto. Gli adulti mantengono il ruolo Baskin pubblico (decisione del committente, settembre 2026). Regole in `@/lib/minors`: per le liste usare `publicSubjects(items, viewerIsMember)`, che filtra i minori e **toglie sempre `birthDate`**: la data serve solo a decidere e non deve mai arrivare al client, nemmeno per gli adulti. Ogni nuova superficie che mostra giocatori per nome deve passare di qui
- **Strumenti staff per preparare i dati (backfill):** (1) **Nuovo figlio** in `/admin/utenti/nuovo-figlio` (`AdminNuovoFiglioClient`, `POST /api/admin/children`): lo staff sceglie il genitore e crea il figlio collegato; `?parentId=` preseleziona il genitore (link "Aggiungi figlio" nella scheda utente). Un genitore GUEST può essere promosso a PARENT nello stesso passo; il consenso del genitore è una dichiarazione dello staff, senza spunta `parentalConsentAt` resta null. (2) **Gestione iscritti** (`ManageParticipantsDialog`, `POST /api/sessions/[sessionId]/registrations`), dal pulsante "Gestisci" del roster e da "Iscritti" nelle card di `/admin/allenamenti`: iscrive utenti o figli anche ad allenamenti passati o chiusi, senza finestre temporali né restrizioni, e con "Segna presente" attivo di default se l'allenamento è iniziato; si toglie con `DELETE /api/registrations/[regId]`. Ricerca persone condivisa: `GET /api/admin/people` + `usePeopleSearch`. Entrambe le azioni finiscono nell'audit (`CREATE_CHILD`, `ADD_REGISTRATION`). **`/admin/allenamenti` è l'unico posto per gestire un allenamento** (UX-14): tre schede, **Prossimi** (`AdminUpcomingList`: iscritti → iscrizioni aperte/chiuse → squadre), **Da completare** e **Conclusi** (`AdminAllenamentiClient`, con `TrainingCloseForm`), più "Nuovo allenamento" (`AdminSessionForm`) e, su ogni allenamento, Modifica/Elimina (`SessionActions`, `SessionEditDialog`). Accetta `?sezione=`, `?apri=<id>` e `?modifica=<id>`. La pagina pubblica `/allenamenti` e le card della home hanno per lo staff solo "Gestisci" verso l'admin; il vecchio `/allenamenti?edit=<id>` reindirizza. Le squadre si gestiscono con `AdminSessionTeams`: generazione automatica, composizione a mano (squadre vuote + gruppo "Da assegnare" nell'editor di `TeamDisplay`) e spostamenti. La POST `/api/teams/[sessionId]` esclude chi è segnato assente (i non segnati, `attended` NULL, restano: in SQL `NOT { attended: false }` li scarterebbe) e non notifica "Squadre pronte" se l'allenamento è già finito. **Chiusura di un allenamento** (UX-13): una riga chiusa per allenamento, se ne apre una alla volta; dentro `TrainingCloseForm` presenze con due bottoni Presente/Assente (nessuno = non segnato, niente stati ciclici), squadre, punteggi delle partitelle e un solo salvataggio ("Salva e concludi" / "Salva senza concludere"). Le presenze si salvano in blocco con `PUT /api/sessions/[sessionId]/attendance`; i risultati passano ancora dalle API `match-results` (ricalcolano il TrueSkill). Logica pura in `@/lib/trainingClose`
- **Chi ha un profilo pubblico:** regola unica in `@/lib/publicProfile`. Mai i `GUEST`; i `PARENT` solo se hanno un ruolo Baskin **e** almeno una partita ufficiale giocata (`PlayerMatchStats`); tutti gli altri sì. Vale per `/giocatori/[slug]` (404), immagine OG, confronto, ricerca e sitemap (`publicProfileUserFilter()`). Le liste che linkano i profili (rose, convocati, iscritti, compleanni) passano l'utente da `withProfileLink` (select con `PUBLIC_PROFILE_SELECT`): `slug` null = nome senza link. La data di nascita non compare su nessun profilo pubblico. Eccezione: lo staff (COACH+) apre anche i profili non pubblici (banner "non pubblico", niente condivisione, `noindex`) dal pulsante "Profilo" nel dialog di `/admin/utenti`, e su ogni profilo utente vede la sezione "Figli" con i link ai profili dei figli
- **TrueSkill visibile solo a COACH e ADMIN:** il simulatore `/giochi/sfida` è per tutti i tesserati (se l'admin non l'ha spento, UX-66), ma il calcolo avviene sul server (`POST /api/simulator`, `runSimulation` e `runMatchSimulation` in `src/lib/rating/simulatorServer.ts`) e il client riceve solo probabilità e punteggio (nella partita intera solo i punteggi). Le formazioni sono validate lato server con le regole Baskin, così non si ricava il rating di una singola persona con un uno contro uno. Mai `ratingMu`/`ratingSigma` nelle risposte ai non-staff (`omit` nelle rotte dei figli), e `withoutRatings()` da `@/lib/season/teamGenerator` sulle squadre degli allenamenti, sia al salvataggio sia in lettura
- **Squadre degli allenamenti = dati nominativi:** il JSON `TrainingSession.teams` contiene nome, ruolo e genere di ogni atleta. `/api/sessions`, `/api/sessions/[id]`, `/api/teams/[sessionId]`, la home e `/allenamenti` lo passano solo ai tesserati; per gli altri `teams` è `null`. Lo stesso vale per `TrainingMatchResult.rostersSnapshot` (roster congelati delle partitelle, per il TrueSkill): non esce mai dalla GET dei risultati, che restituisce solo i punteggi
- **Suggerimenti:** modelli `Suggestion` + `SuggestionNote`. Gli utenti autenticati inviano un suggerimento (`POST /api/suggestions`), lo staff li gestisce da `/admin/suggerimenti` (`AdminSuggerimentiClient`, `SuggestionCard`, `SuggestionThread`; API `suggestions/[id]` e `notes/`). Una `SuggestionNote` è una **nota interna** (solo staff) o una **risposta all'autore** (`isReply`): la risposta arriva all'autore con una notifica `SUGGESTION` e si legge in `/profilo/suggerimenti` come "Lo staff", senza il nome di chi l'ha scritta; le note interne non escono mai verso l'autore (`loadMySuggestions`). Scrivere su un suggerimento `NUOVO` lo porta a `LETTO`. Le regole stanno in `@/lib/suggestions/`: `adminSuggestion.ts` decide cosa vede lo staff (`ADMIN_SUGGESTION_SELECT` + `toAdminSuggestion`: **`userId` non arriva mai al client dello staff**, al suo posto c'è il booleano `canReply`), `suggestionNotify.ts` costruisce gli avvisi, `mySuggestions.ts` legge i propri. L'autore (`userId`) non è mai esposto in UI
- **Metriche d'uso (`/admin/metriche`):** calcolate dai dati già nel database, senza tracciamento aggiuntivo: il piano Vercel Hobby non registra eventi personalizzati (`track()`), quindi non aggiungerne. Calcoli puri e testati in `@/lib/metrics/adminMetrics`, query in `loadAdminMetrics.ts`. "Utenti attivi" si ricava dalla scadenza a scorrimento delle sessioni: la durata sta in `@/lib/sessionPolicy`, condivisa con `authjs.ts`, e se cambia lì la metrica resta coerente. I rapporti senza dati sono `null` ("n.d."), mai 0%. **Coinvolgimento (UX-55)**, in cima alla pagina: famiglie attive (famiglie da `groupFamilies` di `@/lib/familyLinks`, stessa regola di `loadFamily`), risposte alle disponibilità, iscrizioni fatte dalle famiglie, da contatto a tesserato, aperture delle push; query in `loadEngagementMetrics.ts`, confronto con 4 settimane prima in testo neutro (`formatMetric.ts`). Lo storico settimanale lo salva il cron domenicale `cleanup-notifications` in `WeeklyActivityStat` (dalle sessioni si sa solo l'ultimo uso). Le push si contano in forma aggregata in `PushDailyStat` (giorno, tipo, inviate, aperte, **mai una colonna di persona o dispositivo**): `recordPushSent` in `webpush.ts`, aperture da `public/sw.js` con `POST /api/push/opened`; ogni push deve avere un `type` di `PUSH_STAT_TYPE`, altrimenti non si conta. **Condivisioni (UX-56):** ogni bottone "Condividi" manda il link della pagina, mai un'immagine da sola: link da `shareUrl` di `@/lib/shareLinks` (campagne e fonti chiuse), immagini con `shareElementAsImage`/`shareImageBlob` di `@/lib/shareImage` (unica logica, con il ripiego download + messaggio negli appunti), `ShareSection` riceve il `path`. Sulle immagini l'indirizzo corto (`shortAddress`, `karibubaskin.it/...`). Gli arrivi da questi link si contano in `ShareVisitStat` (giorno, campagna, fonte, numero; `POST /api/share/visit` da `ReferralCapture`). **UTM:** i link che escono dal club si fanno con `withUtm` di `@/lib/utm` (fonti e mezzi chiusi, elenco per lo staff in `docs/workflows/link-con-utm.md`); il cookie tecnico `karibu-ref` (`ReferralCapture`) porta la provenienza nell'email del modulo contatti
- **Dati strutturati (JSON-LD):** `@/lib/structuredData` + componente `JsonLd`, che serializza neutralizzando `</script>`. `SportsOrganization` + `SportsClub` in home e in `/contatti` (nel suo `layout.tsx`), `FAQPage` su `/faq`, `NewsArticle` sulle news, `Event` sugli eventi, `SportsEvent` sulle partite. Mai markup `Person` per i giocatori. **SEO locale (UX-62):** nome, indirizzo e telefono si scrivono solo da `@/lib/clubContacts` e `@/lib/clubVenue` (footer, Contatti, JSON-LD), perché Google li confronta con la scheda Google del club; il telefono pubblico è uno, `CLUB_PHONE`. Coordinate (`CLUB_VENUE_GEO`) e link della scheda (`CLUB_GOOGLE_PROFILE_URL`) sono quelli della scheda Google esistente ("Asd Karibu Baskin Montecchio Maggiore") ed entrano nel JSON-LD. La scheda la cura il club con `docs/workflows/scheda-google.md`; il suo link "Sito web" ha `utm_source=google&utm_medium=maps`. Titoli e descrizioni delle pagine restano in italiano (Google arriva senza cookie)
- **Confronto giocatori + trend:** `/giocatori/confronta?a=&b=` mette a confronto due giocatori (partite, punti, media, %, MVP, badge) con selettore `ComparePicker` (autocomplete via `/api/search`). Il profilo pubblico mostra l'andamento punti con `PointsTrendChart` (SVG puro, niente librerie) e un pulsante "Confronta".
- **Album foto da Google Drive (UX-52):** lo staff incolla in `/admin/gallery` (scheda Album) il link di una cartella Drive condivisa con "Chiunque abbia il link"; il sito ne salva solo l'indice (`PhotoAlbum`, `AlbumPhoto`: id dei file e dimensioni), **i file restano su Drive e non passano mai da Blob**. Lettura con Drive API v3 e `GOOGLE_DRIVE_API_KEY` (`listDriveFolder` in `@/lib/gallery/drive`), solo alla creazione, su "Aggiorna" (`syncAlbum` in `albums.ts`) e nel cron `gallery-sync`, che ogni mattina rilegge gli album degli ultimi 30 giorni (`syncRecentAlbums`: un album che fallisce non ferma gli altri, dopo 20 secondi non ne inizia di nuovi); mai al caricamento di una pagina. Le immagini le serve Google già ridimensionate: l'URL si costruisce **solo** con `drivePhotoUrl(fileId, larghezza)` (formato non documentato: se cambia si interviene lì), sempre in un `<img>` con `referrerPolicy="no-referrer"` (con il `Referer` di localhost Google risponde 429), mai `next/image` (centinaia di foto per album consumerebbero la quota Vercel). **Visibilità per album** (`AlbumVisibility`): `MEMBERS` di default, `PUBLIC` solo per scelta esplicita; chi vede cosa lo dicono `canSeeAlbum` e `visibleAlbumWhere` in `albumRules.ts`. A chi non è tesserato un album riservato non compare in `/gallery` (solo la riga "Altri album sono visibili ai tesserati"), la sua pagina mostra titolo e "Accedi" senza nessuna foto nel payload, ha `noindex` e non entra in sitemap. "Solo tesserati" non è segretezza: la cartella Drive resta aperta a chi ha il link, e il form lo dice. La creazione chiede la spunta "Ho il permesso di chi ha scattato le foto" (rifiutata anche dall'API, registrata nell'audit `CREATE_ALBUM`). Una foto nascosta dallo staff resta nascosta dopo ogni "Aggiorna" (il sync non ricrea le foto rimaste: `planPhotoSync`). Se la cartella non risponde più l'album prende `unreachableAt` e sparisce dal pubblico senza perdere l'indice. Pubblico: `AlbumCards` in `/gallery`, `/gallery/[slug]` con `AlbumPhotoGrid` (righe giustificate con le proporzioni vere) e `Lightbox`, condiviso con i post Instagram. Un album lungo si sfoglia a **pagine da 60** con il numero nell'URL (`?pagina=4`; regole in `albumPages.ts`, controlli in `AlbumPagination`): niente scorrimento infinito né "Mostra altre", perché il footer con gli sponsor deve restare raggiungibile e la pagina è un punto a cui tornare. Il lightbox scorre tutte le foto dell'album e alla chiusura porta la griglia sulla pagina della foto. Nel lightbox "Scarica" salva l'originale direttamente da Google (`driveDownloadUrl`, link con `rel="noreferrer"`); l'album intero si scarica da Drive ("Scarica tutto da Drive"), mai con uno zip fatto dal nostro server. `eventId`/`matchId` collegano l'album a un evento o a una partita (al più uno). **Fase 2 (UX-57):** sulle pagine di partita ed evento la fascia "Foto" (`AlbumStrip`, dati da `loadLinkedAlbums`, che a chi non vede un album riservato dà solo il numero delle foto: niente titolo, slug né id); una miniatura apre `/gallery/<slug>?foto=<id>`, con il lightbox su quella foto. In home una sola riga "Nuove foto" (`HomeAlbumRow`, `loadHomeAlbum`: l'ultimo album visibile a chi guarda, degli ultimi 14 giorni) nella sezione news, mai una griglia. Avviso "Sono arrivate le foto" (`ALBUM_PUBLISHED`, `@/lib/gallery/albumNotify`): solo se lo staff accende "Avvisa le famiglie" alla creazione (spenta di default) o usa "Avvisa di nuovo" dal "⋯" (`POST /api/albums/[id]/notify`, `PhotoAlbum.lastNotifiedAt`), mai da "Aggiorna" né dal cron, mai per un album con data di oltre un mese fa (`canNotifyAlbum`); arriva ai soli tesserati (`MEMBER_APP_ROLES`, `sendPushToUsers` + `createTargetedAppNotifications`), anche per un album pubblico, e la preferenza "Nuove foto" vale per tutti. Fuori: video e sottocartelle
- **Gallery:** feed Instagram automatico + video YouTube. Il cron `gallery-sync` (giornaliero alle 06:00, `vercel.json` — su piano Hobby i cron Vercel possono girare al massimo 1 volta/giorno: schedule sub-giornaliere fanno **fallire il deploy**) chiama `syncInstagram()` (`src/lib/gallery/instagram.ts`): scarica gli ultimi post via **Instagram Graph API** (account Business → `IG_ACCESS_TOKEN` + `IG_BUSINESS_ACCOUNT_ID`), **ri-carica le immagini su Vercel Blob** (gli URL CDN di IG scadono) e fa upsert in `InstagramPost`. La pagina pubblica `/gallery` legge dal DB (`GalleryGrid` con lightbox) + sezione video da `gallery/youtube.ts` (feed RSS, `YOUTUBE_CHANNEL_ID`, embed `youtube-nocookie` con click-to-load). Admin: `/admin/gallery` (`AdminGalleryClient`) per sync manuale e moderazione (`hidden`/elimina). API: `gallery/sync` (POST, staff) e `gallery/[id]` (PATCH/DELETE). Mai linkare direttamente `media_url` di IG: scadono.

## Internazionalizzazione (i18n)

Multilingua **it/en** con [next-intl](https://next-intl.dev), strategia **cookie-based** (la lingua è nel cookie `karibu-locale`, **non** nell'URL — niente prefissi `/it` `/en`). Plugin attivato in `next.config.ts` (`createNextIntlPlugin("./src/i18n/request.ts")`).

**File chiave (`src/i18n/`):**

- `locales.ts` — `LOCALES = ["it","en"]`, `DEFAULT_LOCALE = "it"`, `LOCALE_COOKIE = "karibu-locale"`, helper `isValidLocale()`
- `request.ts` — `getRequestConfig`: legge la lingua dal cookie, altrimenti `it`. Carica `messages/<locale>.json`. **Nessun fallback su `Accept-Language`**, di proposito: senza prefissi negli URL, lo stesso indirizzo cambierebbe lingua a seconda di chi lo chiede, e i motori vedrebbero contenuti inglesi con metadati italiani. Un URL senza cookie è sempre italiano; l'inglese è una preferenza esplicita (selettore di lingua). Test in `request.test.ts`
- `messages/it.json` + `messages/en.json` — dizionari delle traduzioni

**Wiring:**

- `Providers.tsx` monta `<LocaleContextProvider>` (il `NextIntlClientProvider` è fornito automaticamente dal plugin via root layout)
- `src/context/LocaleContext.tsx` — `useLocaleSwitch()` → `{ locale, setLocale, isPending }`. `setLocale` scrive il cookie e fa `router.refresh()` dentro una `startTransition`
- `src/components/layout/LanguageSwitcher.tsx` — UI di cambio lingua (header / drawer)

**Uso nei componenti:**

- Client: `useTranslations("namespace")` da `next-intl`
- Server: `getTranslations("namespace")` da `next-intl/server`
- **Label di dominio condivise** (ruolo sportivo, genere, risultato partita, colori squadra): NON hardcodare in italiano. Usare gli helper centralizzati che sostituiscono i vecchi `ROLE_LABELS`/`GENDER_LABELS`/`MATCH_RESULT_META.label`:
  - Client: `useEntityLabels()` da `@/hooks/useEntityLabels`
  - Server: `await getEntityLabels()` da `@/lib/entityLabels`
- **Date localizzate:** `useActiveDateLocale()` (client) o `getDateFnsLocale(locale)` da `@/lib/dateLocale` per ottenere il locale `date-fns` corretto (`it`/`enUS`)

**Scope:** solo UI **pubblica** tradotta; il pannello **admin resta solo in italiano**. Gli **URL non sono localizzati** (`/squadre` resta `/squadre` anche in inglese) — scelta deliberata legata al routing cookie-based.

> Regola: ogni nuovo testo UI pubblico va aggiunto a **entrambi** i dizionari (`it.json` + `en.json`) e referenziato via `useTranslations`/`getTranslations`, mai stringa hardcoded.

## Variabili d'ambiente richieste

```
DATABASE_URL=                     # Neon connection pooling URL
DIRECT_URL=                       # Neon direct URL (per migrations)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
AUTH_SECRET=                      # Auth.js v5 — generare con: openssl rand -base64 32
NEXTAUTH_URL=                     # URL pubblico (es. https://karibu-baskin.vercel.app)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=     # Chiave pubblica VAPID per Web Push
VAPID_PRIVATE_KEY=                # Chiave privata VAPID
VAPID_EMAIL=                      # Email contatto per Web Push (es. admin@karibubaskin.it)
RESEND_API_KEY=                   # API key Resend per email transazionali + magic link
AUTH_EMAIL_FROM=                  # Mittente magic link (default: Karibu Baskin <noreply@karibubaskin.it>) — dominio da verificare su Resend
CONTACT_EMAIL=                    # Destinatario notifiche form contatti
BLOB_READ_WRITE_TOKEN=            # Token Vercel Blob per upload immagini (auto su Vercel)
CRON_SECRET=                      # Secret per autorizzare i cron job Vercel
IG_ACCESS_TOKEN=                  # Gallery: token long-lived Instagram Graph API
IG_BUSINESS_ACCOUNT_ID=          # Gallery: ID account Instagram Business
YOUTUBE_CHANNEL_ID=               # Gallery: ID canale YouTube (feed RSS, sezione video)
GOOGLE_DRIVE_API_KEY=             # Gallery: API key Google (Drive API v3) per leggere le cartelle degli album
ENABLE_TEST_LOGIN=                # "true" per abilitare login fittizio (solo dev)
TEST_PASSWORD=                    # Password per il login di test (default: karibu-test)
DISABLE_NOTIFICATIONS=            # "true" spegne push e notifiche in-app (solo dev, ignorata in produzione)
SENTRY_ORG=                       # Sentry: organizzazione (build/upload source map)
SENTRY_PROJECT=                   # Sentry: progetto
SENTRY_AUTH_TOKEN=                # Sentry: token upload source map (solo CI)
NEXT_PUBLIC_SENTRY_DSN=           # Sentry: DSN client (error monitoring)
```

> `ADMIN_PASSWORD` e `COOKIE_SECRET` sono stati rimossi — non più necessari.

## Offline / PWA

Service worker (`public/sw.js`, versione `karibu-v15`), registrato **solo in produzione** da `ServiceWorkerRegistrar` (per provarlo in locale: `NEXT_PUBLIC_ENABLE_SW_IN_DEV=true`). Strategie, regole e **procedura di emergenza (kill switch)** in [`docs/workflows/service-worker.md`](docs/workflows/service-worker.md). In sintesi:

- **Rete pura, mai in cache:** `/admin`, `/profilo`, `/notifiche` e il dettaglio di un evento `/eventi/<slug>` (HTML con dati personali: risposte della famiglia e, per lo staff, di tutti) e le API non elencate sotto
- **Cache-first:** `/_next/static/*` (hash nel nome, immutabile) e asset statici
- **Network-first + cache:** navigazioni (poi `/offline.html`) e GET su `/api/sessions`, `/api/teams/`, `/api/matches`, `/api/competitive-teams`, `/api/events`, `/api/calendar` (poi errore)
- **Script, stili, font, media:** network-first + cache, **mai** `/offline.html` (HTML consegnato al posto di JS causa ChunkLoadError)

Tre regole da non violare: il worker **non inventa risposte** (niente 503 sintetici, l'errore si propaga: una risposta finta viene scambiata per valida e rende stati vuoti falsi); le scritture in cache stanno in `event.waitUntil` e **non possono alterare la risposta**; niente `skipWaiting()` automatico, l'aggiornamento lo accetta l'utente da `SwUpdateToast`. Il logout svuota le cache di pagine e API (`purgeServiceWorkerCaches` in `@/lib/swCachePurge`). Alzare `VERSION` cancella dai dispositivi le cache delle versioni precedenti. Test in `src/lib/serviceWorker.test.ts`.

**Gesto indietro nell'app installata:** la barra in basso (`BottomNav`) non accumula le schede nella cronologia, come le app Android native: dalla Home a una scheda aggiunge una voce, fra le schede sostituisce, alla Home torna indietro se sotto c'è la Home. Così indietro porta alla Home e poi esce. Vale solo con `display-mode: standalone`; nel browser ogni tocco resta una voce. Regole in `@/lib/tabNavigation` (`tabNavigationAction`, testata). I link nelle pagine continuano ad aggiungere voci.

Pagine pre-cachate all'installazione: `/`, `/il-baskin`, `/squadre`, `/contatti`, `/sponsor`. (Mai precachare un redirect come `/la-squadra`: una risposta "redirected" salvata in cache non combacia più in lettura.)

## Pagina allenamento (`/allenamento/[sessionId]`)

Layout: form iscrizione in cima, lista iscritti (`RosterByRole`) sotto — layout verticale unico.

- **Utente iscritto + squadre generate:** banner "La tua squadra" in cima, sezione squadre subito dopo, lista iscritti in fondo (form nascosto)
- **Altrimenti:** form + lista iscritti in sequenza, sezione squadre in fondo

`TeamDisplay` è un componente controllato: riceve `teams: TeamsData | null`, `teamsLoading`, `onTeamsGenerated` dalla pagina. Le squadre non le legge da sé; allo staff chiede solo il livello stimato degli iscritti (`GET /api/teams/[sessionId]/levels`, fasce e barra dell'equilibrio, UX-54). Il tabellone è `TeamsView` (`@/components/training/TeamBoard`, UX-53).

Rilevamento cambio iscritti (per alert "ricrea squadre"): confronto Set degli ID iscrizioni vs ID nelle squadre salvate — resistente a sostituzioni (un utente esce, uno entra).

`RegistrationForm` — aspetti chiave:

- `CurrentUser.teamMemberships: TeamMembershipInfo[]` (non più solo `teamMembershipIds`)
- Badge squadra corrente mostrato nell'intestazione soggetto (stagione corrente filtrata)
- Lock message sostituisce solo il pulsante di invio, lasciando visibile il risultato questionario e "Rifai il questionario"
- Campo email mostrato per iscrizioni anonime

## Calendario (`/calendario`)

`CalendarClient` — comportamento:

- **Mobile (< 600px):** click su giorno apre `DayEventsDialog` con lista eventi del giorno; se staff e nessun evento mostra "Aggiungi"
- **Desktop:** click su giorno per staff crea allenamento/evento; per utenti normali apre il giorno se ci sono eventi
- **Colori:** il fondo del chip dice il tipo (`palette.calendar`: petrolio allenamento, arancio partita, azzurro evento), insieme all'icona; la squadra è la fascia a sinistra nella sua tinta (`decorationSx`, nessuna fascia senza tinta), "la tua squadra" è l'eco esterna. La prova "solo forma, niente colore" di UX-29 è stata scartata dal committente (01/10). Fonte unica: `eventVisual` in `@/lib/calendar/eventColors`
- `EventDetailDialog` mostra pulsante matita (modifica) per staff, con link a `/admin/partite?edit=[id]`, `/admin/eventi?edit=[id]` o `/admin/allenamenti?modifica=[id]`; per lo staff c'è anche il bottone "Nuovo" nell'intestazione del mese
- `AdminPartiteClient` e `AdminEventiClient`: su mount leggono `?edit=[id]` via `useSearchParams` e aprono automaticamente il dialog di modifica, poi puliscono l'URL

## Gestione utenti admin (`/admin/utenti`)

`AdminUserList` ha tre tab:

- **Atleti** (default): la rosa, cioè chi gioca, con o senza account. Regola in `@/lib/athletes` (`isAthleteAccount` e `ATHLETE_ACCOUNT_WHERE`, da tenere allineate): account con ruolo utente Atleta (anche senza ruolo Baskin), account con un ruolo Baskin anche se genitore, allenatore o admin, e tutti i figli senza account; mai gli ospiti. Parte dai **soli attivi** (in pausa ed ex si vedono dal selettore di stato) e il numero nella tab è la rosa attiva. Gli atleti si caricano tutti (`athleteUsers` dalla pagina) e ricerca, filtri (ruolo Baskin, squadra o "Senza squadra", genere, con o senza account), ordinamento e paginazione avvengono nel browser (`AthletesTab`, `AthletesTable`, `matchesAthleteFilters`). Niente colonna "Ruolo utente": compare un chip solo per chi non è Atleta
- **Account**: tutti quelli che possono entrare (la vecchia tab "Utenti"), filtrata e paginata dal server. È la tab che si apre con `?tab=account` o con un filtro nell'URL (`?appRole=…`, `?search=…`)
- **Figli senza account**: come prima, con la colonna dei genitori (`?tab=figli`)

Una modifica aggiorna la persona in tutte le tab (`updateRow`): cambiare ruolo utente o ruolo Baskin può farla entrare o uscire dagli atleti.

La tab Account supporta:

- **Ricerca** per nome/email
- **Filtri:** ruolo utente (chip toggle), ruolo Baskin (select), genere (toggle group)
- **Ordinamento:** per nome, ruolo utente, ruolo Baskin, data iscrizione, n° allenamenti (`TableSortLabel`)
- **Paginazione:** `TablePagination` con opzioni 10/25/50/100, default 25
- **Eliminazione utente:** dialog di conferma, endpoint `DELETE /api/users/[userId]` (admin-only, non può eliminare sé stesso)

## Gestione partite admin (`/admin/partite`)

`AdminPartiteClient` — aspetti chiave:

- Dropdown squadra filtra a `currentSeasonTeams` (stagione corrente), fallback a tutte le squadre se nessuna
- Dopo salvataggio (PUT): aggiorna stato locale preservando `_count` dall'entry esistente (la risposta API non include `_count`)
- `getCurrentSeason()`: calcola stagione come `YYYY-YY`, inizio da settembre

## Eliminazione figlio (CASCADE manuale)

`DELETE /api/children/[childId]`: prima di eliminare il figlio, cancella esplicitamente le sue iscrizioni e azzera il campo `teams` (JSON) degli allenamenti coinvolti con `Prisma.DbNull`. Necessario perché `Registration.child` ha `onDelete: SetNull` (non Cascade). Con più genitori, un genitore che non è l'unico toglie solo il proprio collegamento e il figlio non viene toccato; lo staff elimina per tutti con `?all=1`.

## Workflow migrazioni DB

Dal giugno 2026 il progetto usa **Prisma Migrate** (non più `db push`). Lo storico vive in `prisma/migrations/` ed è la fonte di verità: il build di produzione esegue `prisma migrate deploy`, che applica le migration committate non ancora presenti nel DB.

**Cambiare lo schema:**

1. Modificare `prisma/schema.prisma`.
2. `npm run db:migrate` → Prisma chiede un nome, crea `prisma/migrations/<timestamp>_<nome>/migration.sql` e la applica al DB di sviluppo.
3. Verificare la SQL generata (soprattutto per rename/drop: Prisma può interpretarli come drop+create con perdita dati — in quel caso editare la SQL a mano).
4. **Committare** sia `schema.prisma` sia la cartella della migration.
5. Al deploy Vercel, `migrate deploy` applica la migration alla produzione. Le change distruttive **non** vengono nascoste: se la migration droppa dati, è perché la SQL lo dice esplicitamente — leggerla prima di committare.

**Baseline (storico):** il DB di prod è stato adottato in Migrate il 2026-06-12. La migration `20260612000000_sync_db_push_drift` cattura tutto il drift accumulato nel periodo `db push` (modelli Post/Poll, RatingUpdate, InstagramPost, Suggestion, colonne rating/height/slug/imageUrl, ecc.). Su prod le migration fino a quella data erano già fisicamente applicate, quindi sono state marcate con `prisma migrate resolve --applied <nome>` invece di essere rieseguite.

> **Ambienti multipli:** ogni Neon branch (dev/prod) ha la sua tabella `_prisma_migrations`. Un branch creato/ripristinato **prima** dell'adozione di Migrate va baselinato una tantum con `migrate resolve --applied` sulle migration già presenti, altrimenti `migrate deploy` tenta di rieseguirle e fallisce.

## Note importanti

- **Rendering sempre dinamico, per scelta:** il root layout legge i cookie di lingua e tema e la sessione, quindi ogni pagina è renderizzata a richiesta. È il prezzo della lingua a cookie senza prefissi URL (vedi [Internazionalizzazione](#internazionalizzazione)) ed è accettato (audit KB-10/20, settembre 2026). Conseguenze: gli `export const revalidate` sulle pagine pubbliche non producono pagine in cache; e **mai** mettere una cache CDN sull'HTML (`Cache-Control: public`/`s-maxage`) senza `Vary: Cookie`, perché servirebbe a tutti la lingua, il tema e la sessione del primo visitatore. Le risposte con cache pubblica (es. il tabellino) devono essere identiche per chiunque
- **Streaming, `loading.tsx` e status HTTP:** appena parte lo streaming (un `loading.tsx` o un `<Suspense>` che sospende) lo status è già 200: un `notFound()` successivo diventa un soft 404 con `noindex`, un `redirect()` diventa lato client. Quindi: (1) **mai un `loading.tsx` in una cartella che ha sottopagine con `notFound()`/`redirect()`**, perché vale anche per loro; per questo le liste di `partite`, `news`, `eventi` e `squadre` stanno nel route group `(lista)/` con il loro `loading.tsx` (l'URL non cambia). (2) Nelle pagine con `notFound()`/`redirect()` il controllo va **prima** di ogni `<Suspense>`; dopo, le sezioni costose possono andare in Suspense (es. badge in `/profilo`, sezioni della home). (3) Le attese indipendenti vanno in un solo `Promise.all`: con il database Neon a freddo ogni attesa in fila si somma. Una query Prisma parte solo quando qualcuno chiama `.then()`, quindi assegnarla a una variabile e aspettarla più tardi non la anticipa. Skeleton condivisi: `PageLoadingSkeleton` (pagine con `PageHero`) e `HomeSectionSkeleton`
- **Generazione squadre:** deterministica con Mulberry32 PRNG seedato su `sessionId` — stesso seed = stesse squadre
- **3 squadre:** supportate (Arancioni / Neri / Bianchi), opzione nel form admin
- **Stagione corrente:** una sola definizione, `getCurrentSeasonLabel()` da `@/lib/season/activeSeason`: la stagione segnata "in corso" in `/admin/squadre` (`Season.isCurrent`, unico punto che la scrive) o, se nessuna lo è, quella del calendario. Le pagine server la chiedono lì (è in cache per richiesta), i componenti client la ricevono come prop (`SiteHeader` dal layout, `RegistrationForm`, `AdminUserList`, `ParentChildLinker`); le pagine con i chip stagione usano `getActiveSeason()`, che parte dalla stessa regola. `getCurrentSeason(date)` (`month >= 8 ? year : year - 1` → `YYYY-YY`) resta solo per la stagione di una data precisa: una partita, un allenamento, le presenze per stagione
- **Neon branch:** usare branch separati per dev e prod; le variabili Vercel devono puntare al branch corretto per environment
- **Build script:** `prisma migrate deploy` nel build applica al DB di produzione le migration committate non ancora applicate. **Mai più `db push` in prod** (rischio data-loss silenzioso): ogni cambiamento di schema passa da una migration. Vedi [Workflow migrazioni](#workflow-migrazioni-db)
- **TypeScript strict:** abilitato — nessuna eccezione; risolvere tutti gli errori prima del push
- **Turbopack cache corrotta:** se si vedono errori `.sst` nei log, usare `npm run dev:clean`
- **Dati per le prove UX:** `npm run db:seed-ux` / `npm run db:clean-ux` (`prisma/scripts/seed-ux-checks.ts`, idempotente): genitore con figlio senza ruolo, atleta con iscrizioni anonime, allenamento aperto, partite future con avversarie dal nome lungo, tutto `@ux.test` / "[UX]". Con `DISABLE_NOTIFICATIONS=true` si prova il ciclo di vita dell'allenamento senza avvisare nessuno
- **Mock users:** `prisma/seed.ts` crea utenti di test (es. `npx tsx prisma/seed.ts 15`) e `prisma/scripts/simulate-trueskill.ts` utenti `@sim.test` e squadre "(sim)". Prima di andare in produzione eseguire `npm run db:check-seed` con `DATABASE_URL` puntato al DB di produzione: esce con codice 1 se trova utenti di prova, figli `mock-*`, squadre di simulazione o post segnaposto (`lorem`). Contro il DB di sviluppo è normale che fallisca
- **`NextResponse.cookies.set()` bug Turbopack:** non usarlo per impostare cookie di sessione — usare `res.headers.set("Set-Cookie", ...)` con stringa manuale
- **`Prisma.DbNull`:** usare `Prisma.DbNull` (importato da `@prisma/client`) per settare a null campi JSON nullable — `null` TypeScript non funziona con Prisma per i Json field
- **`router.refresh()` e stato locale:** `router.refresh()` riesegue i Server Component ma non reinizializza lo stato React locale derivato dalle props; aggiornare direttamente lo stato locale dopo le mutazioni API quando serve reattività immediata
- **Hydration mismatch da estensioni browser:** estensioni come Grammarly iniettano attributi sul `<body>` prima che React idrati, causando warning. Fix permanente: `suppressHydrationWarning` sul tag `<body>` in `src/app/layout.tsx` (già applicato). Non rimuoverlo. Per altri mismatch legati a valori dinamici (date, `Math.random()`, `typeof window`), usare `useHasMounted` da `@/lib/useHasMounted`.

## Pattern per nuove feature

### Aggiungere una nuova entità (modello + CRUD + admin UI)

1. **Schema DB** — aggiungere il modello in `prisma/schema.prisma`, poi generare la migration con `npm run db:migrate` (chiede un nome, crea `prisma/migrations/<timestamp>_<nome>/`). **Committare la migration**: il build di prod la applica con `prisma migrate deploy`. Vedi [Workflow migrazioni](#workflow-migrazioni-db).
2. **Schema Zod** — creare `src/lib/schemas/<entity>.ts` con `XxxCreateSchema` e `XxxUpdateSchema`. Esportare anche tipi inferiti se condivisi.
3. **Test schema** — `src/lib/schemas/<entity>.test.ts` (Vitest) — coprire i casi limite di validazione.
4. **API routes** — `src/app/api/<entity>/route.ts` (GET list / POST create) e `src/app/api/<entity>/[id]/route.ts` (GET / PUT / DELETE). Vedi template sotto.
5. **Componente client admin** — `src/components/Admin<Entity>Client.tsx` (`"use client"`), riceve dati iniziali dal Server Component padre.
6. **Pagina admin** — `src/app/admin/(dashboard)/<entity>/page.tsx` (Server Component, fa fetch iniziale via Prisma e passa al client).
7. **Notifica push / app** (se rilevante) — chiamare `sendPushToAll`/`sendPushToFilter` e `createAppNotification` dentro la POST con `inBackground(promessa, "etichetta")` da `@/lib/background` (mai una promessa lasciata a sé: su Vercel si congela dopo la risposta).
8. **Type check + test** — `npx tsc --noEmit && npm test` prima di committare.

### Template — API route list/create (`src/app/api/<entity>/route.ts`)

```ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isCoachOrAdmin } from "@/lib/apiAuth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { XxxCreateSchema } from "@/lib/schemas/xxx";
import { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(getClientIp(req), "get-xxx", 60, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Troppe richieste" }, { status: 429 });
  const items = await prisma.xxx.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  if (!(await isCoachOrAdmin())) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = XxxCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dati non validi" },
      { status: 400 }
    );
  }
  try {
    const created = await prisma.xxx.create({ data: parsed.data });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: "Duplicato" }, { status: 409 });
    }
    throw err;
  }
}
```

### Template — componente client interattivo (`src/components/Xxx.tsx`)

```tsx
"use client";
import { useState } from "react";
import { Box, Typography, Button } from "@mui/material";
import { useToast } from "@/context/ToastContext";
import { readError } from "@/lib/fetchJson";

interface XxxProps {
  initialItems: Array<{ id: string; name: string }>;
}

export default function Xxx({ initialItems }: XxxProps) {
  const [items, setItems] = useState(initialItems);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  async function handleCreate() {
    setLoading(true);
    try {
      const res = await fetch("/api/xxx", {
        method: "POST",
        body: JSON.stringify({
          /* ... */
        }),
      });
      // Mai `res.json()` su una risposta di errore: quando il server risponde
      // con una pagina HTML (500, 502, 413, timeout del gateway) il SyntaxError
      // del parser sostituisce l'errore vero. `readError` guarda il
      // content-type e ricade sullo status.
      if (!res.ok) throw new Error(await readError(res));
      const created = await res.json();
      setItems((prev) => [created, ...prev]);
      showToast({ message: "Creato", severity: "success" });
    } catch (err) {
      showToast({ message: err instanceof Error ? err.message : "Errore", severity: "error" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h6" sx={{ color: "text.primary" }}>
        Titolo
      </Typography>
      <Button onClick={handleCreate} disabled={loading} variant="contained">
        Crea
      </Button>
    </Box>
  );
}
```

### Template — pagina Server Component (`src/app/.../page.tsx`)

```tsx
import { requireAdminPage } from "@/lib/adminAccess";
import { prisma } from "@/lib/db";
import Xxx from "@/components/Xxx";

export default async function Page() {
  // Pagina del pannello: la guardia è obbligatoria (lo controlla adminNav.test.ts).
  // `href` è la sezione in ADMIN_NAV; restituisce anche `session` e `readOnly`.
  await requireAdminPage("/admin/xxx");
  const items = await prisma.xxx.findMany({ orderBy: { createdAt: "desc" } });
  return <Xxx initialItems={items} />;
}
```

### Aggiungere un campo "atleta" su User

- Aggiungere il campo a `User` in `prisma/schema.prisma` (nullable se opzionale).
- Aggiornare `src/lib/schemas/` se il campo è in input da form.
- Aggiornare `src/types/next-auth.d.ts` se va esposto nella sessione.
- Esporre il campo in `src/app/api/users/me/route.ts` e/o `route.ts` se serve client-side.

### Aggiungere una notifica push

- Per audience generica: `sendPushToAll(payload, adminOnly?, type?)`.
- Per squadra: `sendPushToTeam(teamId, payload, type)`.
- Per filtro (ruoli/genere): `sendPushToFilter({ sportRoles, gender }, payload, type)`.
- Sempre dopo la risposta con `inBackground(promessa, "etichetta")` da `@/lib/background`, che usa `after()` e logga gli errori: mai una promessa lasciata a sé con `.catch(...)`, perché su Vercel la funzione si congela appena parte la risposta e la push arriva ore dopo o mai. Nei cron invece `await`, con un catch che logga per ogni invio.
- Affiancare quasi sempre `createAppNotification(...)` per la versione in-app.

## Regole ferree (NEVER do)

- **Mai `as any`** senza commento `// eslint-disable-next-line` + spiegazione del perché.
- **Mai colori hardcoded** (`#fff`, `#000`, `rgb(...)`) fuori da `@/lib/palette`. Usare token del tema MUI: `primary.main`, `text.secondary`, ecc.; per le squadre `teamColor()`.
- **Mai CSS in file `.css` o `.module.css`** — tutto via `sx` prop o `styled()` di Emotion.
- **Mai `<Link><Button>`** (un bottone dentro un link: HTML non valido, due fermate di Tab) e **mai `<Button component={Link}>`** in Server Component (errore runtime). Usare `<Button href="..">`: il tema lo fa diventare un `next/link`. Stesso discorso per un `Chip clickable` dentro un `<Link>`: togliere `clickable`.
- **Mai `NextResponse.cookies.set()`** per cookie di sessione → bug Turbopack. Usare `res.headers.set("Set-Cookie", ...)`.
- **Mai `null` su campo `Json` Prisma** → usare `Prisma.DbNull`. Per "field non passato" usare `Prisma.JsonNull` solo dentro update.
- **Mai chiamare Prisma dentro `proxy.ts`** (middleware) → Edge Runtime non lo supporta. L'auth va nei layout/API routes.
- **Mai stringhe UI hardcoded nella UI pubblica** — passare per i dizionari next-intl (`it.json` + `en.json`) via `useTranslations`/`getTranslations`. L'admin resta solo in italiano. Le label di dominio (ruolo/genere/risultato) vanno da `useEntityLabels`/`getEntityLabels`, non hardcodate.
- **Mai default export per componenti riutilizzabili?** → No, in questo progetto i componenti usano **default export** (es. `export default function SessionCard()`). Mantenere coerenza. Utility e hook invece sono **named export**.
- **Mai `prisma db push` verso il DB di produzione** (né `--accept-data-loss`): il drift di schema va sempre versionato come migration. `db push` è tollerato **solo** in locale per prototipare rapidamente, ma prima di committare lo schema va trasformato in una migration con `npm run db:migrate`.
- **Mai modificare `schema.prisma` senza creare la migration corrispondente** — altrimenti il build di prod (`migrate deploy`) non applica la modifica e il DB resta indietro.
- **Mai skippare `tsc --noEmit`** prima di un push: i deploy Vercel rompono silenziosamente se il type-check non è verde.
- **Mai chiamare `auth()` in un Client Component** — passare la session/dati utente come prop dal Server Component padre, oppure fetchare via `/api/users/me`.
- **Mai esporre dati sensibili in client props** (email altrui, ruoli admin di altri utenti che non dovrebbero vederli) — fare `select` esplicito in Prisma.
- **Mai `res.json()` su una risposta di errore** senza controllare il `content-type`: usare `readError(res)` da `@/lib/fetchJson`. Con una pagina HTML di errore il parser JSON solleva un `SyntaxError` che **sostituisce** l'errore reale, e l'utente legge `Unexpected token '<'` invece del motivo.
- **Mai una chiamata Prisma fuori da try/catch in una rotta di scrittura**: un'eccezione non gestita diventa un 500 con pagina HTML, che nessun client sa leggere. Gestire almeno `P2002` e ricadere su un JSON con lo stato.
- **Mai dimenticare il rate-limit** sulle API pubbliche (GET senza auth): `checkRateLimit(getClientIp(req), "key", limit, windowMs)`.
- **Mai usare `prisma.session` quando intendi `prisma.trainingSession`** — `session` = sessione Auth.js.
- **Mai aggiungere libreria di state management** (Redux, Zustand, Jotai...) senza discuterne — il pattern attuale è useState + Context + TanStack React Query (per il data fetching).
- **Mai introdurre nuovi alias di import** oltre `@/` → `src/`.
- **Mai committare file generati** (`.next/`, `node_modules/`, `prisma/migrations/` su branch develop senza review).
- **Mai bypassare `isCoachOrAdmin()` / `isAdminUser()`** in API route admin con controlli ad-hoc.
- **Mai usare `fetch` in Server Component per dati interni** — andare direttamente a Prisma. `fetch` interno è uno spreco e perde caching.
