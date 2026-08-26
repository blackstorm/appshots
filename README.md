# App Store Screenshot Generator

A free, open-source tool for creating beautiful App Store screenshots with customizable backgrounds, text overlays, and 3D device mockups.


**[Start using it now. Hosted on GitHub Pages](https://yuzu-hub.github.io/appscreen/)**

![App Store Screenshot Generator](img/screenshot-generator.png)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> 🍋 **Built by [YuzuHub](https://yuzuhub.com)** — We build smart AI products in Düsseldorf, Germany. Check out [yuzu.chat](https://yuzu.chat), [Eno](https://eno.yuzuhub.com), [VoltPlan](https://voltplan.app) and more.

## Features

### Output & Export
- **Multiple Output Sizes**: iPhone **6.9" / 6.5" / 6.3" / 6.1"** (ASC portrait specs), plus 6.7"/5.5" legacy, iPad, Android, and web sizes
- **Choose export folder**: Before batch export, pick a destination directory (native folder dialog in the desktop app; File System Access API in supported browsers). Falls back to a ZIP download when a folder cannot be chosen
- **Batch Export**: Pick **one or more screen sizes** in the Export Screenshots modal, then export one language or **all project languages** (one subfolder per size, then per language, e.g. `6.9/en/screenshot-1.png`)
- **Export performance**: Shot→locale loop with **base-layer cache** (full chrome once, text-only per language), tiled noise (no full-frame `getImageData`), no per-frame canvas realloc, paint onto opaque canvas when ASC-safe, encode∥write pipeline
- **Per-Screenshot Settings**: Each screenshot can have its own background, device settings, and text
- **Preview = export geometry**: Device **corner radius** (and the same rounded clip path) is shared between the editor and export so PNG output matches what you see on screen

### Backgrounds
- **Gradient Backgrounds**: Multi-stop gradients with draggable color stops and angle control
- **Preset Gradients**: Quick-access gradient presets for common styles
- **Solid Color**: Simple single-color backgrounds
- **Image Backgrounds**: Upload custom images with blur, overlay, and fit options
- **Noise Overlay**: Add subtle noise texture to any background

### Device Mockups
- **2D Mode**: Position, scale, rotate, and adjust corner radius of screenshots
- **3D Mode**: Interactive iPhone 15 Pro Max 3D mockup with drag-to-rotate
- **Position Presets**: Centered, bleed, tilt left/right, perspective, and more
- **Shadow Effects**: Customizable drop shadows with color, blur, opacity, and offset
- **Border Effects**: Add borders around screenshots with adjustable width and opacity

### Text Overlays
- **Headlines & Subheadlines**: Separate controls with enable/disable toggles
- **Font Picker**: Access to 1500+ Google Fonts with search and preview
- **Text Styling**: Font weight, italic, underline, strikethrough options
- **Positioning**: Top, center, or bottom placement with offset control
- **Line Height**: Adjustable spacing for multi-line text
- **Auto-Fit to Device**: Headline/subheadline shrink uniformly until the text block clears the device top edge (recomputed per export size, since font sizes are absolute px); copy that already fits renders pixel-identical, and copy that cannot fit even at minimum scale logs a console warning instead of silently clipping

### Multi-Language Support
- **Multiple Languages**: Add translations for any language
- **Language labels with codes**: Project language list and “Add language” menu show **Name (code)** (e.g. `German (de)`) so short vs regional codes stay clear
- **Language Flags**: Visual language switcher with flag icons
- **AI-Powered Translation**: Auto-translate using Claude, OpenAI, or Google AI
- **Per-Screenshot Languages**: Different text per screenshot if needed
- **Localized Screenshots**: Upload language-specific screenshot images with auto-detection from filename
- **Smart Duplicate Detection**: Dialog to replace, create new, or skip when uploading matching screenshots
- **Multi-Language Export**: Export current language only or all languages in separate folders
- **Batch Import (automation)**: Sidebar **Batch Import** for bulk replace of screenshots and titles
  - Matches only the **N languages already selected** in the project (folder locale dirs / YAML locale files such as `en/`, `zh-CN/`, `ru-RU.yml` ↔ project `en` / `zh` / `ru`)
  - Screenshots align by **filename** across languages (`en/home.png` + `de/home.png` → one slot); no product-specific page list
  - Title YAML page keys match screenshot **names** the same way
  - Equivalent codes fan out when both are in the project (e.g. `ru` ≈ `ru-RU`, `pt` ≈ `pt-BR`) so one source file fills every matching language
  - Plan panel shows matched / missing / ignored locales before Apply
  - **Project slots win**: if the project already has N screenshots, extra import files or YAML page keys (e.g. a removed `home-overview-expanded`) are ignored — they do not create a blank slot

### Project Management
- **Multiple Projects**: Create, rename, and delete projects
- **Auto-Save**: All changes saved automatically to **IndexedDB** in the browser / desktop WebView (not to your export folder)
- **Project export/import**: Backup and restore full project dumps as JSON
- **Screenshot Count**: See screenshot counts in project selector

### User Interface
- **Dark / light themes**: Comfortable editing in either mode
- **Side Preview Carousel**: See adjacent screenshots while editing
- **Drag & Drop**: Reorder screenshots by dragging
- **Collapsible Sections**: Clean UI with expandable settings panels
- **Tab Persistence**: Remembers your active tab between sessions
- **Readable batch-import plan**: Log text uses theme primary/secondary colors so status stays legible on dark surfaces

## Batch Import

Use **Batch Import** in the sidebar when you already have a multi-locale screenshot tree and optional title YAML.

**Screenshots folder layout** (language directory → image files):

```text
my-shots/
  en/
    home.png
    stats.png
  de/
    home.png
    stats.png
  zh-CN/
    home.png
    stats.png
```

- Same **filename** → same screenshot slot across languages  
- Locale folder names are matched to project languages with common aliases (`zh-CN` → `zh`, `de-DE` → `de`, `pt-BR` → `pt`, `nb-NO` → `no`, …)  
- Optional size folders in the path (e.g. `6.9/`, `6.1/`, `5.5/`) are ignored for matching  

**Titles (YAML)** — one file per locale, or a multi-locale map:

```yaml
locale: en
brand: "My App"
pages:
  home:
    title: "Welcome"
    subtitle: "Start in seconds"
  stats:
    title: "Trends"
    subtitle: "See what matters"
```

Page keys should match screenshot names (`home` ↔ `home.png`). Select the YAML folder (or multi-select locale files), review the plan, then **Apply**. Extra YAML pages or image files beyond the project’s current screenshot list are skipped.

## Export notes

1. Click **Export all** (or export current).  
2. If the project has multiple languages, choose **current language** or **all languages**.  
3. When prompted, choose an **export folder** (recommended). Images are written as you go (`screenshot-1.png`, or `en/screenshot-1.png`, …).  
4. If a folder picker is unavailable, a ZIP is offered instead (PNG blobs, no recompression).  

**Desktop (Tauri)**: needs filesystem write permission for the path you select (bundled capabilities include write/mkdir for user-chosen paths).

**Where auto-save lives** (not export):

| Environment | Typical location |
|-------------|------------------|
| Desktop app (Tauri / WebKit) | App WebView data under the OS WebKit/WebsiteData area for the app id (IndexedDB database name: `AppStoreScreenshotGenerator`) |
| Browser | That browser’s origin storage for the page URL (IndexedDB + some `localStorage` for theme / API keys) |

Clearing site/app WebView data removes auto-saved projects. JSON project backup is separate (download/import).

## Getting Started

### Just Want to Use It?

Visit **[yuzu-hub.github.io/appscreen](https://yuzu-hub.github.io/appscreen/)** to use the tool directly in your browser. No installation needed!

---

### Want to Develop & Customize?

#### Option 1: With Claude Desktop (Easiest - No Technical Knowledge Required)

Perfect for non-technical users who want to run and modify the tool locally with AI assistance:

1. **Install GitHub Desktop**
   - Download from [desktop.github.com](https://desktop.github.com)
   - Install and sign in with your GitHub account

2. **Clone this repository**
   - Click the green "Code" button above → "Open with GitHub Desktop"
   - Choose where to save it (e.g., Documents folder)

3. **Install Claude Desktop**
   - Download from [claude.ai/download](https://claude.ai/download)
   - Sign in with your Anthropic account

4. **Open in Claude Desktop**
   - Open Claude Desktop app
   - Click the "Code" tab at the top
   - Click "Open Folder" and select the cloned repository folder

5. **Start the app**
   - Simply type: **"start the app"**
   - Claude will automatically start the server and tell you which URL to open in your browser
   - Claude monitors the server and reports any issues

6. **Make changes**
   - Ask Claude to modify features, fix bugs, or add functionality
   - Claude will show you the proposed commit message before committing
   - All changes are automatically saved to Git

No command line, no technical setup - just chat with Claude!

#### Option 2: Desktop app (Tauri + Vite) — recommended

```bash
cd submodules/appshots   # or your appscreen clone
npm install              # once
npm run tauri:dev        # Vite :5173 + Tauri window
```

One command starts **Vite** (HMR) and the desktop shell. No Python static server.

| Command | What it does |
|---------|----------------|
| `npm run tauri:dev` | `vite` + Tauri WebView (`devUrl` → `http://localhost:5173`) |
| `npm run tauri:build` | `vite build` → `dist/` embedded in the installable app |
| `npm run dev` | Browser-only Vite (no native folder dialog) |
| `npm run build` | Production static assets in `dist/` |

Batch Import / Export folder pickers use **Tauri native dialogs** in the desktop app.

#### Option 3: Browser only (Vite)

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

> Folder picking is more reliable in the **Tauri desktop app** (Option 2) than in Safari.

#### Option 4: VS Code Live Server

Prefer `npm run dev` instead. Live Server will not match the Vite `public/` layout as well.

#### Option 5: Docker

Run the pre-built Docker image from GitHub Container Registry:

```bash
# Using Docker directly
docker run -d -p 8080:80 ghcr.io/yuzu-hub/appscreen:latest

# Using Docker Compose
docker compose up -d
```

Then open `http://localhost:8080` in your browser.

#### Building locally

If you want to build the image yourself:

```bash
docker compose -f docker-compose.build.yml up -d
```

## Usage

1. **Upload Screenshots**: Drag and drop your app screenshots or click to browse (or use **Batch Import** for multi-locale folders)
2. **Choose Output Size**: Select the target device size from the sidebar
3. **Customize Background**: Choose gradient, solid color, or image background
4. **Position Screenshot**: Use presets or manually adjust scale, position, corner radius, and rotation
5. **Switch to 3D** (optional): Enable 3D mode for interactive iPhone mockup
6. **Add Text**: Enter your headline and optional subheadline; add project languages as needed
7. **Export**: Export the current image or all screenshots — pick a folder when prompted (or accept ZIP fallback)

## AI Translation

To use the AI-powered translation feature:

1. Click the Settings icon (gear) in the sidebar
2. Choose your AI provider (Claude, OpenAI, or Google)
3. Enter your API key from the respective provider's console
4. Add multiple languages to your headline/subheadline
5. Click the translate icon and use "Auto-translate with AI"

Your API key is stored locally in your browser and only sent to the respective AI provider's API.

## Tech Stack

- Vite 8 (dev server + production `dist/`)
- Vanilla JavaScript (classic scripts under `public/`, no SPA framework)
- HTML5 Canvas for 2D rendering (shared clip path for preview and export)
- Three.js for 3D device mockups
- IndexedDB for project persistence (auto-save)
- JSZip for ZIP fallback export
- Tauri 2 desktop shell (native folder dialogs + filesystem write)
- Google Fonts API for font picker
- Claude/OpenAI/Google APIs for translations
- Docker + nginx for containerized deployment

## Apps Using This Project

Built something with this tool? Add your app to the list by submitting a pull request!

| App | Description | Link |
|-----|-------------|------|
| Cable | Manage your 12V systems like Boats and RVs | [cable.yuzuhub.com](https://cable.yuzuhub.com) |
| Eno | Wine pairings and food pairings made easy | [eno.yuzuhub.com](https://eno.yuzuhub.com) |
| TravelRates Currency Converter* | Exchange Rates for Travelers | [apple.com](https://apps.apple.com/sg/app/travelrates-currency-converter/id6756080378) |
| Trakz Sales Tracker | Manage sales for restaurants and small businesses | [apple.com](https://apps.apple.com/us/app/trakz-sales-tracker/id6748954468) |
| AI Soccer Insights Football IQ | AI-powered football predictions and insights | [apple.com](https://apps.apple.com/us/app/ai-soccer-insights-football-iq/id6592649804) |
| Navegatime | time tracking for workers and business functions | [play.google.com](https://play.google.com/store/apps/details?id=com.companyname.NavegaTime) |
| Sommo | Your personal wine journey — scan labels, learn wine, and build your tasting journal | [sommo.app](https://sommo.app) |
| Dandelion: Write and Let Go | An ephemeral journal for writing to let go, not save. | [apple.com](https://apps.apple.com/us/app/dandelion-write-and-let-go/id6757363901) |
| *Your app here* | *Submit a PR to add your app* | *Your app link* |

## License

MIT License - feel free to use, modify, and distribute.

## Credits
- **Samsung Galaxy S25 Ultra 3D Model** by [mistJS](https://sketchfab.com/mistjs) - Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

- **iPhone 15 Pro Max 3D Model** by [MajdyModels](https://sketchfab.com/majdymodels) - Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Author

Proudly vibe coded by [Stefan](https://github.com/BlackMac) at [YuzuHub](https://yuzuhub.com/en) — building smart AI products from Düsseldorf, Germany.
