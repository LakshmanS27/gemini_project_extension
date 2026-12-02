# Gemini Project Folders

Organize Google Gemini chats into color-coded project folders, directly in the sidebar.

Built with plain JavaScript and Chrome Manifest V3. Load the repository directly into Chrome to use it. The extension runs without a build step or runtime dependencies.

## Features

- Create, rename, color-code, reorder, and delete projects.
- Assign chats by dragging them onto a project or using **Move to project** on a sidebar chat.
- Create a project and assign a chat together with **Create & move**.
- Filter the sidebar by project, **All chats**, or **Unassigned**.
- Save folder mappings through Chrome sync storage, with automatic local fallback.
- Export and restore folders and assignments as JSON.
- Follow Gemini’s light or dark theme and support keyboard-accessible folder controls.

## Install locally

Use Chrome 120 or later and a Google account with access to Gemini.

1. Clone this repository, or download its source ZIP and extract it.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the repository root containing `manifest.json`.
5. Open [Gemini](https://gemini.google.com/app), refresh the page, and expand its sidebar.
6. Pin the extension from Chrome’s Extensions menu for quick access to backup and display settings.

Keep the source directory on your computer while the unpacked extension is installed. After changing its files, click **Reload** on its extension card and refresh Gemini.

## Use projects

Click **+** beside **Projects**, or **Create your first project**, to choose a name and color. You can also create a project from the toolbar popup.

Drag a chat onto a folder to assign it. Alternatively, hover or focus a chat link and activate **Move to project**. The assignment dialog also offers **Create project** and **Create & move**.

Select a project to filter the currently loaded sidebar history. **All chats** restores the full list, and **Unassigned** shows chats without a project. Use a project’s action button to edit it, move it up or down, or delete it. Projects also support drag reordering. Deleting a project moves its assignments to **Unassigned**.

### Backups and sync

Open the toolbar popup and choose **Export JSON** to save your library. **Import JSON** validates a backup and asks for confirmation before replacing the current folders and assignments. Export the current library before restoring another backup if you want to keep both copies.

Chrome sync storage supports cross-device synchronization when Chrome sync is enabled for extensions. If a storage request fails or exceeds a quota, changes are saved locally. Pending changes retry on the next library read or edit. The popup shows the current storage mode. A local fallback copy becomes available on other devices after synchronization succeeds.

The chat-count display preference is saved locally on each device. Folder mappings belong to the extension’s Chrome profile, and account-prefixed Gemini chat URLs are supported.

## Privacy and permissions

The extension stores project IDs, names, colors, and ordering, plus assigned chat IDs, titles taken from sidebar links, assignment timestamps, and a display preference. Its page integration is restricted to `https://gemini.google.com/*`.

Chrome’s `storage` permission supports saving and synchronizing this metadata. The implementation uses bundled scripts and styles. It makes zero external application network requests and never reads, stores, or transmits conversation messages or model responses. Chrome handles synchronization through its own storage service. JSON backups contain project metadata and chat mappings, including sidebar titles.

## Development

Use Node.js 20 or later for the test commands. Run them from the repository root.

```sh
node tests/storage.test.cjs
```

These dependency-free tests cover concurrent mutations, backup validation, sync fallback, worker restart recovery, remote changes, and metadata field validation.

For the browser regression, install Playwright as a local development dependency and download its Chromium build.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/sidebar.browser.cjs
```

The browser test loads the unpacked extension into a temporary profile and serves a simulated Gemini layout. It checks history-column placement, project creation and assignment, filtering, sidebar collapse and expansion, remounting, clone cleanup, and transcript exclusion. Validate page integration against live Gemini as well.

The browser runner accepts these optional environment variables.

| Variable | Purpose |
| --- | --- |
| `GPF_PLAYWRIGHT_PATH` | Path to an installed Playwright module. Defaults to resolving `playwright`. |
| `GPF_CHROMIUM_PATH` | Path to a Chromium executable. Defaults to Playwright’s bundled browser. |
| `GPF_SCREENSHOT_PATH` | Destination for a screenshot after the browser checks pass. |

### Source layout

| Path | Responsibility |
| --- | --- |
| `manifest.json` | Permissions, script order, and extension entry points |
| `background.js` | Service worker and serialized storage operations |
| `src/content/` | Sidebar detection, lifecycle, chat actions, and drag-and-drop |
| `src/content/ui/` | Shadow DOM project tree, dialogs, and isolated styles |
| `src/popup/` | Toolbar popup, backups, and display settings |
| `src/utils/` | Storage reconciliation, URL parsing, and theme helpers |
| `tests/` | Storage and browser regression checks |
| `icons/` | Packaged extension icons |

### Package a release

With the `zip` utility installed, run this from the repository root. Match the archive version to `manifest.json` when preparing future releases.

```sh
zip -r gemini-project-folders-1.0.0.zip manifest.json background.js icons src LICENSE
```

Generated archives are ignored by Git and can be attached to GitHub Releases. Store publication also needs listing assets and a public privacy-policy URL. This README describes the implementation’s data handling.

## Troubleshooting

- **Projects is missing** — Expand Gemini’s sidebar, reload the extension, and refresh Gemini. Check that Chrome permits the extension to run on Gemini.
- **Projects is misplaced after a Gemini update** — Report the sidebar layout, theme, Chrome version, and reproduction steps. A redacted screenshot or minimal HTML example helps diagnose structural changes.
- **The popup shows Saved locally** — A sync request failed or reached a quota. Your saved changes retry during later library activity. Export JSON for a separate backup.
- **An older chat is missing from a filter** — Scroll Gemini’s history to load that chat. Filtering operates on history rows Gemini has rendered.
- **A script reports an error** — Check the extension card at `chrome://extensions` and Gemini’s DevTools console. Remove private information before sharing logs.

## Contribute

Bug reports, accessibility improvements, sidebar compatibility fixes, documentation, and focused feature contributions are welcome. See [CONTRIBUTION.md](CONTRIBUTION.md) for setup, testing, and pull request guidance.

## License

Released under the [MIT License](LICENSE). This project is independently developed and is unaffiliated with Google. Gemini is a Google product.
