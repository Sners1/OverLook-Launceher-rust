# OverLook Launcher

<p align="center">
  <img src="assets/branding/app-icon.png" width="140" alt="OverLook Launcher" />
</p>

<h1 align="center">🎮 OverLook Launcher</h1>

<p align="center">
  <b>Смотри. Не упускай.</b> · <b>Look. Don't miss.</b>
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-12.12.26-38bdf8?style=for-the-badge" />
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-2.x-24C8DB?style=for-the-badge&logo=tauri&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-B7410E?style=for-the-badge&logo=rust&logoColor=white" />
  <img alt=".NET" src="https://img.shields.io/badge/.NET-8-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" />
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%2F11-0078D4?style=for-the-badge&logo=windows&logoColor=white" />
</p>

<p align="center">
  <a href="https://github.com/Sners1/OverLook-Launceher"><img alt="GitHub" src="https://img.shields.io/badge/GitHub-Sners1%2FOverLook--Launceher-181717?style=for-the-badge&logo=github&logoColor=white" /></a>
  <a href="https://github.com/Sners1/OverLook-Launceher/releases"><img alt="Releases" src="https://img.shields.io/badge/Скачать-Releases-2ea44f?style=for-the-badge&logo=github&logoColor=white" /></a>
</p>

<p align="center">
  <a href="#-русский"><img alt="RU" src="https://img.shields.io/badge/🇷🇺_Русский-2ea44f?style=for-the-badge" /></a>
  <a href="#-english"><img alt="EN" src="https://img.shields.io/badge/🇬🇧_English-0969da?style=for-the-badge" /></a>
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:38bdf8,50:7ef0c4,100:0ea5e9&height=120&section=header&text=OverLook%20Launcher&fontSize=42&fontColor=ffffff&animation=fadeIn" alt="header" />
</p>

---

<div align="center">

### 🟢 Что это

**OverLook Launcher** — современный Minecraft-лаунчер с собственным C#-ядром запуска, менеджером сборок, установкой модов, графом зависимостей, диагностикой и мощной админ-панелью.

> 🎯 Не «ещё один лаунчер», а инструмент с тем, чего нет у других: граф зависимостей модов, мастер импорта, health-check ядра, диагностика UI и живые обои.

</div>

---

## 🚀 Возможности

<table>
<tr>
<td width="50%" valign="top">

### 🧩 Моды и зависимости
- Установка модов с **Modrinth** и **CurseForge**
- Автоподбор зависимостей под версию игры
- **Граф зависимостей и конфликтов**
- Быстрый переход «мод → зависимости → зависимые»
- Извлечение иконок прямо из JAR
- Теги, избранное и фильтры сборок
- **Мастер импорта**: `.mrpack`, CurseForge, Prism, OverLook

</td>
<td width="50%" valign="top">

### ⚙️ Запуск и стабильность
- Собственное **C#-ядро запуска**
- Health-check: .NET, права, сеть, антивирус
- Проверка «игра уже запущена»
- **Тёплый старт** метаданных
- ETA загрузки
- Мультизапуск с отдельными сессиями
- Vanilla / Forge / Fabric / NeoForge / Quilt

</td>
</tr>
<tr>
<td valign="top">

### 🎨 Интерфейс
- Modern UI со стеклянными панелями
- Режимы «Карточки / Компакт / Плотный список»
- Режим «Терминал»
- Командная палитра `Ctrl+K`
- **Живые обои** на canvas: звёзды, сияние, снег, океан, угли, матрица
- Пользовательские фоны и видео-обои
- Импорт/экспорт цветовых схем
- Новогодняя и хэллоуинская темы

</td>
<td valign="top">

### 🏆 Достижения и пасхалки
- Достижения с собственными **SVG-артами**
- Анимация получения с лучами и искрами
- Секретные достижения
- Код Konami
- Сезонные реакции по датам

</td>
</tr>
</table>

---

## 🖼 Скриншоты

<p align="center">
  <img src="assets/screenshots/home.png" width="49%" alt="Главный экран" />
  <img src="assets/screenshots/instances.png" width="49%" alt="Сборки" />
</p>
<p align="center">
  <img src="assets/screenshots/mods.png" width="49%" alt="Моды и зависимости" />
  <img src="assets/screenshots/settings.png" width="49%" alt="Настройки" />
</p>


---

