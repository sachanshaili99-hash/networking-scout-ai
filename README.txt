Networking scout: a starter for the Grounded Agents mission.

Your AI coding agent (Claude Code, Codex, Cursor or similar) is the networking scout. It reads the
Handshake events and career fair pages you save, plans who you should meet, and suggests what to say,
citing what each event's page says next to the piece of your own material that backs it up.

Files:
- AGENTS.md             How your coding agent works in this project (CLAUDE.md points to it)
- me/                   Your material: resume, GitHub repos, course projects, courses. It's all your scout
                        knows about you. Stays on your computer.
- events/               The event and career fair pages you save. Paste a page to your agent with
                        "Save this event." (events/README.md has more)
- examples/             Made-up event and fair pages, used until you add your own
- index-me.js           Splits your material into pieces your scout can cite (you design it; created during the mission)
- my-scout.md           Your scout's instructions. You write these.
- checks/               Your checks on the plan (checks/README.md has the format)
- tools/                The scout's tools (tools/TOOLS.md describes each one)
- app/                  Your plan page: your name badge and a pass for each event. This is the folder
                        you restyle and share.
- review/               Each event's page next to the pieces it cites, and the stress test. Stays on your computer.
- data/, runs/          Your events, your evidence index and saved plans (created as you go)

Requirements: Node.js 18 or newer (your coding agent can install it). No API keys.

Your scout reads only the pages you save. It doesn't visit Handshake or any other site.
