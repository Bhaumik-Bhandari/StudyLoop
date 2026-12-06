# StudyLoop Focus extension

This is an optional Chrome Manifest V3 extension for the local StudyLoop prototype. It applies site blocking while a **screen or paper** focus session is active. Paused sessions do not block sites.

## Download and load it in Chrome

1. Download `studyloop-focus-extension-v0.2.2.zip` from Settings → Extension, or open `/downloads/studyloop-focus-extension-v0.2.2.zip` on the StudyLoop website.
2. Extract the ZIP to a folder that you will keep on this computer.
3. In Chrome, visit `chrome://extensions` and turn on **Developer mode**. In Edge, use `edge://extensions`.
4. Choose **Load unpacked** and select the extracted StudyLoop Focus folder.
5. Open StudyLoop and the extension popup, edit your blocked/allowed domain lists, and approve Chrome’s site-access prompt.

The package includes a public manifest key, so its extension ID is consistent across downloads and the local StudyLoop web build connects without asking users to edit `.env`. You need to load the unpacked folder once per browser profile. Chrome and Edge require Developer mode for downloaded extensions that are not distributed through their stores; a true one-click install requires a published store listing.

The popup includes selectable common distraction sites and a field for more sites to block. Type a supported site name such as `Instagram` or enter a domain. In allow-only mode, enter study-site names such as `Google Docs`, `Google Classroom`, `Moodle`, or `Wikipedia`. Name matching uses a local list and does not call an AI service. To rebuild the downloadable ZIP after changing extension files, run `npm run package:extension` from the project root. The web build serves the generated package from `apps/web/public/downloads/studyloop-focus-extension-v0.2.2.zip`.

If you already loaded an older unpacked version, extract the update into the same folder and press **Reload** on the extension card at `chrome://extensions` (or `edge://extensions`). Then reopen the popup. Saving new site selections may ask for permission to the selected blocked sites; allow-only mode requests permission to all websites.

Chrome asks for access to websites because the extension must be able to redirect top-level navigation to domains the student chooses. The default mode requests access only to the blocked sites when the student saves the list in the extension popup. Allow-only mode requests access to all websites so Chrome can redirect every site outside the allowlist. Chrome remembers granted site access until the user revokes it, while blocking rules run only during active screen or paper sessions. Review that permission prompt before granting access. The extension uses Chrome's declarative request rules; it does not read or save page content or browsing history. Its settings and current session are stored in `chrome.storage.local` on this device. Chrome's declarative rules change matching requests without the extension intercepting or viewing their contents.

Blocking applies to top-level HTTP and HTTPS page navigation. It does not block embedded resources, browser-internal pages, or other apps. The allow-only option redirects other web domains except localhost development addresses. The default blocked list is editable.

The web app and extension communicate only on `localhost` or `127.0.0.1` development ports 5173–5199 in this prototype. Before a production deployment, add the exact HTTPS app origin to both `externally_connectable.matches` in `manifest.json` and the exact origin allowlist in `service-worker.js`, then rebuild and redistribute the package. Do not use a broad wildcard origin: only the StudyLoop website should be able to send it session commands.

This is development source, not a published or reviewed Chrome Web Store extension. Do not enter real student data into the prototype.
