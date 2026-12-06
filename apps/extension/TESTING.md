# Focus extension test checklist

Automated message-boundary checks run with `node --test apps/extension/messageRules.test.js` and as part of root lint.

For a manual Chrome smoke check:

1. Load this folder as an unpacked extension from `chrome://extensions`.
2. Open the StudyLoop app on `http://127.0.0.1:5173` and save a small block list. Approve only the requested host permission.
3. Start both screen and paper sessions and confirm the selected host redirects to the extension's blocked page. Pause/end each session and confirm the rule is removed.
4. Open the extension popup and confirm it reads settings and reports whether blocking is active.
5. Confirm a non-local page cannot start a session through the extension bridge. The bridge accepts only HTTP localhost/127.0.0.1 on ports 5173–5199 and validates message shapes.
6. Turn on allow-only mode only for a dedicated manual check; Chrome requests broad host access because that mode must compare every main-frame navigation.
7. Confirm a paper session applies the configured blocking rules just like a screen session.

These checks do not test Chrome's permission UI automatically; repeat them after changes to the manifest or dynamic-rule behavior.
