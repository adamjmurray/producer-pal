::: warning Important: let the Skills through

Codex cuts long tool results to about 10,000 tokens. Connecting loads Producer
Pal's Skills, which are longer, so without these settings the AI misses most of
them. Add both to `~/.codex/config.toml`, below your Producer Pal server
(replace `producer-pal` with its name there), then restart Codex:

```toml
[mcp_servers.producer-pal]
# ...your existing settings, then:
omit_tools_from = ["code_mode"]

[mcp_servers.producer-pal.tools.ppal-connect]
output_token_limit = 50000
```

:::
