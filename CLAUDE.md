# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

App Store Screenshot Generator - a tool for creating App Store marketing screenshots.
Vanilla JS + HTML5 Canvas + Three.js, wrapped for desktop with **Tauri 2**, frontend via **Vite 8**.

## Agent Instructions

**Development:**
- Prefer `npm run tauri:dev` (Vite on `:5173` + Tauri window). Do **not** use `python3 -m http.server`.
- Browser-only: `npm run dev` → open `http://localhost:5173`
- The agent should NOT ask the user to start the server manually when it can start `npm run tauri:dev` / `npm run dev` itself

**Git & Commits:**
- The agent should handle all git operations automatically (add, commit, push)
- Before creating a commit, the agent MUST show the proposed commit message to the user and wait for approval
- Only after user approval should the agent proceed with the commit
- The agent should follow standard git commit message conventions

## Development

```bash
npm install
npm run tauri:dev
# or
npm run dev
```

Prefer `npm run tauri:dev` (Vite on `:5173` + Tauri window). Do **not** use `python3 -m http.server`.

Production static build: `npm run build` → `dist/`.
Desktop package: `npm run tauri:build`.

## Architecture

**Layout:**

- `index.html` / `styles.css` — Vite entry (HTML + CSS)
- `public/*.js` — classic global scripts (`app.js`, `batch-import.js`, …) copied as-is
- `public/img`, `public/models` — static assets
- `vite.config.js` — Vite 8 + Tauri fixed port `5173`
- `src-tauri/` — Tauri 2 shell (dialog / fs / opener)

**Main scripts (under `public/`):**

- `app.js` - All application logic
- `three-renderer.js` - Three.js 3D rendering for device mockups
- `language-utils.js` - Language detection, localized images
- `batch-import.js` - Multi-locale folder + YAML batch import (Tauri dialog when available)

**Key patterns in app.js:**

- `state` object at top holds all application state (screenshots, settings, text, background config)
- `updateCanvas()` is the main render function - call after any state change
- `saveState()` persists to IndexedDB, called automatically in `updateCanvas()`
- `syncUIWithState()` updates all UI controls to reflect current state
- Project management uses IndexedDB with two stores: `projects` (data) and `meta` (project list)
- Per-screenshot settings: each screenshot stores its own background, device, and text settings

**Canvas rendering pipeline (in updateCanvas):**
1. `drawBackground()` - gradient/solid/image with optional blur and overlay
2. `drawScreenshot()` - positioned, scaled, rotated screenshot with shadow and border
3. `drawText()` - headline and subheadline with multi-language support
4. `drawNoise()` - optional noise texture overlay

**3D rendering (in three-renderer.js):**
- Uses Three.js with GLTFLoader for iPhone 15 Pro Max model
- `initThreeJS()` - initializes scene, camera, renderer, and lights
- `loadPhoneModel()` - loads the 3D iPhone model from `models/iphone-15-pro-max.glb`
- `renderThreeJSToCanvas()` - renders 3D scene to export canvas with full resolution
- `renderThreeJSForScreenshot()` - renders 3D for specific screenshot (side previews)
- Drag-to-rotate interaction on the 3D preview canvas

**Multi-language text:**
- `state.text.headlines` and `state.text.subheadlines` are objects keyed by language code
- `getTextSettings()` returns either global or per-screenshot text depending on toggle state
- AI translation calls Claude/OpenAI/Google API directly from browser (requires API key in settings)

**Localized screenshots (in language-utils.js):**
- Each screenshot has `localizedImages` object keyed by language code (e.g., `{ 'en': {...}, 'de': {...} }`)
- `detectLanguageFromFilename()` - parses suffixes like `_de`, `-fr`, `_pt-br` from filenames
- `getScreenshotImage(screenshot)` - returns image for current language with fallback chain
- `findScreenshotByBaseFilename()` - matches uploads to existing screenshots by base name
- Duplicate detection shows dialog with Replace/Create New/Skip options when uploading matching files

**UI Components:**
- Right sidebar has three tabs: Background, Device, Text
- Collapsible toggle sections for Noise, Shadow, Border, Headline, Subheadline
- Device tab has 2D/3D mode selector with different controls for each mode
- Side preview carousel with sliding animation between screenshots
- Project selector dropdown with screenshot counts
- Gradient editor with draggable color stops

## Key Functions

**Project & Screenshots (app.js):**
- `createProject()` / `deleteProject()` / `switchProject()` - async, must await and call `updateProjectSelector()` after
- `handleFiles()` - processes uploaded images, detects language, shows duplicate dialog if needed
- `createNewScreenshot()` - creates screenshot entry with localized image support
- `exportCurrent()` / `exportAll()` - generates PNG downloads from canvas (ZIP for batch export)
- `applyPositionPreset()` - applies preset screenshot positioning (centered, bleed, tilt, perspective, etc.)
- `transferStyle()` - copies style settings from one screenshot to another
- `slideToScreenshot()` - animates carousel transition between screenshots
- `updateSidePreviews()` - renders adjacent screenshots in side preview canvases

**Language Utils (language-utils.js):**
- `detectLanguageFromFilename()` - extracts language code from filename suffixes
- `getBaseFilename()` - strips language suffix and extension for matching
- `findScreenshotByBaseFilename()` - finds existing screenshot with same base name
- `getScreenshotImage()` - returns localized image for current language with fallbacks
- `addLocalizedImage()` / `removeLocalizedImage()` - manage per-language images
- `showDuplicateDialog()` - async dialog for handling duplicate uploads
- `showExportLanguageDialog()` - dialog for choosing export scope (current/all languages)

## External Dependencies

- **Vite 8** - dev server + production `dist/`
- **Tauri 2** - desktop shell (`pnpm tauri:dev` / `pnpm tauri:build`)
- **Three.js** (r128) - 3D rendering for device mockups
- **GLTFLoader** - loads iPhone 3D model
- **JSZip** - creates ZIP files for batch export
- **Google Fonts API** - font picker with 1500+ fonts
