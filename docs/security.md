# Privacy and security

Cubicle Crew is a local viewer for your Claude Code sessions. This page lists everything it reads, writes and sends, so you (or your IT team) can check it without reading the code.

## What it reads

**Claude Code transcripts** – `~/.claude/projects/**/*.jsonl` (or `CLAUDE_PROJECTS_DIR`). Every line is parsed, but only these fields are used; the rest of the line is dropped right away:

| Field | Used for |
|---|---|
| `type` (`user` / `assistant`) | whether the line is your prompt or Claude's reply |
| `message.content[].type` | `tool_use`, `tool_result`, `text`, `thinking` – which state to show |
| `tool_use.name`, `tool_use.id` | the tool in the bubble (Bash, Edit…) and matching its result |
| `tool_use.input` – only the first of `file_path`, `command`, `pattern`, `description`, `url`, `query`, cut to 60 characters | the detail in the bubble |
| `tool_result.tool_use_id` | when the tool finished |
| `cwd` – only the folder name | the project label |
| `sessionId`, `isSidechain` | which session a sub-agent belongs to |

The text of your prompts, Claude's answers, thinking, file contents and tool output are never read into the app.

**Sub-agent metadata** – `subagents/agent-*.meta.json` next to the transcripts: `toolUseId`, `requestShape`, `description` (the task name shown on a sub-agent's label, cut to 80 characters).

**Codex sessions** – `~/.codex/sessions/**/rollout-*.jsonl` (or `$CODEX_HOME/sessions`; `CODEX=0` turns it off). Same idea as the Claude Code transcripts, only these fields are used: `session_meta.cwd` (folder name only) and the parent thread id of a sub-agent; `response_item` types `function_call` / `custom_tool_call` / `local_shell_call` (tool name, call id, and the command or patched file path cut to 60 characters), their `*_output` (only the call id), `message`/`reasoning` (only that one happened); `event_msg` `user_message` (only that you wrote something) and `token_count` (numbers only). Prompts, answers, reasoning and tool output are never read into the app.

**Gemini CLI sessions** – `~/.gemini/tmp/*/chats/**/*.jsonl` (or `GEMINI_DIR`; `GEMINI=0` turns it off). Used: the metadata line (`sessionId`, the first workspace folder name), message `type` (user / gemini), tool calls (id, name, status, and the first of `command`/`file_path`/`path`/`pattern`/`query`/`url`/`description` cut to 60 characters) and token counts. Message text, thoughts and tool results are never used. Other files in `~/.gemini/tmp` are skipped.

**Antigravity CLI sessions** – `~/.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl` (or `ANTIGRAVITY_DIR` = the `brain` folder; `ANTIGRAVITY=0` turns it off; `transcript_full.jsonl`, `chunks/` and `steps/` are skipped). Used: line `type`, `source`, `step_index`, `created_at`, tool calls (name and the first of `CommandLine`/`Path`/`AbsolutePath`/`TargetFile`/`DirectoryPath`/`Query`/`Url`… cut to 60 characters), token counts, the model name from the "`Model Selection` from … to …" note in a user turn, and – only in the result of an `invoke_subagent` call – the sub-agent's conversation id. When a session is first seen, the start and the end of its file are read once for the same fields (nothing is replayed). `~/.gemini/antigravity-cli/history.jsonl`: only `timestamp` and `workspace` (the folder name becomes the label); the prompt text in it is not used. Prompts, answers, thinking and tool output are never sent to the page. To know whether Antigravity is still open, the server lists running `agy` processes every 15 s (Windows: `Get-CimInstance Win32_Process`, else `ps`) – only their count is kept.

**OpenCode sessions** – the OpenCode database `~/.local/share/opencode/opencode.db` (or `$XDG_DATA_HOME/opencode`, `OPENCODE_DB`; `OPENCODE=0` turns it off), opened **read-only**. Once a second it reads the parts (OpenCode v2: the `session_message` rows) changed since the last look: part type, tool name, call id, status, the first of `filePath`/`path`/`command`/`pattern`/`description`/`url`/`query` cut to 60 characters, and token counts; from `session` the folder name, the parent session and the title (shown on a sub-agent's label). Message text and tool output are never used.

**Live sessions** – `~/.claude/sessions/<pid>.json` (or `CLAUDE_SESSIONS_DIR`): `pid`, `pidDomain`, `startedAt`, `procStart`, `sessionId`, `cwd`, `status`, `waitingFor`, `name`. Used to know which sessions are open and when one waits for a permission prompt. On Windows the start time of that pid is read once (a hidden local PowerShell `Get-CimInstance Win32_Process` call, re-checked every 2 min) – a file left by a killed session whose pid now belongs to another program is ignored.

**Window positions (desktop app, Windows, off by default)** – only with **Agent on its own window** turned on (Settings → Look). For each open Claude Code session the app finds the window it runs in the same way as "go to terminal" (the pid from the session file, then its parent processes up to the first one with a window; among several windows of that program the one whose title contains the project folder name) and a hidden local PowerShell reads, 5 times a second, only that window's rectangle, whether it is minimized, on another virtual desktop or in front. Nothing inside the windows (text, pixels) is read, and nothing leaves the computer. The character window on top of it never takes focus and lets every click through.

**More agent folders** – only the folders you add in the settings panel (**Privacy & data → More agent folders**, stored in `~/.pixel-office/folders.json`) or in `CLAUDE_PROJECTS_EXTRA`, e.g. the `~/.claude` of Claude Code in Docker mounted on your computer ([docker.md](docker.md)). From each one the app reads `projects/**/*.jsonl` and `sessions/*.json` exactly like the ones above, nothing else (the login file next to them is never opened).

**Claude Desktop Cowork tasks** – Claude Desktop keeps each Cowork task as a Claude Code session in `local-agent-mode-sessions/<account>/<org>/local_<id>/` (Windows: `%LOCALAPPDATA%\Claude-Data\…`, `%APPDATA%\Claude\…` or the Store package; macOS: `~/Library/Application Support/Claude/…`). Every 10 s the app lists these folders; for tasks changed in the last day it reads `local_<id>.json` – only the name of the first folder you picked for the task (`userSelectedFolders`), used as the label – and the task's `.claude/projects/**/*.jsonl` and `.claude/sessions/*.json` like any Claude Code session. The task title, prompts, files and the other fields of that JSON are not used. `CLAUDE_COWORK=0` turns it off.

## What it writes

**Only if you turn on "Answer permission prompts here"** (the `?` panel): one hook entry in `~/.claude/settings.json` (or `CLAUDE_CONFIG_DIR`) – `hooks.PermissionRequest` → `{ "type": "http", "url": "http://127.0.0.1:<port>/api/hook/permission", "timeout": 60 }`. Before every change the old file is copied to `settings.cubicle-crew-backup.json` next to it; nothing else in the file is touched, and turning the option off removes the entry again. If the file isn't valid JSON, the app refuses to edit it. When Claude Code asks for a permission, it POSTs the request (tool name and input) to the app; the app keeps only the tool name and the first of `file_path`/`command`/`pattern`/`description`/`url`/`query` cut to 60 characters, shows it, and answers `allow`/`deny` – or nothing (the normal terminal question) if you don't answer within 45 s, answer in the terminal, or no window is open. The endpoint only accepts local requests without an `Origin`, so a web page can't fake one; the decision endpoint needs a local origin like the shop.

All in `~/.pixel-office/` (or `PIXEL_OFFICE_HOME`):

- `save.json` (+ `.bak`) – coins, bought decor, achievements, avatar, pet names, how many pet treats you gave (a treat = clicking the bowl, a fixed 5 coins via `POST /api/treat`, same local-only guard as the shop). Your crew (`POST /api/crew`, same guard): the names and looks you gave colleagues, plus a list of who has been in the office – keyed by project folder name (`p:<name>`) or helper type (`t:explore`, from `agentType` in Claude Code's `subagents/*.meta.json` or the Task call's `subagent_type`), at most 60, with the time last seen. My office (`POST /api/office`, same guard): the office name and up to three 14×18 pictures stored as a palette + pixel indices; the photo itself is read and shrunk in the page (`URL.createObjectURL`, never sent anywhere), only those numbers reach the server. No session content.
- `save.lock` – which running copy counts coins (pid + port).
- `stats.json` – your stats for the last 60 days: per day and session the project folder name, time in each state, number of tool calls, token counts and the API cost estimate. Numbers only, no commands or text.
- `weather.json` – the city you picked and the last forecast.
- `update.json` – whether the update check is on, and the last version number GitHub returned.
- `lan.json` – the phone view: on/off, its PIN, the preferred port and the sign-in tokens of the phones that entered the PIN.
- `folders.json` – the extra agent folders you added in the settings panel (paths only).

The desktop app also keeps `settings.json` and `desktop.log` (start, window size, wake/sleep) in `%APPDATA%\pixel-office\`. Page settings (language, sound, office sounds and their volume, battery saver, frame counter, Focus mode, session names) live in the app's own browser storage. All sounds – alerts, clicks on props, the optional ambient sound and lofi background – are synthesized in the page with WebAudio; there are no audio files and nothing is fetched or recorded. The ambient sound only reads what the office already shows (who is typing, the weather you picked).

## What it sends over the network

**Nothing**, unless you turn on one of two optional things. Both are off until you do.

**Weather** (after you pick a city):

- while you search for a city: the text you typed and the language go to `geocoding-api.open-meteo.com`;
- every 20 minutes: the city's latitude and longitude go to `api.open-meteo.com`.

**Check for new versions** (`?` panel → Updates): every 6 hours (and on "Check now"), one `GET https://api.github.com/repos/rezored/cubicle-crew/releases/latest` with no parameters and no cookies (User-Agent `cubicle-crew`). GitHub sees your IP address, as with any download. Only the version number and the release link are kept. Nothing is downloaded or installed by itself – it shows a link. Only in the installed Windows app, and only when you click **Download and install**: it asks `api.github.com/repos/rezored/cubicle-crew/releases/tags/v<version>` for the asset `CubicleCrew-Setup-<version>.exe`, downloads it only from `https://github.com/rezored/cubicle-crew/releases/download/…` into the temp folder, compares its SHA-256 with the `digest` GitHub reports (refuses it otherwise) and runs it silently (`/S --updated --force-run`) over the current installation.

There is no telemetry, no analytics, no account and no crash reporting. Removing the city (shop → Weather → Remove city) and unticking the update check stops all requests.

To check it yourself: open Resource Monitor (Windows) or run `netstat -ano` while the app runs; the only listening socket is `127.0.0.1:<port>`, and with no city and no update check there are no outgoing connections.

## Phone view (optional, off by default)

Settings → Privacy → **Phone view** starts a second, separate server so a phone on the same Wi-Fi can watch the office. It is off until you turn it on, and turning it off closes the port.

- It listens on your local network (all network adapters, port `4327`; if that is taken, `4328`–`4330`, then any free port). Windows may ask once about the firewall. Anyone who can reach your computer on that port – your Wi-Fi, a VPN or Tailscale – sees the PIN screen.
- The page code is served to anyone; **all data needs the 6-digit PIN** shown in the settings. A right PIN gives the phone an `HttpOnly`, `SameSite=Strict` cookie (30 days). Five wrong PINs from one address lock it out for a minute. **New PIN** signs every phone out.
- **View only, and less to see:** the server itself removes commands, file paths, task descriptions and session names from everything it sends to the phone, and never sends permission requests or update info. The phone gets the coworkers' states, tool names, project folder names, coins and the office decor – nothing else. `/api/stats` and every other API are not served; nothing can be bought, changed or answered from the phone.
- Plain HTTP: on a network you don't trust, someone listening could see the PIN and the states. Use it at home or on a network you trust.
- The main server (`127.0.0.1`) is unchanged and still not reachable from the network.

## The local server

- Listens on `127.0.0.1` only – not reachable from other machines. (The optional phone view below is a separate, much more limited server.)
- Every request and WebSocket must come from `localhost`: the `Host` header must be local and the `Origin` (if any) must be local. This blocks other websites and DNS rebinding.
- Buying, equipping and setting things needs a JSON `POST` from a local origin.
- `POST /api/event` (the open API for other agents, [api.md](api.md)) also needs JSON and no foreign `Origin`. It only adds coworkers to the office (in memory; their work counts in the stats and coins like any session) – it can't read anything or change settings, and hooks always get an empty answer.
- Static files are served only from the app's `public/` folder.

## On screen

The bubbles show commands and file names, which matters when you share your screen or stream. Turn on **Hide commands and paths** (the `?` button, or the tray menu): bubbles and tooltips then show only the tool name, and sub-agent labels show the project instead of the task. `?overlay` (for OBS) has it on by default.

## Things to know

- **Start with Windows** is on by default for the installed app. Turn it off in the tray menu; uninstalling removes the entry.
- The Windows installer is **not code-signed** yet, so SmartScreen warns on first run. You can build it yourself from this repository (`npm install && npm run dist`) and compare.
- The desktop app is Electron. Pages opened from the app open in your browser, not inside it.