## 🛠 Админ-версия

<table>
<tr>
<td width="50%" valign="top">

- 📊 Обзор лаунчера: сборки, моды, место
- 🔍 Аудит каждой сборки
- 🧩 Массовое вкл/выкл модов
- 🧹 Очистка кэша и логов

</td>
<td width="50%" valign="top">

- 📝 Редактор `config.json`
- 🖼 Диагностика UI и скриншот
- 🏆 Управление достижениями
- 📜 Журнал админских действий

</td>
</tr>
</table>

---

## 🧱 Архитектура

```text
┌──────────────────────────────────────────────┐
│              Tauri 2 (Rust backend)          │
│  ┌────────────────┐   ┌───────────────────┐  │
│  │  React 19 + TS │   │  Rust commands    │  │
│  │  Framer Motion │   │  files / network  │  │
│  └────────────────┘   └───────────────────┘  │
│                 │                            │
│        sidecar  ▼                            │
│  ┌────────────────────────────────────────┐  │
│  │     NewLauncher (.NET 8, C#)           │  │
│  │  CmlLib.Core · Forge · NeoForge        │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

| Слой | Технологии |
|---|---|
| 🎨 Frontend | React 19, TypeScript, Vite, Framer Motion, Lucide |
| ⚙️ Backend | Rust, Tauri 2, reqwest, zip, image, sysinfo |
| 🚀 Ядро запуска | C# / .NET 8, CmlLib.Core, SharpCompress |

---

## 🎨 Живые обои: как работают пресеты

Живые обои — это **canvas-анимация вместо картинки фона**.

1. Включите «Живые обои» в настройках.
2. Выберите пресет или оставьте «Авто».
3. Пресет в настройках сборки переопределяет глобальный.

| Пресет | Что рисует |
|:---:|---|
| 🌌 `auto` | сам выбирает по времени и загрузчику |
| ⭐ `stars` | звёздное небо и мерцание |
| 🌈 `aurora` | волнистые полосы северного сияния |
| ❄️ `snow` | падающий снег и снежный горизонт |
| 🌊 `ocean` | дождь и волны |
| 🔥 `embers` | поднимающиеся угли |
| 🟩 `matrix` | падающие символы |

**Правило «Авто»:**

```text
ночь 22:00–06:00  →  stars
утро 06:00–11:00  →  snow
день              →  aurora
Forge             →  embers
Fabric            →  aurora
NeoForge          →  ocean
```

**Приоритет фонов:**

```text
живые обои → свой фон → новогодний/хэллоуинский фон → пусто
```

---

## 📦 Сборка из исходников

### Требования

<p>
  <img alt="Node" src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-B7410E?style=flat-square&logo=rust&logoColor=white" />
  <img alt=".NET" src="https://img.shields.io/badge/.NET-8-512BD4?style=flat-square&logo=dotnet&logoColor=white" />
  <img alt="VS" src="https://img.shields.io/badge/VS_Build_Tools-C%2B%2B-5C2D91?style=flat-square&logo=visualstudio&logoColor=white" />
</p>

### Шаги

```bash
git clone https://github.com/Sners1/OverLook-Launceher.git
cd OverLook-Launceher
npm install
```

Или через GitHub CLI:

```bash
gh repo clone Sners1/OverLook-Launceher
```

Сборка C#-ядра:

```bash
cd NewLauncher
dotnet publish -c Release -r win-x64 --self-contained true \
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true \
  -o publish_single
```

Скопируйте `NewLauncher.exe` в:

```text
src-tauri/binaries/NewLauncher-x86_64-pc-windows-msvc.exe
```

Сборка лаунчера:

```bash
npm run build
cd src-tauri
cargo check
```

NSIS-инсталлеры:

```powershell
$env:VITE_OVERLOOK_VARIANT='admin'
npm run tauri build -- --bundles nsis

