# profile-aii

OEAPI profile for AII: the overlays on the Open Education API (OEAPI), the generated profile specification, and the documentation site.

The site is published on oeapi.eu: the latest version from `main` at <https://oeapi.eu/profiles/aii/oeapi-v6.0/unreleased/>, and each release at `https://oeapi.eu/profiles/aii/oeapi-v6.0/v<version>/`.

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
| `npm run validate:examples` | Checks the JSON examples on the examples page against the profile specification |
| `npm run lint` | Checks the profile specification against the OEAPI lint rules |
| `npm run build` | Checks the examples, then builds the complete static site in `dist/`, the same way the GitHub Action does |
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

### Choose which parts of the OEAPI the profile shows

`include.tags` in `profile-aii/profile.yaml` lists the parts of the OEAPI this profile uses, by their OEAPI tag (for example `programmes` or `persons`). The build then keeps:

- only the endpoints with those tags;
- only the schemas those endpoints still use;
- the model page of each remaining schema, and the documentation pages listed (such as `security`).

A schema that is still referenced keeps its model page, even if its endpoints are left out. For example, `Document` stays because the result of a programme offering association can contain documents.

Schemas that the profile adds itself, such as `Location`, have no model page in the OEAPI. List them under `include.models` in `profile.yaml` to give them one.

To add a part, add its tag to the list. The tags are listed under `tags:` in `base/oeapi/source/spec.yaml`. The build warns when a tag in the list doesn't exist. Leave out `include` to keep the whole OEAPI.

### Add a guide page

1. Create an `.mdx` file in `docs/`, starting with a title:

   ```mdx
   ---
   title: My page
   ---

   Text in Markdown.
   ```

2. Add it to `navigation` in `zudoku.config.ts`.

### Examples on the examples page

`npm run validate:examples` checks each example in `docs/examples.mdx` against the profile specification. An example is the first ` ```json ` block after a ` ```http ` block with a request line, in the same section:

````mdx
```http
GET /persons/4f5a6b7c-9999-4e0f-8a1b-c2d3e4f5a6b7?consumer=consumer-aii
```

```json
{ "personId": "4f5a6b7c-9999-4e0f-8a1b-c2d3e4f5a6b7", … }
```
````

The request path is matched to an endpoint in the profile, and the example is checked against that endpoint's response schema. JSON blocks without a request line, such as partial snippets, are not checked. `npm run build`, and so the GitHub Action, stops when an example doesn't match.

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

`.github/workflows/docs.yml` builds the profile and the site, and publishes it to the `open-education-api.github.io` repository, which is served at oeapi.eu. This works the same way as for the specification and documentation repositories.

| Event | Result |
|---|---|
| Pull request | Build only, as a check (including the examples). Nothing is published. |
| Push to `main` | Published at `https://oeapi.eu/specification/consumers-and-profiles/profile-aii/unreleased/` |
| Push to `release/0.1` | Published at `https://oeapi.eu/specification/consumers-and-profiles/profile-aii/unreleased/v0.1/` |

The URL has the form `consumers-and-profiles/profile-<profile name>/<profile version>`:

- **OEAPI version:** a profile is built on one OEAPI version, so profiles for different OEAPI versions can exist side by side. The workflow reads it from the OEAPI submodule (`info.version` in `base/oeapi/source/spec.yaml`, for example `6.0-rc.3` becomes `oeapi-v6.0`). Moving the submodule to a new OEAPI version therefore publishes to a new folder.
- **Profile version:** `unreleased` for `main`, and `v<version>` for a `release/<version>` branch.

The workflow only replaces this profile's own folder; the rest of oeapi.eu is left alone. Other profiles use their own folder, for example `profiles/rio/`. Profiles are deliberately not placed inside the OEAPI version folders (such as `v6.0/`), because the documentation repository replaces those folders completely on every release.

To release a version, create a branch `release/<version>` (for example `release/0.1`) and push it.

One-time setup: the organisation variable `OEAPI_APP_PUBLISH_CLIENT_ID` and secret `OEAPI_APP_PUBLISH_SECRET`, which the specification and documentation repositories use, must also be available to this repository.
