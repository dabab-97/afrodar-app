# Project structure and migration plan

## Verified starting point

At the start of this refactor, the repository contained:

- `index.html`: the original Meta AI export (about 426 KB).
- `README.md`: repository overview and working rules.

The original `index.html` is intentionally kept at the repository root and must remain unchanged until a separately verified replacement is ready.

## Target layout (planned, not yet implemented)

```text
afrodar-app/
├── index.html                 # Original export; preserve during migration
├── public/                    # Verified static files only
├── src/                       # Extracted application source
│   ├── components/
│   ├── features/
│   ├── services/
│   ├── styles/
│   └── assets/
├── backend/                   # Only after API contract and server needs are known
├── docs/
├── tests/
└── .github/workflows/
```

This is a target, not a claim that the source framework, backend, or build system has already been selected.

## Migration phases

1. **Inventory:** identify the HTML entry point, embedded scripts, styles, assets, external runtime dependencies, and network actions.
2. **Runtime verification:** establish which parts depend on the Meta AI host and what is needed to run independently.
3. **Feature map:** document screens, navigation, data models, and interactions that are actually present.
4. **Extraction:** move verified code into source modules in small, reviewable steps.
5. **Regression checks:** compare core screens and interactions against the original export.
6. **Build and mobile packaging:** select tooling only after the extracted app runs reliably outside the original host.

## Safety rules

- Work on `refactor/afrodar-app-structure`; do not commit directly to `main`.
- Do not overwrite or delete the original export during early migration.
- Do not invent dependencies, API endpoints, credentials, or feature behavior.
- Keep secrets out of source control; use environment variables and a sanitized `.env.example` if configuration is later required.
- Verify file paths and licenses before adding third-party assets.
