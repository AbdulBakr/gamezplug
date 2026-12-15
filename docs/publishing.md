# From pull request to published

```
pull request ──► Check games (CI, read-only) ──► Preview games (mcp-test) ──► review ──► merge
                                                                                         │
     website + directory plug-in + /plugin/<id>  ◄── the site reads main (≈15 min) ◄───────┘
```

- **Check games** (`.github/workflows/check.yml`) runs on every pull request with a read-only token: scope, secrets,
  the framework tests, the game checks and a catalog build.
- **Preview games** (`preview.yml`) asks the platform's test host for the pull request's preview and comments the
  addresses. The test host reads the pull request's files from GitHub itself and serves them only on mcp-test, after
  the same checks. Set the repository variable `GAMES_MCP_TEST_HOST` to turn it on.
- **The website reads `main`** at request time, as BizPlug reads its public repository's themes and layouts: the
  folder lists of `games/`, `community/themes/` and `community/layouts/` are kept ten minutes, each file is read again
  when it changes and checked again on every read (the same `framework/check.js`). A merged game, theme or layout is
  live within about fifteen minutes, with no build. If GitHub cannot be read, the site keeps the last list it read.
- **Publish catalog** (`publish.yml`) runs on main: it builds `catalog.json` and publishes it on GitHub Pages (when
  Pages is on), calls the platform's deploy hook (secret `GAMES_DEPLOY_HOOK`) for what needs a build (a framework
  change), and waits for the site (`GAMES_SITE_URL`, default https://www.gamezplug.ai) to list the change, then
  comments "Live on GamezPlug" on the merged pull request.

## Environments

| Host | Serves |
| --- | --- |
| mcp-test | `main` plus pull request previews (`/plugin/preview/<pr>/<id>`); for testing plug-ins before they are published |
| mcp | `main` (games, themes, layouts read at request time; the framework as of the last build): the published plug-ins |

Both run the same build of the platform; the host decides the stage. Nothing a pull request contains reaches the
production host before it is merged.

## Removing a game

A maintainer deletes `games/<id>/` in a pull request. For an urgent removal the platform also has a block list
(`GAMES_BLOCKED`) that hides a game without waiting for a build of this repository.
