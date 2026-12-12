# From pull request to published

```
pull request ──► Check games (CI, read-only) ──► Preview games (mcp-test) ──► review ──► merge
                                                                                         │
     website + directory plug-in + /plugin/<id>  ◄── platform build ◄── Publish catalog ◄┘
```

- **Check games** (`.github/workflows/check.yml`) runs on every pull request with a read-only token: scope, secrets,
  the framework tests, the game checks and a catalog build.
- **Preview games** (`preview.yml`) asks the platform's test host for the pull request's preview and comments the
  addresses. The test host reads the pull request's files from GitHub itself and serves them only on mcp-test, after
  the same checks. Set the repository variable `GAMES_MCP_TEST_HOST` to turn it on.
- **Publish catalog** (`publish.yml`) runs on main: it builds `catalog.json`, publishes it with the covers on GitHub
  Pages, and calls the platform's deploy hook (secret `GAMES_DEPLOY_HOOK`). The platform's build reads this
  repository's `main` again, so the website and every plug-in show the change. With `GAMES_SITE_URL` set, it also
  comments the game's page on the merged pull request.

## Environments

| Host | Serves |
| --- | --- |
| mcp-test | `main` plus pull request previews (`/plugin/preview/<pr>/<id>`); for testing plug-ins before they are published |
| mcp | `main` as of the last platform build: the published plug-ins |

Both run the same build of the platform; the host decides the stage. Nothing a pull request contains reaches the
production host before it is merged.

## Removing a game

A maintainer deletes `games/<id>/` in a pull request. For an urgent removal the platform also has a block list
(`GAMES_BLOCKED`) that hides a game without waiting for a build of this repository.
