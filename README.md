# Rezka Grabber

A React Native (Android) app for searching, watching and downloading movies/series from rezka.ag directly on your device.

<table>
  <tr>
    <td><img src="assets/app_screen.jpg" alt="New releases" width="240" /></td>
    <td><img src="assets/screenshots/movie_info.jpg" alt="Title info with cast links" width="240" /></td>
    <td><img src="assets/screenshots/person.jpg" alt="Actor filmography" width="240" /></td>
  </tr>
  <tr>
    <td align="center">New releases</td>
    <td align="center">Title info, cast links</td>
    <td align="center">Actor filmography</td>
  </tr>
</table>

<img src="assets/screenshots/new_releases_landscape.jpg" alt="New releases in landscape / TV" width="736" />

_New releases in landscape (phone on its side or Android TV): filters move to a sidebar._

## Download

**[⬇ Download the latest release (APK)](https://github.com/pascal91DA/rezka-grabber/releases/latest)**

The link always opens the newest published release; grab the `.apk` from its _Assets_ section and install it on your Android device.

## Features

**Finding something to watch**

- **Search** movies and series by title; recently watched titles and a "Continue watching" banner on the start screen
- **New releases** feed: latest / popular / watching now, filtered by films, series, cartoons or anime
- Landscape and **Android TV** friendly layout — filters in a sidebar, the grid fills the screen
- **Title info**: poster, IMDb / Kinopoisk / HDrezka ratings, description, country, genre, cast
- **Cast & crew pages** — tap an actor or director to see every title with them on rezka
- **Franchise** block: all parts of a series of films in one list

**Watching**

- Choice of dubbing / subtitle tracks, with rezka's "which dub is popular" stats
- Option to **hide Premium-only dubs** (without a subscription they play only a short promo)
- Season and episode selection, subtitles, fullscreen player
- **Auto-play** of the next episode with pre-loading, and a **sleep timer**
- **Offline downloads** of HLS streams, played back in the built-in offline player

**Keeping track**

- Watch history that resumes the last translation / season / episode
- Lists: **Watch later**, **Watched** and **Blacklist** — add a title from the player menu or by
  long-pressing a poster; watched and blacklisted titles are hidden from new releases and search

**Settings**

- Accent colour, rezka **mirror** (automatic switching or a fixed one), Premium dubs, list management

## Build & Tooling

The project uses **Expo Continuous Native Generation**: the native `android/` folder is **not** in the repository — it is generated from `app.json` by `npx expo prebuild` and then built with **Gradle**. There is no Expo Go / EAS flow. Native settings belong in `app.json`; hand edits in `android/` are lost on the next `expo prebuild --clean`.

> Only **Android** is supported. There is no working iOS target.

## Requirements

- Node.js 22.13+ (required by React Native 0.88)
- JDK 17
- Android SDK + platform tools (Android Studio recommended); `ANDROID_HOME` must point to the SDK
- Gradle comes with the generated wrapper (`android/gradlew`) — no separate install needed

## Setup

```bash
npm install
npx expo prebuild --platform android   # generates android/
```

Re-run `npx expo prebuild --platform android` after changing `app.json` or native dependencies.

## Running (development)

Build a debug version, install it on a connected device / emulator and start Metro:

```bash
npm run android
```

Or drive Gradle directly:

```bash
cd android
./gradlew installDebug      # Windows: gradlew.bat installDebug
```

### Web (development only)

rezka.ag blocks cross-origin requests from a browser, so the web build goes through a local proxy:

```bash
npm run web:dev    # proxy on :3001 + Expo web bundler
```

The web version is handy for working on the UI; video playback and downloads are Android-only.

## Building a release APK

```bash
cd android
./gradlew assembleRelease   # Windows: gradlew.bat assembleRelease
```

Add `-PreactNativeArchitectures=arm64-v8a` to build for one ABI only — much faster and a smaller APK.

The APK is written to:

```
android/app/build/outputs/apk/release/app-release.apk
```

> **Signing:** the release build is currently signed with the **debug keystore**. For a real distributable build, generate your own keystore and configure release signing — see https://reactnative.dev/docs/signed-apk-android.

> **Shared Windows / Linux checkout:** generated caches (`android/build/generated/autolinking`, `android/app/.cxx`, `node_modules/*/android/.cxx`) store absolute paths. After switching OS, delete them or run `npx expo prebuild --clean`, otherwise Gradle fails with "No matching variant … No variants exist".

## Tests & linting

```bash
npm test               # Jest, run once
npm run test:watch     # watch mode
npm run test:coverage
npm run lint           # ESLint + Prettier
npm run lint:fix
```

## How to Use

### 1. Search

Type a title in the **Поиск** (Search) tab. Results show poster, title, original title, year and rating. If you have history, a **Continue watching** banner appears on top.

### 2. New Releases

The **Новинки** tab lists the latest titles. Switch between _Последние / Популярные / Сейчас смотрят_ and narrow down to films, series, cartoons or anime. Long-press a poster to add it to a list; titles marked watched or blacklisted disappear from the feed.

### 3. Player Screen

Tap any title to open it:

| Step            | What to do                                                                  |
| --------------- | --------------------------------------------------------------------------- |
| **Info**        | Tap **О фильме / О сериале** for ratings, description and cast              |
| **Translation** | Pick a dub or subtitle track; "Не можешь выбрать озвучку?" shows popularity |
| **Season**      | Select a season (series only)                                               |
| **Episode**     | Select an episode (series only)                                             |
| **Load**        | Tap **Загрузить видео** — the app fetches and plays the stream              |

The **⋮** menu in the header holds auto-play, hiding Premium dubs, the sleep timer and **Добавить в список** (add to a list).

### 4. Cast & Crew

In the title info, actor and director names are links. A person's page shows their photo, birth date and place, and the full filmography; if they have several careers (actor, director…) switch between them with the tabs.

### 5. Downloads

Save a stream from the player to the device. Downloads live in the **Загрузки** tab and play in the built-in offline player — no network required.

### 6. History & Lists

Every loaded video is saved to **История** (History), together with the **Посмотреть позже** (Watch later) list. **Watched** and **Blacklist** are managed from **Настройки** (Settings).

## Project Structure

```
src/
├── components/
│   ├── MovieCard.tsx           # Search result card
│   ├── MovieGridCard.tsx       # Poster card for grids (new releases, person page)
│   ├── MovieInfoCard.tsx       # Title info: ratings, description, cast links
│   ├── MovieListsDialog.tsx    # "Add to list" dialog
│   ├── PlayerMenu.tsx          # ⋮ menu on the player screen
│   ├── SavedMovieList.tsx      # Shared list UI (watched / blacklist)
│   └── SleepTimerDialog.tsx    # Sleep timer UI
├── context/
│   ├── ThemeContext.tsx        # Accent colour palette
│   └── TimerContext.tsx        # Sleep timer state
├── constants/
│   └── categories.ts           # New-releases filters and content types
├── screens/
│   ├── SearchScreen.tsx        # Search + continue watching
│   ├── NewReleasesScreen.tsx   # New releases feed (portrait / landscape layouts)
│   ├── PlayerScreen.tsx        # Player, translations, seasons, episodes, info
│   ├── PersonScreen.tsx        # Actor / director filmography
│   ├── HistoryScreen.tsx       # History + watch later
│   ├── DownloadsScreen.tsx     # Offline downloads
│   ├── OfflinePlayerScreen.tsx # Plays downloaded streams
│   ├── SettingsScreen.tsx      # Settings
│   ├── WatchedScreen.tsx       # Watched titles
│   ├── BlacklistScreen.tsx     # Hidden titles
│   └── DebugWebViewScreen.tsx  # WebView debugging
├── services/
│   ├── rezkaService.ts         # HTTP client, HTML parsing, stream URL extraction
│   ├── anubisService.ts        # Solves rezka's Anubis anti-bot challenge
│   ├── mirrorService.ts        # rezka mirrors, automatic switching
│   ├── premiumSetting.ts       # "Hide Premium dubs" setting
│   ├── downloadService.ts      # Download management
│   ├── hlsDownloader.ts        # HLS segment downloading
│   ├── historyService.ts       # Watch history
│   ├── movieListStore.ts       # Shared storage for title lists
│   ├── watchLaterService.ts    # Watch later
│   ├── watchedService.ts       # Watched
│   └── blacklistService.ts     # Blacklist
├── types/                      # Movie, Person, Stream, navigation
└── utils/
    ├── streamParser.ts         # Stream URL decoding
    ├── vttParser.ts            # Subtitle (VTT) parsing
    ├── sha256.ts               # Hashing for the Anubis challenge
    └── color.ts                # Accent palette maths
```

## Tech Stack

| Package                         | Purpose                                                               |
| ------------------------------- | --------------------------------------------------------------------- |
| React Native 0.88 + React 19    | Mobile framework (New Architecture, Hermes)                           |
| Expo SDK 58 modules             | File system, screen orientation, splash screen, etc. — CNG / prebuild |
| TypeScript                      | Strict typing for everything under `src/`                             |
| React Navigation 7              | Bottom tabs + native stack navigation                                 |
| react-native-video              | Video playback                                                        |
| react-native-webview            | WebView (stream extraction / debugging)                               |
| axios                           | HTTP requests                                                         |
| htmlparser2-without-node-native | HTML parsing                                                          |
| AsyncStorage                    | History, lists and settings storage                                   |

## Notes

The app parses HTML from rezka.ag. If search, new releases or playback suddenly stop working, check the parsers in `src/services/rezkaService.ts` and `src/utils/streamParser.ts` against the current page markup first.
