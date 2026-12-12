# Security

## Reporting

Report a vulnerability privately through [GitHub's security advisories](https://github.com/msg2ai/bizplug-games/security/advisories/new),
not as an issue. We answer within a few working days.

## How games are kept safe

Games are code from contributors that runs inside other people's chats. Several layers keep that safe:

1. **The contract.** A game is a pure function: it gets its input and its randomness from the runtime and returns
   shapes. The runtime, not the game, touches the page.
2. **Static checks** (`framework/check.js`) refuse code that names the page, the network, timers, the clock,
   `eval`/`Function`, prototypes, constructors or escaped names, and artwork with scripts, styles or outside links.
3. **A played check.** Every game is played for a minute in an empty `node:vm` context with a time limit.
4. **Review.** A maintainer reads every game before it is merged. CODEOWNERS keeps the framework, the featured list
   and the workflows to maintainers.
5. **The page it runs in.** In ChatGPT and Claude the card runs in the host's sandboxed frame with no network
   (`connectDomains: []`). On the website each game runs in its own sandboxed frame (`sandbox="allow-scripts"`, no
   same origin) with a Content Security Policy that allows no network, no frames and no forms.
6. **No secrets here.** This repository holds no credentials. Workflows that run a pull request's code have a
   read-only token and no secrets; the preview workflow runs no pull request code at all.

Static checks are not a proof: they catch mistakes and make abuse obvious to a reviewer. The sandboxes are what
contain a game that gets through.
