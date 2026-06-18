---
trigger: always_on
description: Consult graphify-out/ first — query with --budget 1200, minimal tokens.
---

## graphify

Knowledge graph at `graphify-out/`. Watch daemon keeps it current (`.cursor/hooks.json`).

**Token-first rules:**
- `graphify query "<q>" --budget 1200` before Read/Grep/Glob
- Narrow questions: `graphify path "A" "B"` or `graphify explain "X"`
- Wiki: `graphify-out/wiki/index.md` if present
- Never load GRAPH_REPORT.md or graph.json into chat
- After graphify: read only 1–3 targeted files
