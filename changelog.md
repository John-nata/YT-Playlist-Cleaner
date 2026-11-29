# Changelog

All notable changes to the script are documented in this file.
Dates use the format YYYY-MM-DD.

## [3.0.0] - 2026-11-29
### ✨ Added
- **Compact & Expandable Dashboard UI**: Opens in a compact single-column layout by default and smoothly expands into a 2-column dashboard when toggling **Advanced Filters**.
- **Resizable Window & Persistent Layout**: Added `resize: both` support with saved window position and dimensions in `localStorage`.
- **Minimized Floating Pill**: Added a compact dock pill anchored at `top: 60px; right: 24px;` to stay clear of bottom notifications.
- **Active Dashboard & Live Console**: Added an in-UI bounded log console (with `Clear` button), live target counter (`Deleted: 0 / X` synced on input and start), animated progress bar, and simplified ETA (`~X min` / `< 1 min`).
- **Modern Controls**: Added `−` / `+` stepper inputs with unit badges and toggle switches.
- **Contextual Stop Button**: Added a dedicated `Stop` button that appears only while running/paused to abort cleanly and reset the UI.

### 🔄 Changed
- **Action Button State Machine**: Replaced separate Start/Pause buttons with a single morphing button (`Start Deleting` → `Pause` ↔ `Resume`).
- **Visual Redesign**: Applied subtle satin gradients and smooth `cubic-bezier` animations for both Light and Dark themes (without `backdrop-filter: blur`).
- **SPA Scope**: Updated `@match` to `youtube.com/*` so the script tracks YouTube client-side navigation reliably.

### 🔧 Fixed
- **SPA Navigation Leak**: Listens to `yt-navigate-finish` and `yt-page-data-updated` on `document`, `popstate`, and URL changes to automatically hide the UI/pill and pause deletion when leaving `/playlist`.
- **Dark Mode & Double-Click Bug**: Replaced legacy boolean `darkMode` with `'auto' | 'dark' | 'light'` (`themeMode: 'auto'` by default), detecting `html[dark]`, `ytd-app[dark]`, `ytcfg`, and OS preference, and syncing theme classes immediately on mount.

### ⚡ Improved
- **Faster Startup Scroll**: Performs a single quick scroll pass at launch for standard runs; deep multi-pass scrolling now runs only when **Delete only unavailable** is enabled.

### [2.0.5] - 2026-03-02
#### 🔧 Fixed
- Trusted types security: Fixed a critical bug where the UI wouldn't appear for some users due to YouTube's strict CSP (Content Security Policy). Added a sanitization layer for `innerHTML` assignments.
- Infinite autoScroll loop: Fixed an issue where the script would keep scrolling and re-scanning indefinitely after processing all videos. The script now correctly tracks and ignores skipped videos to ensure it reaches the completion state.
- Improved compatibility: Added `@grant none` to the metadata to ensure the script runs correctly in the latest versions of Tampermonkey and Greasemonkey 4.x.
- Auto-update metadata: Added @updateURL and @downloadurl to metadata for automatic script updates
- Reliability: Added better guards for UI elements to prevent "Sink type mismatch" and other DOM-related errors during startup.

## [2.0.4] - 2026-02-19

### Changed
- Updated default settings values
- Updated welcome message

### Fixed
- Logging: fixed `originalLog` initialisation order and removed duplicate declaration
- Stability: added null/existence guards for UI elements (`countdownText`, `menuButton`, `updateConfigFromInputs`)
- Scrolling: fixed `autoScroll` to better handle dynamic/lazy-loaded content
- Security: mitigated TrustedTypes policy conflicts with try/catch
- Notifications: added a guard to prevent infinite recursion

### Removed
- Removed stray `focus_chain()` call at end of file
- Removed unused `createProgressBar()` function


## [2.0.2] - 2026-02-11

### Fixed
- Early stopping: fixed an issue where the script stopped after the first batch due to YouTube lazy loading; the script now scrolls and re-scans until the deletion target is met
- Dark mode button: fixed a drag-and-drop vs header-buttons conflict that made the toggle unresponsive for some users

### Improved
- Unavailable video handling: removed the legacy “Delete private videos” option; use “Delete only unavailable videos” (covers private + deleted more reliably)
- UX: added an ℹ️ tooltip next to “Delete unavailable” reminding users to enable “Show unavailable videos” in the playlist sidebar


## [2.0.1] - 2026-02-10
Based on @zorak1103’s commit.

### Fixed
- Notification spam: suppressed video progress logs and auto-pause messages (console-only until next update)
- `waitForElement` crash: fixed undefined `app` variable; added a 5s timeout to prevent infinite waiting

### Improved
- Error handling: `deleteVideo` now distinguishes “menu timeout” vs “missing button” and increments count only on success
- CSS/input: replaced invalid inline pseudo-classes with JS event listeners; added specific class names (e.g., `cleaner-input-threshold`)
- Logging: moved retry/status logs to console with ✓/✗ indicators


## [2.0.0] - 2026-02-09

### Added
- Unavailable video filter: only delete [Private video] or [Deleted video] entries
- Age-based deletion: skip videos added within the last N days
- 17 new language translations: Swedish, Danish, Norwegian, Finnish, Ukrainian, Romanian, Slovak, Bulgarian, Croatian, Greek, Catalan, Hindi, Thai, Vietnamese, Indonesian, Malay, Filipino

### Changed
- UI redesign with a YouTube/Material Design hybrid aesthetic
- Header, status badge, dark mode toggle, scrollable content area, progress bar, and button styling improvements

### Fixed
- Fixed completion message showing the wrong video count
- Fixed skip notifications spamming the UI
- Fixed pause/resume state machine with proper logging
- Fixed dark mode not styling all elements correctly
- Fixed Polish, Turkish, Czech incomplete translations
- Fixed Chinese typo in translations

### Technical
- Added `skippedCount` state tracking
- Added `pauseNotificationId` for persistent notification management
- Skip reasons now log to console only via `originalLog`
- Progress bar now uses CSS width instead of a `<progress>` element


## [1.6.0]

### Fixed
- Chrome Trusted Types policy issue: resolved `TrustedHTML` assignment error by implementing a Trusted Types policy (credits: @f0x4, see issue #2)

### Changed
- Pause/resume logic: updated outdated logic for smoother playlist management
- Logging: enhanced logs for better debugging and user feedback


## [1.2.0 → 1.5.1]

### Improved
- Error handling: smart pauses for excessive errors, progressive backoff for consecutive failures, more detailed error messages
- Performance: improved scrolling with debouncing, more efficient DOM queries, lower memory usage during processing
- UI: upgraded notifications (animations, progress bars), responsive design, close buttons

### Technical
- Configuration: settings stored locally and persist between sessions, validation added
- Code: refactored processing logic, robust error handling, correct initialisation sequence

### Fixed
- Resolved scrolling issues on longer playlists
- Fixed deletion confirmation glitches
- Addressed UI issues with large playlists
- Eliminated notification memory leaks
- Fixed multiple instances of the UI appearing
