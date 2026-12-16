# Frontend source-recovery audit

Audit date: 2026-12-17  
Branch: `refactor/afrodar-app-structure`

## Findings

- The preserved Claude export is `frontend/public/claude-original.html`; its Git blob SHA matches the unchanged root export recorded for the source: `e5f9dc79ec4ac293ebd135ea516f9e6a5797c16c`.
- The active entry page is `frontend/index.html`. It loads the bundled React app and several compatibility/runtime scripts.
- The main application bundle is `frontend/src/js/app/claude-react-app.bundle.js` (326,485 characters; blob SHA `7c737f3e28feea071cda8c77e8d1aaf1a10598f3`). It is a minified, single-line React production bundle.
- Static inspection found no `sourceMappingURL`, source-map marker, readable component/function declarations, or React development JSX metadata in the bundle. No source map was found by repository search.
- The bundle includes React 18.3.1 runtime code and ends by mounting the application with `createRoot(...).render(...)`. The original component source and module boundaries are not recoverable from the checked-in artifact alone.
- `frontend/package.json` exists and defines Vite `dev`, `build`, and `preview` scripts, with React 19, React DOM 19, Vite 7, and the React Vite plugin. No `frontend/vite.config.js` or `frontend/vite.config.mjs` was found at the checked paths; Vite can use its defaults.
- Runtime helper scripts are standalone IIFEs and do not import application modules. They provide compatibility behavior around safe areas, the legacy records API, Meta-host device permissions, external links, inline-media navigation, and artifact keyboard focus. Some are specific to the original hosted artifact environment and must be tested before removal.
- The app bundle still relies on the legacy relative `actions` endpoint for persistence. The presence of the Supabase project and schema does not mean this frontend has been migrated to Supabase Auth or Data API.

## Safe conclusion

Do not split the minified bundle by guessed screens or function names. That would create artificial module boundaries and risks changing behavior or the exact Claude UI.

The safe path is to retain the bundle as the behavioral reference, build maintainable React source separately, and migrate one screen/workflow at a time. Each replacement must be checked against the original UI and its interactions before it becomes active. Keep the original root `index.html` and `main` unchanged.

## Current limitations

- No source map or original component source was found.
- No visual audit or deployed preview was completed by this audit.
- No Supabase frontend integration was completed by this audit.
- No Android/Capacitor packaging was completed by this audit.
