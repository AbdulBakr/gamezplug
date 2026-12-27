# Standalone gaming plug-ins

There are three ways to get a game into ChatGPT or Claude as a plug-in of its own.

## 1. Every game in the directory is already one

Once merged, a game answers as its own MCP plug-in at `https://<mcp host>/plugin/<id>`, next to the directory plug-in
at `https://<mcp host>/mcp`. Its tools are `play_game` and `how_to_play`, and `answer_game` for a game that talks with the assistant. Nothing to do.

- **ChatGPT:** at chatgpt.com/plugins, the plus button, then Add custom MCP server, with that address and no authentication.
- **Claude:** Settings, Connectors, Add custom connector, with that address.

Before it is merged, the same plug-in runs on the test host: the pull request's *Preview games* comment gives the
`mcp-test` address.

## 2. Host it yourself

The framework has no dependencies, so any Node 22 host can serve your games:

```bash
npm run dev -- --game my-game --port 8787     # POST /plugin/my-game and POST /mcp
```

ChatGPT and Claude need https: put a tunnel (for example `cloudflared tunnel --url http://localhost:8787`) or a
reverse proxy in front, and add `https://<your host>/plugin/my-game`. To build it into your own server, import
`framework/catalog.js` (`bundle(root)`) and `framework/mcp.js` (`createServer(bundle, { kind: "game", gameId })`) and
pass each POST body to `server.handle(body)`. Give it `siteUrl` (your website) and `icons` too if you have them:
the server then tells a host where it is, and each tool result says where the game plays in a browser, for a chat
that shows no card.

Try it with the MCP Inspector first: `npx @modelcontextprotocol/inspector` and connect to your address.

## 3. List a plug-in you host

If you run your own gaming MCP server (any language), list it so the directory and the website show it:
`plugins/<id>.json`:

```json
{
  "id": "space-quiz",
  "name": "Space Quiz",
  "summary": "A quiz about the planets and the missions that reached them, in the chat.",
  "url": "https://quiz.example.com/mcp",
  "author": { "name": "Your Name", "github": "you" },
  "repository": "https://github.com/you/space-quiz",
  "license": "MIT"
}
```

The url must be https and the repository public: listed plug-ins are open source. A listed plug-in is not reviewed
like a game in `games/` is, and the directory says it is hosted by its author.
