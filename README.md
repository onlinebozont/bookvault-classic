# BookVault Classic

A parchment theme for BookVault with clickable book information and an **Other versions** panel. The Tampermonkey script includes the full stylesheet.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) and enable it in your browser.
2. [Install BookVault Classic Links](https://raw.githubusercontent.com/onlinebozont/bookvault-classic/main/bookvault-classic.user.js) and confirm **Install** or **Update** in Tampermonkey.
3. Refresh [BookVault](https://bookvault.cc/torrents) and select **List** under **Layout**.

No Extra CSS entry is required. If BookVault already loads the Classic theme, the script skips its bundled copy. Keep only one copy of the userscript enabled.

## Use

- Click an **author** to search their name, or a **title** to open that torrent.
- Click a **year** to search for the year in torrent names. Click a **format** to filter results.
- Open **Other versions** below the title and select a format to view another edition. Use **Search by title** for a broader search.

The script checks up to four pages of BookVault search results using your current session. It matches the author and title in torrent names and skips the current torrent. Unusual names or different spellings can cause missed matches.

## Theme only

For the theme without the extra links, use the [standalone stylesheet](https://onlinebozont.github.io/bookvault-classic/bookvault-classic.css) in BookVault’s **Extra CSS** URL field.

Disable **BookVault Classic Links** in Tampermonkey and refresh to turn off the script. A separately configured stylesheet will remain active.
