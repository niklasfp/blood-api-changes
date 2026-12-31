# Blood API changes

What every [Blood](https://github.com/anomalyco/blood) release added, changed, moved and removed in its public API, down to single functions.

**[Open the page](https://niklasfp.github.io/blood-api-changes/)**

Pick a release, or a span of releases, then filter by kind of change, kind of symbol, likely breaking, or text. Every view has its own link. Every symbol and package links to its source, at the exact line and commit of that release. Unofficial, and not affiliated with Blood or Anomaly.

## How it stays current

A [workflow](.github/workflows/pages.yml) runs every night. It compares Blood's newest release tag with the last one here and stops if they match. Otherwise it adds the release, commits it and deploys the page.

`history/` is the source of truth, with one file per release for the 25 newest. The oldest one holds that release in full, and each later one only what differs from the release before it. When a 26th arrives, the oldest is dropped and the next one is written in full. `split.mjs` cuts it into the small files the page loads, in `site/data/`. Those are made on every deploy and are not committed.

| When someone | The page loads | Gzipped |
|---|---|---|
| opens it | the timeline, every name, the newest release | about 0.25 MB |
| picks another release | that release, before and after | up to 0.25 MB so far |
| compares distant releases | ready-merged blocks of 8 releases, then single ones | about 1 MB for all 25 |
| opens a symbol | its slice of the history and of the used-by index | about 0.1 MB |

With the cap, neither the page nor the repo's files keep growing. `split.mjs --check` proves that comparisons put together from the blocks equal the same comparisons on the whole history, and it runs before every deploy.

## Run it yourself

Needs the Blood version in [`.blood-version`](.blood-version), Clang 16+, git and Node 20+.

```sh
blood test
blood build -o bloodapi
./bloodapi                     # add the releases that are missing to history/
node split.mjs                 # make site/data, then open site/index.html
./bloodapi --check             # test the history against Blood's published renames
./bloodapi --keep 50           # keep more or fewer than 25 releases
./bloodapi --until v0.0.27     # stop at a release
./bloodapi --rebuild           # extract the kept releases again
```

| Path | What |
|---|---|
| `extract.blood` | one source file to its public names |
| `release.blood` | git, manifests, migration rules, one entry per name |
| `delta.blood` | what changed since the release before |
| `blood_syntax/` | the Blood compiler's own lexer and parser, vendored |
| `history/` | what each release changed |
| `split.mjs` | `history/` to `site/data/` |
| `site/model.js` | how releases are compared, shared by `split.mjs` and the page |
| `site/index.html` | the page |

## When a nightly run fails

Blood is pre-alpha, so a release may use syntax the vendored parser does not know. The run then stops, names the file and changes nothing. To fix it:

1. Refresh the parser from a Blood checkout: `./vendor.sh ~/src/blood v0.0.29`
2. If the code no longer builds, put the newer version in `.blood-version` and, in the workflow, point `INSTALLER_COMMIT` at that tag's commit.
3. Run `blood test` and push. The push picks up the missing release.

## Limits

- Keeps the 25 newest releases, and links to older ones open the newest instead. To change the number, set `KEEP` in the [workflow](.github/workflows/pages.yml) and push. To bring older releases back, also run `./bloodapi --rebuild --keep N` once and commit `history/`.
- Covers `std` and the first-party packages, not the compiler or apps.
- Code that `@derive` generates is shown as the derive.
- "Likely breaking" is judged from signatures, so behaviour changes are not flagged.
- Moves without a published rename are inferred from identical signatures, and marked so.

## Licence

MIT. `blood_syntax/` and the signatures and documentation in `history/` come from Blood, © 2026 Anomaly, also [MIT](blood_syntax/LICENSE).
