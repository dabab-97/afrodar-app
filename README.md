# Afrodar App

Afrodar App is the main application repository for the Afrodar platform. This repository is being prepared for a structured, maintainable mobile-ready application and eventual publication on Google Play and the Apple App Store.

## Current repository state

- The existing Meta AI export is preserved as `index.html`.
- The export has not yet been decomposed into maintainable source modules.
- No verified backend implementation or automated test suite is currently included.
- Runtime dependencies, external assets, and the embedded action/API contract still need to be audited before migration.

## Working rules

1. Preserve the original `index.html` until a verified backup and replacement are ready.
2. Make structural work on `refactor/afrodar-app-structure`; do not modify `main` directly.
3. Do not invent dependencies, backend endpoints, or feature behavior.
4. Verify each extracted feature against the original before replacing the export.

## Planned work

1. Audit the exported app, its runtime assumptions, assets, and API actions.
2. Identify and document the application entry point and feature boundaries.
3. Establish a source structure and build pipeline based on verified dependencies.
4. Add regression checks for core screens and interactions.
5. Prepare the mobile packaging and store-release workflow after the app runs reliably outside the export host.
