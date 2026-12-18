<p align="center">
  <img src="public/icon-192.png" width="76" height="76" alt="Razam icon" />
</p>

<h1 align="center">Razam</h1>

<p align="center">
  <strong>Хуткі мабільны памочнік па жывой беларускай мове (тарашкевіца)</strong><br />
  <sub>A fast, mobile-first dark PWA helper for everyday spoken Belarusian (classic orthography / Taraškievica)</sub>
</p>

---

## Навошта гэта

Калі пераходзіш на беларускую мову ў штодзённым хатнім ужытку, часта трэба за пару сэкундаў спраўдзіць слова, фразу або натуральнасьць уласнага сказу. Звычайныя слоўнікі патрабуюць пачатковую форму слова й перагружаныя рэклямай, а агульныя AI-чаты прымушаюць пастаянна шукаць патрэбны чат і прабірацца праз доўгія адказы.

**Razam** — гэта асобная праграма (PWA) на галоўным экране тэлефона з простым сцэнарам: **адкрыў → увёў ці надыктаваў → убачыў ясную картку → закрыў**.

---

## Магчымасьці

- **Тры аўтаматычныя рэжымы:**
  - `Слова` — разумее любую граматычную форму (не абавязкова інфінітыў), падказвае граматыку й прыклады.
  - `Фраза` — перакладае з расейскай (ці сумесі моваў) на жывую размоўную беларускую бяз канцылярыту й калек.
  - `Праверка` — калі напісаў або надыктаваў па-беларуску, ацэньвае натуральнасьць і прапануе лепшы варыянт.
- **Чыстая падсьветка націскаў:** замест сымбаляў `´`, якія разрываюць словы, націскныя галосныя акуратна падсьвечваюцца колерам (аднаскладовыя словы й літара `ё` аўтаматычна прапускаюцца). Можна выключыць у 1 тап; капіяваньне заўсёды дае чысты тэкст.
- **Галасавы ўвод:** працуе наўпрост празь Gemini API й разумее беларускую, расейскую або зьмяшаную мову.
- **Слоўнічак і Гісторыя:** захоўваюцца лакальна на прыладзе ў `localStorage` з пошукам і захаваньнем у 1 тап.
- **Статыстыка й выбар мадэлі:** убудаваная ўкладка для параўнаньня хуткасьці розных мадэляў Gemini і экспарту логаў у JSON (лакальна або праз Cloudflare D1).
- **Прыватнасьць і бясьпека:** API-ключ захоўваецца толькі на сэрвэры; доступ можна закрыць сямейным `APP_PIN` або праз **Cloudflare Access**.

---

## Стэк

- **Frontend (PWA):** React 19, TypeScript, Tailwind CSS v4, Vite
- **Backend:** Cloudflare Workers (Static Assets + API у [worker/index.ts](worker/index.ts))
- **AI:** Google Gemini REST API ([shared/gemini.ts](shared/gemini.ts) — ізаляваны адаптар, лёгка замяніць на іншага правайдэра)
- **Тэлемэтрыя (апцыянальна):** Cloudflare D1 (SQLite)

---

## Лакальны запуск

1. Атрымай бясплатны API-ключ у [Google AI Studio](https://aistudio.google.com/apikey).
2. Скапіюй шаблён зьменных і дадай свой ключ:
   ```bash
   cp .dev.vars.example .dev.vars
   ```
3. Усталюй залежнасьці й запусьці dev-сэрвэр (у [vite.config.ts](vite.config.ts) убудаваны лакальны API-проксі):
   ```bash
   npm install
   npm run dev
   ```
4. Адкрый `http://localhost:5173`.

---

## Дэплой на Cloudflare Workers (бясплатны плян)

1. Зрабі форк рэпазыторыю.
2. *(Апцыянальна)* Калі хочаш сэрвэрную статыстыку ў **Cloudflare D1**:
   - Ствары базу `razam-db` у **Storage & databases → D1 SQL Database**.
   - Замяні `database_id` у [wrangler.jsonc](wrangler.jsonc) на ID сваёй базы *(або проста выдалі блёк `d1_databases`, калі D1 не патрэбны — праграма працуе й бяз базы)*. Табліца `request_logs` ствараецца аўтаматычна пры першым запыце.
3. У **Cloudflare Dashboard → Compute → Workers & Pages → Create application → Import an existing Git repository** абяры свой форк:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. Пасьля дэплою ў **Settings → Variables and Secrets** дадай:
   - `GEMINI_API_KEY` *(Secret)* — ключ з Google AI Studio.
   - `APP_PIN` *(Secret, апцыянальна)* — сямейны PIN/пароль для ўваходу.
   - `GEMINI_MODEL` *(апцыянальна)* — перавызначэньне мадэлі (па змаўчаньні `gemini-3.5-flash-lite` для тэксту й `gemini-3-flash-preview` для голасу з аўта-fallback).

### Калі закрываеш сайт праз Cloudflare Access (Zero Trust)
Каб Android Chrome мог усталяваць сайт як паўнавартаснае PWA з іконкай, дадай у Zero Trust асобнае правіла **Bypass (Everyone)** толькі для статычных файлаў PWA:
- `/manifest.webmanifest`
- `/icon-192.png`
- `/icon-512.png`
- `/favicon.png`

Сам сайт і `/api/*` застануцца цалкам закрытымі.

---

## Усталёўка на Android як праграмы

Адкрый свой адрас у **Chrome на Android** → меню `⋮` → **«Усталяваць праграму»** (*Install app*).
