# Contributing to Gemini Project Folders

Thank you for helping improve Gemini Project Folders. Contributions can include bug reports, documentation, accessibility, compatibility with Gemini layouts, tests, and implementation changes.

## Find a place to start

Browse the repository’s issues for work that interests you, or open an issue describing an improvement. Small, focused fixes can go straight to a pull request. For changes to permissions, stored data, or the main user flow, explain the proposal in an issue first so maintainers can discuss the approach with you.

For bug reports, include the expected behavior, actual behavior, reproduction steps, Chrome version, extension version, and whether the sidebar is expanded or collapsed. Mention the theme and whether the Gemini URL uses an account prefix such as `/u/1/`. Redact account details and chat titles from screenshots, logs, and HTML examples.

## Set up your checkout

1. Fork the repository and clone your fork.
2. Create a branch with a descriptive name, such as `fix/sidebar-placement`.
3. Load the checkout root through **Load unpacked** at `chrome://extensions` with **Developer mode** enabled.
4. Open Gemini and expand its sidebar.

The extension loads directly from source. Node.js 20 or later is used for tests. Optional browser tests use Playwright. See the [README](README.md#development) for the commands and environment variables.

After editing content scripts, the manifest, or the worker, reload the extension and refresh Gemini. Use sample chats when developing UI and preparing screenshots.

## Implementation guidelines

### Keep page integration resilient

- Select chat links with stable URL structure and semantic landmarks or ARIA attributes. Support `/app/<chatId>` and `/u/<account>/app/<chatId>` through the existing URL parser.
- Keep selectors independent of obfuscated or minified Gemini classes.
- Mount UI within the history content column and account for collapsed sidebars and empty history.
- Keep observer work debounced and idempotent. Re-rendering, cloning, or replacing a sidebar should leave a single functional project tree.
- Use Shadow DOM for controls and styles. Scope any page-level styling to extension-owned attributes.
- Preserve keyboard access, visible focus, dialog labels, and theme support.

### Preserve privacy and data integrity

- Read chat titles from sidebar anchors. Chat messages and model responses are outside the extension’s data model.
- Keep runtime assets bundled and permissions limited to the feature’s needs.
- Route mutations through the project manager and service worker. Preserve serialized writes, the local journal, sync reconciliation, and recovery after partial failure or worker restart.
- Validate imported data before applying it. Keep existing backups readable, or document and test a migration if a schema change becomes necessary.
- Use text-safe DOM APIs for titles and names, such as `textContent`.

### Keep changes maintainable

Follow the existing plain JavaScript style, use descriptive names, and reuse shared helpers. Keep pull requests focused on the problem they solve. Explain any new dependency, permission, or abstraction in the pull request. Check that documents and examples match the resulting behavior.

## Verify a change

Run the storage tests from the repository root.

```sh
node tests/storage.test.cjs
```

For page integration changes, run the browser regression as well.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/sidebar.browser.cjs
```

Add or extend a regression test when fixing behavior the existing tests would miss. Choose checks that exercise the user outcome or a data-integrity guarantee.

Manually check the affected flow in live Gemini. For sidebar changes, exercise collapse and expansion, chat navigation, a new chat, light and dark themes, assignment, and filtering. For storage changes, check persistence after refresh, JSON round trips, and fallback behavior. Describe the checks you completed and any coverage gaps in your pull request.

## Open a pull request

Include a clear explanation of the problem and the resulting behavior. Link a related issue when one exists. Add reproduction steps and before-and-after screenshots for visible changes, using sample data. List the tests you ran and any remaining limitations.

Commit source files, required icons, documentation, and relevant tests. Keep release ZIPs, browser profiles, credentials, personal mapping backups, test output, and dependency folders out of commits. `.gitignore` covers the common local artifacts. Check the staged diff before pushing.

Maintainers may request adjustments during review. Respond with the reasoning behind your approach, update the change when needed, and keep discussion respectful and focused on the code and its users.

## License

Contributions are provided under this repository’s [MIT License](LICENSE).
