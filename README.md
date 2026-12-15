# dsh-web-search-bocha

English | [中文](README.zh.md)

[![Release](https://img.shields.io/github/v/release/Ellery1999/lyw-dsh-web-search-bocha?label=download&sort=semver)](https://github.com/Ellery1999/lyw-dsh-web-search-bocha/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![dsh](https://img.shields.io/badge/dsh-%5E0.2.0--rc.1%20%7C%7C%20%5E0.3.0--rc.2-informational)

A [Bocha Web Search](https://open.bocha.cn/) backend for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) — gives the `web_search` tool a working, China-friendly search provider so your agent can actually search the web on **dsh 0.2.0-rc.1 and later** (verified through **0.3.0-rc.2**).

> **This is a compatibility fork of the official Bocha plugin.**
> Built on [`@bocha-ai/dsh-web-search-bocha`](https://www.npmjs.com/package/@bocha-ai/dsh-web-search-bocha) 0.1.0, published by Bocha ([open.bocha.cn](https://open.bocha.cn/)). The upstream package cannot load on current dsh, so this fork removes exactly the one incompatible dependency and leaves everything else untouched. See [Why this fork exists](#why-this-fork-exists).

## Why you might need this

Out of the box, dsh routes `web_search` to DeepSeek's own search backend, which needs a `DEEPSEEK_API_KEY`. Without one — the common case when you use dsh with a third-party model provider — every search fails:

```
Error: DeepSeek search has no API key for "DEEPSEEK_API_KEY"
```

This plugin replaces that backend with Bocha. You get domestic, compliant search results with titles, URLs and publication dates, and you use a Bocha key instead of a DeepSeek one.

## Features

- Registers provider id `bocha` on dsh's `ctx.web` seam, so the existing `web_search` tool routes to it with no tool changes.
- Maps Bocha's `webPages[].name` / `summary` / `datePublished` onto the portable Harness source type.
- Resolves the API key per search through the credentials service — rotate the key and the next request picks it up, no restart.
- Keeps dsh in charge of result limits, citation rendering, provider selection and error presentation.
- No build step: the package ships plain ESM.
- Honours `maxResults` and caps it at Bocha's documented maximum of 50.

## Requirements

| Requirement | Version |
|---|---|
| DeepSeek Harness | **`^0.2.0-rc.1 \|\| ^0.3.0-rc.2`** (verified on 0.2.0-rc.1, 0.2.1-rc.1, 0.2.1-rc.2, 0.2.2-rc.5 and 0.3.0-rc.2) |
| Node.js | `^22.19.0` or `>=24.0.0` |
| Bocha API key | from [open.bocha.cn](https://open.bocha.cn/) |

## Install

### 1. Get the plugin

```sh
git clone https://github.com/Ellery1999/lyw-dsh-web-search-bocha.git
```

### 2. Install it into your Profile

**If you use the dsh Web UI**, the easiest path is the prebuilt tarball on the
[releases page](https://github.com/Ellery1999/lyw-dsh-web-search-bocha/releases/latest):

1. Download `lyw-dsh-web-search-bocha-<version>.tgz`.
2. Open **Settings → Plugins → Add plugin**.
3. Paste the **absolute path to the `.tgz`** and install.

A tarball unpacks into real files, so it sidesteps the link/junction trap described
below. Do **not** point the same field at the unpacked source *directory*.

Prefer the command line? Choose either option below.

<details open>
<summary><b>Option A — dsh CLI</b></summary>

```sh
dsh plugin --profile <your-profile> add /absolute/path/to/lyw-dsh-web-search-bocha
```

Use your actual Profile name (`web`, `tui`, …; see the note below for `desktop`). The plugin declares `dsh.bundle`, so the CLI also adds it to your Profile's bundle list.

> **Starting with dsh 0.3.0, the `desktop` profile is owned exclusively by the Electron application**: a plain terminal `dsh plugin --profile desktop add …` is refused (`profile "desktop" is managed exclusively by the Electron application`). On Desktop use **Settings → Plugins → Add plugin**, or quit DSH, edit `~/.dsh/profiles/desktop/package.json` by hand and run `pnpm install`.

The CLI also accepts the tarball directly:

```sh
dsh plugin --profile <your-profile> add /absolute/path/to/lyw-dsh-web-search-bocha-<version>.tgz
```

</details>

<details>
<summary><b>Option B — pnpm directly, vendored inside the Profile</b></summary>

This is the layout used by the author's own desktop Profile, and it survives `pnpm install` intact:

```sh
mkdir -p ~/.dsh/profiles/<your-profile>/vendor
cp -r /absolute/path/to/lyw-dsh-web-search-bocha ~/.dsh/profiles/<your-profile>/vendor/
```

Then add to `~/.dsh/profiles/<your-profile>/package.json`:

```json
{
  "dependencies": {
    "@lyw/dsh-web-search-bocha": "file:vendor/dsh-web-search-bocha"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "@lyw/dsh-web-search-bocha"
      ]
    }
  }
}
```

then run `pnpm install` in the Profile directory.

</details>

### 3. Point search at Bocha and add the row

Append to `~/.dsh/profiles/<your-profile>/cordis.patch.yml`:

```yaml
- id: web
  name: "@deepseek-ai/dsh-web"
  config:
    searchProvider: bocha
    fetchProvider: http

- id: web-search-bocha
  name: "@lyw/dsh-web-search-bocha"
  config:
    apiKeyEnv: BOCHA_API_KEY
    freshness: noLimit
    summary: true
    count: 10
```

> The plugin's own bundle patch already sets `searchProvider: bocha` and inserts the row. Repeating them here just pins the choice in your top user layer so it survives bundle changes.

> **Keep `fetchProvider: http` in that row.** A patch replaces the targeted row's whole `config` instead of merging into it, so a `web` row that names only `searchProvider` also erases the base layer's `fetchProvider: http`. On dsh 0.2.2 and later that leaves two usable fetch providers (`http` plus `deepseek-fetch-api`) and **every `web_fetch` call fails** — see [Trap 3](#trap-3--a-partial-web-row-breaks-web_fetch-on-dsh-022). This release ships both keys in its own bundle patch, but a hand-written row must restate both too.

### 4. Store your Bocha key

Add it to `~/.dsh/.credentials.yaml`:

```yaml
BOCHA_API_KEY: your-api-key
```

On POSIX, restrict the file to its owner:

```sh
chmod 600 ~/.dsh/.credentials.yaml
```

<details>
<summary>Alternative: environment variable</summary>

Useful for CI, containers, or a one-off override. Export before launching dsh:

```sh
export BOCHA_API_KEY='your-api-key'
```

If both are set, the inherited environment variable wins over the credentials document.

</details>

### 5. Restart dsh

Search now routes through Bocha. Verify by asking your agent to search for anything.

## ⚠️ Installation pitfalls

Traps 1 and 2 cost real debugging time and share one symptom: the plugin silently does not activate. Trap 3 is different and worse: the plugin activates, search works, and only `web_fetch` breaks.

### Trap 1 — never install it as a link or junction

A `link:` / junction / symlink install resolves to its **real path, outside the Profile directory**. The dsh loader only routes peer modules (`@deepseek-ai/*`) for import paths *inside* the Profile tree, so a linked install fails with:

```
dsh: warning: 1 entry did not activate
web-search-bocha (@lyw/dsh-web-search-bocha): failed to import
```

This is why the install options above copy or unpack instead of linking. Concretely:

| What you pass | Installed as | Safe? |
|---|---|---|
| npm package name | fetched and unpacked | ✅ |
| GitHub repo URL | cloned | ✅ |
| **`.tgz` tarball** | unpacked | ✅ |
| **Local source *directory*** | `link:` → junction | ❌ **fails** |

So in the Web UI's **Add plugin** dialog, give it the `.tgz` — never the unpacked
source directory. Anything that resolves through a symlink will hit this.

Confirm the install is a real directory (`LinkType` must be empty):

```powershell
Get-Item "$env:USERPROFILE\.dsh\profiles\<profile>\node_modules\@lyw\dsh-web-search-bocha" -Force |
  Select-Object LinkType
```

### Trap 2 — the Web UI has no config page for this plugin

The official Bocha plugin registered a settings page through `dsh-settings`. That API no longer exists on dsh 0.2.0-rc.1, and configuration pages are now produced by client-side slot registration. This fork ships no client half, so there is **no in-GUI configuration page for this plugin**, and the plugin appears in **Settings → Plugins** with only an enable toggle.

Configure it through the Profile patch ([step 3](#3-point-search-at-bocha-and-add-the-row)) and restart. That is the same surface the official plugin's own docs recommended for third-party search settings.

> **dsh 0.2.1-rc.2 adds a different card.** Its **Settings → Plugins → Web search** card configures the *built-in* DeepSeek search provider (Messages search, the new Web Search API, endpoint and key) — not this plugin. That card's **"Use the new Web Search API"** switch writes `web.searchProvider`/`web.fetchProvider`, so toggling and saving it overrides the Bocha selection. See [Compatibility notes](#compatibility-notes).

### Trap 3 — a partial `web` row breaks `web_fetch` on dsh 0.2.2

The loader patch **replaces the targeted row's complete `config`**; it does not merge keys (dsh-base's patch header states this, and the seam behaves accordingly). The base bundle's `web` row carries exactly one key:

```yaml
- id: web
  name: '@deepseek-ai/dsh-web'
  config:
    fetchProvider: http
```

So any patch that targets `web` and names only `searchProvider: bocha` leaves `fetchProvider` unset. That stayed invisible for as long as the anonymous `http` fetcher was the only usable fetch provider, because a configured provider is optional when exactly one is usable. Once the base bundle also registers the DeepSeek-backed fetcher — `web-deepseek-api` registers `deepseek-search-api` / `deepseek-fetch-api`, which 0.2.2-rc.5 ships — two providers are usable and every fetch throws:

```
Error: multiple usable web providers are registered (deepseek-fetch-api, http); configure one explicitly
```

`web_search` keeps working, because `searchProvider: bocha` is still set. That is what makes this trap quiet: the plugin looks fine until the agent fetches a page.

**This release fixes it** — its own bundle patch now restates `fetchProvider: http` next to `searchProvider: bocha`. If you run `0.2.1-rc.2.1` or older on a dsh that registers two fetch providers, either upgrade or add `fetchProvider: http` to your own `web` row ([step 3](#3-point-search-at-bocha-and-add-the-row)). Verified on 0.2.2-rc.5 by controlled experiment: with a user row that set only `searchProvider: bocha`, `web_fetch` failed with the message above; restoring `fetchProvider: http` in the same row made `web_fetch` return HTTP 200 immediately, with no restart.

## Configuration

Set these in the `web-search-bocha` row of your `cordis.patch.yml`.

| Key | Default | Meaning |
|---|---|---|
| `apiKey` | — | Literal Bocha key. Redacted from settings descriptions, but prefer `apiKeyEnv` so no plaintext key lands in a Profile patch. |
| `apiKeyEnv` | `BOCHA_API_KEY` | Credential reference resolved through the credentials service on every search. |
| `baseURL` | `https://api.bocha.cn` | API base; `/v1/web-search` is appended. |
| `freshness` | `noLimit` | Time filter sent on every search: `noLimit`, `oneDay`, `oneWeek`, `oneMonth`, `oneYear`, a single date like `2025-04-06`, or a range like `2025-01-01..2025-04-06`. |
| `summary` | `true` | Ask Bocha for its longer per-page summary (used as the snippet). |
| `count` | `10` | Default result count when a request carries no `maxResults`; integer 1–50. |

A request's `maxResults` overrides `count`, and either value is capped at Bocha's maximum of 50 before the request is sent.

## Verify the install

Ask your agent to run a search, or check the composed Profile:

```sh
dsh --profile <your-profile> --dump-config
```

Look for `searchProvider: bocha` under the `web` row and a `web-search-bocha` row.

## Uninstall

```sh
dsh plugin --profile <your-profile> remove @lyw/dsh-web-search-bocha
```

Then remove the two rows you added to `cordis.patch.yml`. Your `web_search` tool falls back to the previous provider selection.

## How it works

The provider calls Bocha's `POST /v1/web-search` and maps the response onto dsh's portable source type: `url` → `source.url`, `name` → `title`, `summary` (falling back to `snippet`) → `snippet`, `datePublished` → `publishedAt`. Entries without a non-blank URL are dropped. Bocha returns no single generated answer for this endpoint, so `WebSearchResult.content` is left unset.

Failures surface as `WebError` with a machine-routable code: a missing credential is `WEB_PROVIDER_CREDENTIAL_MISSING`, cancellation is `WEB_ABORTED`, and HTTP errors, provider-declared non-200 codes, network failures and unparseable bodies are `WEB_PROVIDER_ERROR` (Bocha's `log_id` is preserved when present). Redirects are rejected before their target is contacted.

## Why this fork exists

Upstream `@bocha-ai/dsh-web-search-bocha@0.1.0` declares `@deepseek-ai/dsh-settings: ^0.1.0-rc.5` and imports two named exports from it:

```js
import { installSettingsSection, settingsNamespace } from "@deepseek-ai/dsh-settings";
```

`dsh-settings` **removed both in 0.1.2-rc.1**, replacing them with the `SettingsForms` service (`ctx.settings`). Verified against published builds:

| `dsh-settings` | `installSettingsSection` / `settingsNamespace` |
|---|---|
| 0.1.0-rc.2 … 0.1.1-rc.2 | present |
| **0.1.2-rc.1 and later (incl. 0.1.5.x, 0.1.7-rc.2, 0.2.0-rc.1, 0.2.1-rc.1, 0.2.1-rc.2)** | **removed** |

ESM resolves named imports during module linking, so a missing export is a hard `SyntaxError` at load — not something a try/catch can absorb. The plugin row fails with `failed to import` and never registers its provider. The declared peer range `^0.1.0-rc.5` does not prevent this, because it permits anything below `0.2.0`.

### The delta

Three changes, all confined to `lib/index.js`:

1. Removed the `@deepseek-ai/dsh-settings` import entirely.
2. Removed the `installSettingsSection(...)` call from `apply()`. Config now flows straight to the provider instead of through the settings-driven `current()` indirection.
3. `WEB_SEARCH_BOCHA_SETTINGS_NAMESPACE` became a plain string literal instead of a `settingsNamespace(...)` call.

`BochaSearchProvider`, the `Config` schema, result mapping and error handling are **byte-for-byte upstream**. The only behavioural difference is the absence of a GUI settings page.

## Development

The package ships prebuilt plain ESM — there is no compile step. After editing `lib/index.js`, reload the module and exercise `apply()` against a stub context:

```sh
node --input-type=module -e "
import { BochaSearchProvider } from './lib/index.js'
const p = new BochaSearchProvider(() => ({
  apiKey: process.env.BOCHA_API_KEY,
  baseURL: 'https://api.bocha.cn', freshness: 'noLimit', summary: true, count: 3,
}))
console.log(await p.search({ query: 'DeepSeek Harness', maxResults: 3 }))
"
```

If you installed via Option A or B with a copied directory, re-copy after editing so the Profile sees the change, then restart dsh.

Compatibility tests (no dependencies beyond Node):

```sh
node tests/compat.mjs   # offline: the engines gate math for this manifest
node tests/load.mjs     # real-machine smoke; SKIP without a dsh runtime, PASS with one
```

## Compatibility notes

- Tested against **dsh 0.2.0-rc.1, 0.2.1-rc.1, 0.2.1-rc.2, 0.2.2-rc.5 and 0.3.0-rc.2**; the newest result is from the installed 0.3.0-rc.2 Windows desktop runtime.
- **0.3.0-rc.2: no seam change, no plugin code change.** The optional `title` / `description` / `ready?` additions to `WebSearchProvider`, `WebError`, `registerSearchProvider` / `registerFetchProvider`, `credentialRef` and `launchEnvironmentOf` all remain compatible, and `searchProvider` / `fetchProvider` are still `.volatile()` fields read per call. The base `web` row still carries only `fetchProvider: http` (`searchProvider` is chosen per model route), so this bundle's patch keeps restating both keys. `engines.dsh` is widened to `^0.2.0-rc.1 || ^0.3.0-rc.2` (0.2.x stays supported).
- **0.2.2-rc.5: no seam change, one real bug fixed.** `WebError`, `registerSearchProvider` / `registerFetchProvider`, `credentialRef` and `launchEnvironmentOf` are unchanged, and `searchProvider` / `fetchProvider` are still `.volatile()` fields read per call, so Bocha still registers and still wins. What did change is the provider roster: the base composition registers a second fetch provider beside the anonymous `http` fetcher, which turned this bundle's partial `web` patch row into a broken `web_fetch` ([Trap 3](#trap-3--a-partial-web-row-breaks-web_fetch-on-dsh-022)). `0.2.2-rc.5.1` restates `fetchProvider: http` in the bundle patch; both `web_search` and `web_fetch` were exercised on the real profile afterwards.
- dsh 0.2.0-rc.1 adds a plugin compatibility gate: `dsh-app-boot` validates the plugin's dsh requirements with `semver.satisfies(runtime, range, { includePrerelease: true })` and **skips the whole bundle** when one fails, reporting `is incompatible with dsh …`.
- **dsh 0.2.1-rc.1 extends that gate to `engines.dsh`**: once the manifest declares `engines.dsh`, that range is checked **first and alone** (peers are then ignored). **0.2.1-rc.2 leaves this rule unchanged.** This release declares `engines.dsh: "^0.2.0-rc.1 || ^0.3.0-rc.2"`, which satisfies both 0.2.x and 0.3.0-rc.2 under `includePrerelease`; `tests/compat.mjs` pins that reasoning.
- **The old exact pin reproduces real breakage on 0.2.1-rc.2.** Version `0.2.0-rc.1.1` declared `engines.dsh: "0.2.0-rc.1"`. On rc2, installing that tarball is rejected up front by the plugin preflight (`dsh: installation rejected: … is incompatible with dsh 0.2.1-rc.2 …`), and a profile that already had it installed before the upgrade **skips the whole bundle** at load: `dsh: skipping profile bundle "@lyw/dsh-web-search-bocha": … is incompatible with dsh 0.2.1-rc.2 …`. Its patch never lands, so `web.searchProvider` stays `deepseek-official` and Bocha is not used. `0.2.1-rc.1.1` fixed the range; `0.2.1-rc.2.1` re-verifies the fix on rc2.
- **What 0.2.1-rc.2 changed around the web seam** (checked by diffing `dsh-v0.2.1-rc.1..dsh-v0.2.1-rc.2` and by a real boot):
  - `WebRuntimeConfig.searchProvider` / `fetchProvider` became schemastery `.volatile()` fields (`Volatile<string | undefined>`), and `web.search()` / `web.fetch()` read `.get()` per call. **Static patch values are unaffected**: schemastery validates the ordinary string first and wraps the result in a stable reference (`createVolatile`), whose `.get()` returns that string. This bundle's `searchProvider: bocha` still resolves and wins (verified with `--dump-config` and the boot probe).
  - The base bundle adds `web-deepseek-api` (`@deepseek-ai/dsh-web-deepseek-api`), which registers the `deepseek-search-api` / `deepseek-fetch-api` providers. The base `web` row carries `fetchProvider: http` and no `searchProvider` at all — search is chosen per model route — so a patch that targets `web` must restate `fetchProvider` to keep fetching on the anonymous fetcher (see [Trap 3](#trap-3--a-partial-web-row-breaks-web_fetch-on-dsh-022)).
  - The **Web search settings card was rewritten** in 0.2.1-rc.2. It appears under **Settings → Plugins → Web search**, edits three settings namespaces (`web`, `web-search-deepseek`, `web-deepseek-api`), and shows a **"Use the new Web Search API"** switch. The `web` namespace — `searchProvider` / `fetchProvider` — is written **only by that switch**: `setSearchApi()` stages both fields and `save()` persists them, while editing the endpoint, `count` or the API key and saving writes no provider selection. Switch on stages `deepseek-search-api` + `deepseek-fetch-api`; switch off stages `deepseek-official` + `http` whenever those differ from the composed value. A Bocha deployment composes `bocha` / `http`, so **flipping the switch either way and saving stores a different `searchProvider` in the profile's user layer** (`cordis.patch.yml`) — `deepseek-search-api` when on, `deepseek-official` when off — and Bocha stops being selected. The card has no Bocha position. **Recovery:** re-pin `web.searchProvider: bocha` in the profile's `cordis.patch.yml` ([step 3](#3-point-search-at-bocha-and-add-the-row)) and restart, or discard the staged card before saving. Do not confuse this card with the plugin's own configuration (it has none).
- **No plugin code changed for rc2, and none was needed.** Every seam this plugin uses is source-identical between `dsh-v0.2.1-rc.1` and `dsh-v0.2.1-rc.2`: the `WebSearchProvider` interface and the `registerSearchProvider` / `registerFetchProvider` signatures, the `WebError` export, `credentialRef` (`dsh-credentials`), `launchEnvironmentOf` (`dsh-launch-environment`), the Loader entry config, and vendored Cordis. Those packages differ only in their own `version` fields. (`WebRuntime`'s constructor now takes a required config object, but that is host-internal: a provider never constructs the service.)
- Without the widened range you can also grant a per-version exemption with `dsh plugin --profile <name> allow-version "<pkg>@<ver>" --dsh-version <runtime> --accept-risk`.
- dsh is in Developer Preview and has already broken this plugin's API surface once. If a future release renames the web seam or the source type, this fork will need the same treatment again.
- The upstream package may publish a fixed version; check [npm](https://www.npmjs.com/package/@bocha-ai/dsh-web-search-bocha) before assuming this fork is still needed.

## Real-machine verification

### DSH 0.3.0-rc.2

Verified on Windows against the installed **0.3.0-rc.2** desktop runtime, in an isolated `DSH_HOME` and a throwaway `compat` profile (the user's profiles were not touched):

| Check | How | Result |
|---|---|---|
| Gate math, offline | `node tests/compat.mjs 0.3.0-rc.2` | all checks pass; covers 0.2.x and 0.3.0-rc.2 / 0.3.0 |
| Packed tarball installs | `dsh plugin --profile compat add …0.3.0-rc.2.1.tgz` | accepted by the 0.3.0-rc.2 install preflight |
| Bundle patch composes | `dsh --profile compat --dump-config` | `- id: web-search-bocha` present, `web` row carries `searchProvider: bocha`, no `is incompatible` |
| Provider really registers | boot + probe plugin (`tests/load.mjs`) | a rival `bocha` registration is rejected with `WEB_DUPLICATE_PROVIDER` |
| Bocha is really selected | same probe (`ctx.web.search()` with no key) | `WEB_PROVIDER_CREDENTIAL_MISSING` with Bocha's own message, not a DeepSeek error |

All 17 checks in `node tests/load.mjs` pass on 0.3.0-rc.2.

### DSH 0.2.1-rc.2

Verified on Windows against the installed **0.2.1-rc.2** desktop runtime (`DeepSeek Harness.exe` with the `app.asar` runtime), in an isolated `DSH_HOME` and a throwaway `compat` profile — the user's own profiles were not touched:

| Check | How | Result |
|---|---|---|
| Gate math, offline | `node tests/compat.mjs` | all checks pass; `^0.2.0-rc.1` covers `0.2.1-rc.2` |
| Packed tarball installs | `dsh plugin --profile compat add …0.2.1-rc.2.1.tgz` | accepted by the rc2 install preflight |
| Bundle patch composes | `dsh --profile compat --dump-config` | `- id: web-search-bocha` present, `web` row carries `searchProvider: bocha`, no `is incompatible` |
| Provider really registers | boot + probe plugin (`tests/load.mjs`) | a rival `bocha` registration is rejected with `WEB_DUPLICATE_PROVIDER` |
| Bocha is really selected | same probe (`ctx.web.search()` with no key) | `WEB_PROVIDER_CREDENTIAL_MISSING` with Bocha's own message (`Bocha search has no API key for "BOCHA_API_KEY"`), not a DeepSeek error |
| Old `0.2.0-rc.1.1` on rc2 | isolated profile, old tarball | install rejected; a pre-existing install logs `skipping profile bundle … is incompatible with dsh 0.2.1-rc.2` and never applies `searchProvider: bocha` |

`node tests/load.mjs` performs the whole sequence above (17 checks) and prints `SKIP` with exit code 0 when no DSH runtime is available, so it is not a CI requirement. The probe is inserted through `--patch`, registers a rival `bocha` provider to prove the plugin's own registration exists, and calls `ctx.web.search()` without `BOCHA_API_KEY` to prove which provider the seam selected.

### DSH 0.2.2-rc.5

Verified on Windows against the installed **0.2.2-rc.5** desktop runtime, installed from the packed tarball into a real profile (`Settings → Plugins → Add plugin` equivalent; `LinkType` empty, so no link/junction):

| Check | How | Result |
|---|---|---|
| Gate math, offline | `node tests/compat.mjs 0.2.2-rc.5` | all checks pass; `^0.2.0-rc.1` covers `0.2.2-rc.5` |
| Bundle really activates | `plugin_manager` entry list | `include:web-search-bocha`, `enabled: true`, `fiberPhase: active` |
| Search is served by Bocha | `web_search` on the live profile | Chinese sources with `publishedAt`, no DeepSeek-key error |
| `web_fetch` survives the new provider roster | `web_fetch https://example.com` | HTTP 200 **with** `fetchProvider: http` restated; without it, `multiple usable web providers are registered (deepseek-fetch-api, http)` |

## Credits and license

MIT. Original plugin © 2026 **Bocha** — [`@bocha-ai/dsh-web-search-bocha`](https://www.npmjs.com/package/@bocha-ai/dsh-web-search-bocha), [open.bocha.cn](https://open.bocha.cn/). The upstream `LICENSE` is retained verbatim.

Compatibility adaptation for dsh 0.2.x / 0.3.x © 2026 [Ellery1999](https://github.com/Ellery1999).

This fork is not affiliated with or endorsed by Bocha or DeepSeek.
