# YouTube Playlist Cleaner

![Userscript](https://shields.io)
[Installation](#installation) · [Changelog](https://github.com/John-nata/YT-Playlist-Cleaner/blob/main/changelog.md) · [Features](#features) · [Configuration](#configuration) · [Support](#support)


## Overview

YouTube Playlist Cleaner is a userscript that helps you tidy up your YouTube playlists by automatically removing videos based on customisable settings. Version 2.0 introduces advanced features like batch processing, dark mode, unavailable-video filtering, age-based deletion rules, and 17 new language translations for a refined experience.

The development of this script was inspired by [@colejd's work](https://gist.github.com/astamicu/eb351ce10451f1a51b71a1287d36880f?permalink_comment_id=4489588#gistcomment-4489588).

This script has been further optimised with the help of Antigravity.

## Screenshot

![image](https://github.com/user-attachments/assets/93373b7a-6087-4336-b87d-86066c73c498)

## Installation

1. Install a userscript manager like Tampermonkey or Greasemonkey in your browser.
2. Click on the following link to install the script: [Install YouTube Playlist Cleaner]([https://github.com/John-nata/YT-Playlist-Cleaner/raw/main/YT-playlist-cleaner.js](https://github.com/John-nata/YT-Playlist-Cleaner/raw/refs/heads/main/YT-playlist-cleaner.user.js))
3. The script will automatically run when you visit a YouTube playlist page.

---

## Features

- NEW **Compact & expandable dashboard**: Resizable floating UI that starts compact, expands into a 2-column dashboard for advanced filters, and minimizes into a floating dock pill.
- NEW **Live Active Dashboard**: Integrated log console, animated progress bar, and simplified ETA (`~X min`).
- NEW **Auto Dark Mode & SPA-aware**: Automatically syncs with YouTube's theme and hides/pauses cleanly when navigating away from playlists.
- **Threshold-based deletion**: Automatically remove videos from YouTube playlists based on watch-percentage thresholds.
- **Unavailable video filter**: Target only private and deleted videos.
- **Age-based deletion**: Skip videos added within the last N days.
- **Batch processing & smart delays**: Configurable delays, auto-pause intervals, and shuffle order to avoid rate limiting.
- **Optimized auto-scroll**: Fast single-pass startup scroll for standard runs and deep scanning for unavailable videos.
- **Full playback controls**:Start, Pause, Resume, and contextual Stop with instant target counter updates.
- **Multi-language support**: Supports 34 YouTube interface languages.

Now at **v3.0.0** (2026‑11‑29) [See full changelog ›](https://github.com/John-nata/YT-Playlist-Cleaner/blob/main/changelog.md)

## Usage

1. Navigate to any YouTube playlist page.
2. The script will add a "YT Playlist Cleaner" window to the page.
3. Adjust the settings as desired
4. Click "Start Deleting" to begin the process.
5. Use the "Pause" and "Resume" buttons to control the cleansing process as needed.

## Configuration

Customise the script's default behaviour by modifying the `config` object in the script:

```javascript
let config = {
  threshold: 0,
  minDelay: 2,
  maxDelay: 12,
  maxDelete: 400,
  pauseAfter: 100,
  pauseDuration: 60,
  shuffleDelete: false,
  autoScrollEvery: 25,
  themeMode: 'auto', // 'auto' | 'dark' | 'light'
  onlyUnavailable: false,
  deleteOlderThanDays: 0,
  minimized: false,
  advancedExpanded: false
};
```

## Compatibility

This script is designed to work on the following URLs:

-   `http*://*.youtube.com/playlist*`
-   `http*://youtube.com/playlist*`

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Disclaimer

This script is not affiliated with or endorsed by YouTube. Use it at your own risk and in compliance with YouTube's terms of service.

## Support

If you encounter any issues or have suggestions for improvements, please open an issue on the GitHub repository.

----------

Happy playlist cleaning!
