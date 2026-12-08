# profile-aii

OEAPI profile for AII: the overlays on the Open Education API (OEAPI), the generated profile specification, and the documentation site.

The site is published at <https://open-education-api.github.io/profile-aii/> on every push to `main`.

## Repository layout

```
profile-aii/
├── base/oeapi/                   # OEAPI specification (git submodule, pinned version)
├── profile-aii/
│   ├── profile.yaml              # profile name, version, OEAPI version, consumers
│   ├── source/                   # overlays: only what differs from the OEAPI
│   │   ├── schemas/
│   │   ├── paths/
│   │   └── consumers/consumer-aii/
│   └── generated/                # merged OEAPI + overlays (not committed)
├── docs/                         # guide pages (MDX): background, processes, mapping, examples, changelog
├── scripts/build-profile.mjs     # merge → bundle → prepare for Zudoku
├── overlay-merger.js            # merges the overlays into the OEAPI source tree
├── zudoku.config.ts              # documentation site: guide pages + API Reference
└── .github/workflows/docs.yml    # builds and publishes the site
```

## Working locally

### One-time setup

You need [Node.js](https://nodejs.org) 22.22 or newer (check with `node -v`). With nvm, run `nvm use` in this folder to switch to the right version.

```bash
git clone --recurse-submodules https://github.com/open-education-api/profile-aii
cd profile-aii
npm install
```

If you cloned without `--recurse-submodules`, run `git submodule update --init` to fetch the OEAPI into `base/oeapi`.

### Run the documentation site

```bash
npm run dev
```

This builds the profile specification and starts the site at <http://localhost:3000/profile-aii>.
You get the guide pages (from `docs/`) and the API Reference (the generated profile specification) together.

- **Guide pages:** edits in `docs/` show up in the browser straight away.
- **Overlays:** after editing files in `profile-aii/source/`, rebuild the specification. Either run `npm run build:spec` in a second terminal, or keep this running so it rebuilds on every save:

  ```bash
  npm run watch:spec
  ```

  Then reload the API Reference in the browser.

### Other commands

| Command | What it does |
|---|---|
| `npm run build:spec` | Merges the overlays and writes the profile specification to `build/profile-aii.yaml` and `.json` |
| `npm run watch:spec` | Same, and rebuilds whenever an overlay or `profile.yaml` changes |
| `npm run lint` | Checks the profile specification against the OEAPI lint rules |
| `npm run build` | Builds the complete static site in `dist/`, the same way the GitHub Action does |
| `npm run preview` | Serves the result of `npm run build` locally |

## Changing the profile

### Add or change attributes

Overlays contain only the differences from the OEAPI. A file in `profile-aii/source/` is merged into the file with the same path in `base/oeapi/source/`:

- objects are merged recursively;
- a value replaces the base value;
- `null` removes a property;
- other arrays (such as `required`) replace the base array completely;
- parameters are matched on `name` and `in`; add `_delete: true` to remove one;
- a file that doesn't exist in the OEAPI is added as a new file.

Example (an illustration), an overlay for `profile-aii/source/schemas/ProgrammeProperties.yaml`:

```yaml
properties:
  abbreviation: null    # remove
  locations:            # add
    type:
      - array
      - 'null'
    items:
      $ref: './Location.yaml'
```

AII-specific attributes go in the consumer: `profile-aii/source/consumers/consumer-aii/`.

### File names

- **Overlays** in `source/schemas/` and `source/paths/` keep the exact name of the OEAPI file they change. The merger matches on path, so `source/schemas/Programme.yaml` changes the OEAPI's `schemas/Programme.yaml`.
- **New files** (files that don't exist in the OEAPI, such as consumer schemas) need a name that is unique across the whole specification, not just within their folder. Use the pattern `<Object>ConsumerAii.yaml`, for example `ProgrammeConsumerAii.yaml` and `PersonConsumerAii.yaml`.

Why: when the specification is bundled into one file, every schema ends up in one flat list (`components/schemas`), named after its file name. The folder is ignored. A second `Programme.yaml` in `consumers/consumer-aii/` would be renamed to `Programme-2`, which is the name the API Reference would then show. We considered keeping `Programme.yaml` and fixing the name with a `title` plus an extra rename step in the build, but chose unique file names: one name everywhere, and no extra tooling.

Record every difference from the OEAPI in `docs/changelog.mdx`.

### Add a guide page

1. Create an `.mdx` file in `docs/`, starting with a title:

   ```mdx
   ---
   title: My page
   ---

   Text in Markdown.
   ```

2. Add it to `navigation` in `zudoku.config.ts`.

### Move to a newer OEAPI version

```bash
cd base/oeapi
git fetch --tags
git checkout v6.1          # or another tag or commit
cd ../..
npm run build:spec         # check the overlays still merge
git add base/oeapi
git commit -m "Move to OEAPI v6.1"
```

## Publishing

`.github/workflows/docs.yml` builds the profile and the site on every pull request (as a check) and publishes it to GitHub Pages on every push to `main`.

One-time setup: in the repository on GitHub, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