$env:VITE_OVERLOOK_VARIANT='user'
npm run tauri build -- --bundles nsis
```

---

## 📂 Структура проекта

```text
OverLook-Launceher/
├── src/                  # React + TypeScript
│   ├── components/       # UI-компоненты
│   ├── modals/           # Модальные окна
│   ├── screens/          # Экраны
│   ├── styles/           # CSS
│   ├── achievements.ts   # Достижения и арты
│   ├── easterEggs.ts     # Пасхалки и сезоны
│   └── utils.ts          # Утилиты
├── src-tauri/            # Rust backend
│   ├── src/              # Команды Tauri
│   └── tauri.conf.json
├── NewLauncher/          # C# ядро запуска
├── assets/               # Иконки и брендинг
│   ├── branding/         # Логотипы и иконки
│   └── screenshots/      # Скриншоты
├── docs/                 # Документация и релиз-ноты
└── public/               # Статика
```

---

## 🔐 Приватность

- 🔒 Токены аккаунтов хранятся локально
- 🚫 Телеметрии нет
- 🌐 Сетевые запросы только к Modrinth, CurseForge, Mojang, Fabric, NeoForge, Ely.by

---

## 🤝 Вклад

1. Форкните репозиторий
2. Создайте ветку: `git checkout -b feature/my-feature`
3. Закоммитьте изменения
4. Откройте Pull Request

---

## 📄 Лицензия

Проект распространяется как есть, для личного и образовательного использования. Уважайте лицензии Mojang, Modrinth, CurseForge и авторов модов.

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0ea5e9,50:7ef0c4,100:38bdf8&height=90&section=footer" alt="footer" />
</p>

---

# 🇬🇧 English

<div align="center">

### 🟢 What is it

**OverLook Launcher** is a modern Minecraft launcher with its own C# launch core, instance manager, mod installer, dependency graph, diagnostics and a powerful admin panel.

> 🎯 Not "another launcher", but a tool with what others don't have: a mod dependency graph, import wizard, core health-check, UI diagnostics and living wallpapers.

</div>

---

## 🚀 Features

<table>
<tr>
<td width="50%" valign="top">

### 🧩 Mods & dependencies
- Install mods from **Modrinth** and **CurseForge**
- Automatic dependency resolution for the target game version
- **Dependency and conflict graph**
- Quick navigation "mod → dependencies → dependents"
- Mod icons extracted from JAR files
- Tags, favorites and instance filters
- **Import wizard**: `.mrpack`, CurseForge, Prism, OverLook

</td>
<td width="50%" valign="top">

### ⚙️ Launch & stability
- Custom **C# launch core**
- Health-check: .NET, permissions, network, antivirus
- "Game already running" guard
- **Warm-start** metadata prefetch
- Download ETA
- Multi-launch with isolated sessions
- Vanilla / Forge / Fabric / NeoForge / Quilt

</td>
</tr>
<tr>
<td valign="top">

### 🎨 Interface
- Modern glass UI
- "Cards / Compact / Dense list" modes
- Terminal mode
- Command palette `Ctrl+K`
- **Canvas living wallpapers**: stars, aurora, snow, ocean, embers, matrix
- Custom images and video backgrounds
- Theme import/export
- New Year and Halloween themes

</td>
<td valign="top">

### 🏆 Achievements & easter eggs
- Achievements with custom **SVG art**
- Animated unlock with rays and sparks
- Secret achievements
- Konami code
- Seasonal reactions by date

</td>
</tr>
</table>

---

## 🖼 Screenshots

<p align="center">
  <img src="assets/screenshots/home.png" width="49%" alt="Home screen" />
  <img src="assets/screenshots/instances.png" width="49%" alt="Instances" />
</p>
<p align="center">
  <img src="assets/screenshots/mods.png" width="49%" alt="Mods and dependencies" />
  <img src="assets/screenshots/settings.png" width="49%" alt="Settings" />
</p>


---

## 🛠 Admin edition

<table>
<tr>
<td width="50%" valign="top">

- 📊 Launcher overview: instances, mods, disk usage
- 🔍 Per-instance audit
- 🧩 Bulk enable/disable mods
- 🧹 Cache and log cleanup

</td>
<td width="50%" valign="top">

- 📝 `config.json` editor
- 🖼 UI diagnostics and screenshot
- 🏆 Achievement management
- 📜 Admin action log

</td>
</tr>
</table>

---

## 🧱 Architecture

```text
┌──────────────────────────────────────────────┐
│              Tauri 2 (Rust backend)          │
│  ┌────────────────┐   ┌───────────────────┐  │
│  │  React 19 + TS │   │  Rust commands    │  │
│  │  Framer Motion │   │  files / network  │  │
│  └────────────────┘   └───────────────────┘  │
│                 │                            │
│        sidecar  ▼                            │
│  ┌────────────────────────────────────────┐  │
│  │     NewLauncher (.NET 8, C#)           │  │
│  │  CmlLib.Core · Forge · NeoForge        │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

| Layer | Tech |
|---|---|
| 🎨 Frontend | React 19, TypeScript, Vite, Framer Motion, Lucide |
| ⚙️ Backend | Rust, Tauri 2, reqwest, zip, image, sysinfo |
| 🚀 Launch core | C# / .NET 8, CmlLib.Core, SharpCompress |

---

## 🎨 Living wallpapers: how presets work

Living wallpaper is a **canvas animation instead of a background image**.

1. Enable "Living wallpaper" in settings.
2. Pick a preset or leave "Auto".
3. The per-instance preset overrides the global one.

| Preset | What it draws |
|:---:|---|
| 🌌 `auto` | picks by time of day and loader |
| ⭐ `stars` | starfield with twinkle |
| 🌈 `aurora` | wavy northern lights |
| ❄️ `snow` | falling snow and horizon |
| 🌊 `ocean` | rain and waves |
| 🔥 `embers` | rising embers |
| 🟩 `matrix` | falling glyphs |

**"Auto" rules:**

```text
night 22:00–06:00  →  stars
morning 06:00–11:00 →  snow
day                →  aurora
Forge              →  embers
Fabric             →  aurora
NeoForge           →  ocean
```

**Background priority:**

```text
living wallpaper → custom background → New Year/Halloween background → empty
```

---

## 📦 Build from source

### Requirements

<p>
  <img alt="Node" src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-stable-B7410E?style=flat-square&logo=rust&logoColor=white" />
  <img alt=".NET" src="https://img.shields.io/badge/.NET-8-512BD4?style=flat-square&logo=dotnet&logoColor=white" />
  <img alt="VS" src="https://img.shields.io/badge/VS_Build_Tools-C%2B%2B-5C2D91?style=flat-square&logo=visualstudio&logoColor=white" />
</p>

### Steps

```bash
git clone https://github.com/Sners1/OverLook-Launceher.git
cd OverLook-Launceher
npm install
```

Или через GitHub CLI:

```bash
gh repo clone Sners1/OverLook-Launceher
```

Build the C# core:

```bash
cd NewLauncher
dotnet publish -c Release -r win-x64 --self-contained true \
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true \
  -o publish_single
```

Copy `NewLauncher.exe` to:

```text
src-tauri/binaries/NewLauncher-x86_64-pc-windows-msvc.exe
```

Build the launcher:

```bash
npm run build
cd src-tauri
cargo check
```

NSIS installers:

```powershell
$env:VITE_OVERLOOK_VARIANT='admin'
npm run tauri build -- --bundles nsis

$env:VITE_OVERLOOK_VARIANT='user'
npm run tauri build -- --bundles nsis
```

---

## 📂 Project structure

```text
OverLook-Launceher/
├── src/                  # React + TypeScript
│   ├── components/       # UI components
│   ├── modals/           # Modal windows
│   ├── screens/          # Screens
│   ├── styles/           # CSS
│   ├── achievements.ts   # Achievements and art
│   ├── easterEggs.ts     # Easter eggs and seasons
│   └── utils.ts          # Utilities
├── src-tauri/            # Rust backend
│   ├── src/              # Tauri commands
│   └── tauri.conf.json
├── NewLauncher/          # C# launch core
├── assets/               # Icons and branding
│   ├── branding/         # Logos and icons
│   └── screenshots/      # Screenshots
├── docs/                 # Docs and release notes
└── public/               # Static assets
```

---

## 🔐 Privacy

- 🔒 Account tokens are stored locally
- 🚫 No telemetry
- 🌐 Network requests only to Modrinth, CurseForge, Mojang, Fabric, NeoForge, Ely.by

---

## 🤝 Contributing

1. Fork the repository
2. Create a branch: `git checkout -b feature/my-feature`
3. Commit your changes
4. Open a Pull Request

---

## 📄 License

Distributed as is, for personal and educational use. Respect the licenses of Mojang, Modrinth, CurseForge and mod authors.

---

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:38bdf8,50:7ef0c4,100:0ea5e9&height=90&section=footer" alt="footer" />
</p>

<p align="center">
  <b>OverLook Launcher</b> · 12.12.26 · Смотри. Не упускай. 🟢
</p>
