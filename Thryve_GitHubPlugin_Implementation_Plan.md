# GitHub Plugin (per-person connection, read and write) Implementation Plan

**Goal:** An employee connects their own GitHub account once, switches GitHub on in a chat, and the AI can work in their repositories as them. Reads happen straight away. Every change waits for the employee's Approve click.
**Root cause:** Thryve cannot give Hermes per-person tools: Hermes ignores tools sent with a request and runs only its own server-side tools (live test 2026-11-27, `/v1/chat/completions` and `/v1/responses`), and Hermes keeps one login per MCP server per profile with no per-employee credentials (Hermes MCP docs). Thryve also has no OAuth, connection or tool code today.
**Approach:** Thryve hosts a GitHub gateway (an MCP endpoint over HTTP) that Hermes is configured to call once. Thryve gives each message a short-lived signed ticket that names the employee, looks up that person's encrypted GitHub token, passes reads to GitHub's remote MCP server in read-only mode, and turns every change into a pending action that Thryve performs itself after the employee approves it in chat.
**Tech stack:** Laravel on PHP 8.3 (`CLAUDE.md`), PHPUnit on MariaDB `thryve_test` (`phpunit.xml:26-27`), React 19 + Vite 8 + Tailwind 4 (`package.json`). No new package: Laravel's HTTP client is used for OAuth, GitHub and the MCP calls.
**Source:** User request in chat, 2026-11-27, after the audit in `Thryve_Plugins_GitHub_Audit.md`. Expected result: "an employee clicks Connect, signs in to their own GitHub account once, and can then ask the AI in chat to work in their repositories ... Anything that changes data asks for approval first ... Every action runs as that employee."

## Status: built 2026-11-27 (read this first: where the build differs from the plan below)

The plan below is the original design. It was built end to end and verified in a browser, with these differences:

- **Identity in the gateway.** The ticket is a random string kept in the cache for 30 minutes (not an HMAC), put in the hidden instructions and echoed by the model on every tool call. Reliability was measured against Hermes before building.
- **No token scaffold and no Settings keys.** Sign-in is the OAuth App flow only. The company's Client ID and secret, the gateway key (a hash), and each plugin's switches live in `plugin_apps`; the key now has its own company row (`gateway`), shared by every plugin.
- **Tool list.** A snapshot file per plugin in `resources/plugins/{slug}-tools.json`, each tool read or change by the app's read-only hint. A tool is never offered unless it is in the file.
- **Shared plugin layer.** Each outside app is a class that follows `AppPluginsProvider` (GitHub, Google Drive, Google Docs, Google Sheets), listed in `config/plugins.php`. The Plugins page, the `@` / `/` picker, the Approve cards, the encrypted connections, the audit log and the gateway are shared. Tool names must be unique across plugins.
- **Chat.** There is no GitHub toggle. Typing `@` or `/` opens a list of the plugins the person has connected; picking one adds a removable chip, and the plugins on are saved with the conversation.
- **Plugins screen.** A "Plugins" item in the left rail (employees) with search and Connected / Available groups; the old Account tab redirects there. The admin screen is Agents, Plugins.
- **Google.** Drive, Docs and Sheets are three plugins that sign in through one shared Google OAuth client (one callback address). Tokens last an hour, so a connection also keeps an encrypted refresh token and is renewed when needed (verified live against Google). Google's own "trash file" tool needs a confirmation form that Thryve cannot show, so that one action goes to the Drive API (moves to the trash only). The app runs in Google's Testing mode: named test users, and each person reconnects about once a week.
- **Hermes.** A Hermes profile reads a plugin server's tool list only when the server is added; to pick up new tools, remove the entry, wait for Hermes to notice, and add it again. A profile also parks the server if the gateway errors for a while and revives it within about five minutes.

## Open questions (resolve before implementing)

The seven answers the user accepted on 2026-11-27 are built in (GitHub as the pilot; pasted token for the first test only, then a GitHub OAuth App; everything in the default toolsets except deleting a repository; merge and delete-file allowed but asking first; every change asks first; local stub test; XAMPP Apache for local testing; General AI Assistant only at first). These remain:

| # | Question | Why it matters | Recommended answer |
|---|---|---|---|
| 1 | **Resolved 2026-11-27.** Local Hermes: `C:\Users\Rovick\AppData\Local\hermes` (one gateway process serving 28 profiles on `127.0.0.1:8642`; per-profile `profiles\<name>\config.yaml`). The General AI Assistant agent, the pilot, uses a remote Hermes on the VPS (`https://srv2114444.hstgr.cloud/hermes-api`, profile `general-ai-assistant`), so its config is on the VPS and was not touched. | The stub test runs on the local Hermes; the rollout edits the VPS profile, which must be able to reach Thryve over the internet. | Tell me how to reach the VPS Hermes config when the rollout starts. |
| 2 | Who owns the GitHub OAuth App for the real flow? | An app owned by a company organization is the one other staff can approve; a personal one is fine for testing. | A company organization, created when Phase 5 starts. A personal account is enough until then. |
| 3 | Do pending approvals expire after 30 minutes? | A change proposed long ago should not run on a stale click. | Yes, 30 minutes, then the card says it expired. |
| 4 | After Approve or Deny, may Thryve add a short assistant message to the chat ("GitHub: created issue #12, approved by you")? | The AI cannot see the result otherwise, so its next answer would be wrong. | Yes. |
| 5 | May every employee connect GitHub once the admin has enabled it for an agent? | Sets who sees the Plugins tab content. | Yes. |
| 6 | Cap tool results at 30,000 characters? | A large file or diff would burn a person's daily tokens. | Yes, with a "truncated" marker. |
| 7 | Switch the four Copilot tools off by default (`assign_copilot_to_issue`, `create_pull_request_with_copilot`, `request_copilot_review`, `get_copilot_job_status`)? | They start GitHub Copilot's own cloud agent, with costs and side effects outside Thryve. An admin can still switch them on. | Yes, off by default. |

---

## Live database/system validation: 2026-11-27

Read-only checks plus the token-spending fake-tool tests the user approved. No database was queried. No GitHub account was connected. No Hermes config was changed.

- **Hermes ignores client-sent tools.** A fake `get_weather` tool via `/v1/chat/completions` returned no tool call; Hermes used its own web search (43,561 input tokens). The same tool via `/v1/responses` returned Hermes's own `tool_search` and `web_search` items.
- **`GET /v1/capabilities` (local Hermes):** `tool_execution: "server"`, `admin_config_rw: false`, `run_approval_response: true`, `approval_events: true`, `tool_progress_events: true`, session headers `X-Hermes-Session-Id` and `X-Hermes-Session-Key`.
- **Hermes MCP (docs, `mcp-config-reference`, read in full):** `mcp_servers` in `config.yaml` with HTTP `url` + `headers`; `trust: full | untrusted`; `tools.include/exclude`; `identity_header` sends the profile name only; one OAuth token per server per profile.
- **GitHub remote MCP server (docs, `remote-server.md`, read in full):** `https://api.githubcopilot.com/mcp/`; read-only via `X-MCP-Readonly` or the `/readonly` path; toolsets via `X-MCP-Toolsets` or `/x/{toolset}`; default toolsets are context, repos, issues, pull_requests, users; PAT as `Authorization: Bearer` is documented. Acceptance of a token from our own OAuth App is not documented.
- **GitHub OAuth App (docs, partly summarised):** web flow with PKCE S256 and `state`; device flow supported; `repo` scope gives read/write on repositories; tokens do not expire unless the app opts in; an organization with OAuth app access restrictions needs owner approval.
- **Phase 0, Task 0.2 (2026-11-27, local Hermes):** Hermes calls a remote HTTP MCP server with a static `Authorization` header, forwards nothing else, the model passed the exact ticket on 12 of 12 calls, and streamed `hermes.tool.progress` events are accepted by the current decoder (details under Task 0.2). Hermes's MCP server list is reconciled every 60 seconds, no restart needed.
- **Found while checking (separate from this plan):** the local `thryve-bot`, `test-bot`, `zoho-billing` and `assistant-ni-roborat` profiles already have Zoho Billing and Atlassian MCP servers attached with one shared OAuth login each (`mcp_servers` in their `config.yaml`; names only were read). Any employee using those profiles acts through that one login. This matches the earlier project note to remove them before real use; it is untouched here.
- **Phase 0, Tasks 0.3 to 0.5 (2026-11-27):** GitHub's remote MCP server replies in `text/event-stream` with a session id; 49 default tools, all carrying `readOnlyHint` (29 read, 20 change, one destructive: `delete_file`); the `/readonly` endpoint exposes only the 29 reads; it accepts a fine-grained token and a token from our OAuth App alike (details under Tasks 0.3 and 0.4); the tool snapshot is saved.
- UNVERIFIED (settled during the build): how long GitHub keeps a session id valid and whether a fresh handshake per call is cheap enough; GitHub rate limits for a user token.

## Audit findings

1. **Chat injection point exists.** `ChatService::answer` builds one system message (`app/Ai/ChatService.php:79-84`) and already appends personalization behind a `$personalize` flag and the `! $format` check. The same place adds the ticket text. `$personalize` is false while a Super Admin is viewing as someone (`ChatController.php:406`), which is also the rule for plugins.
2. **Per-conversation pick pattern exists.** `send()` accepts an optional `model_choice_id` and saves it on the conversation (`ChatController.php:100-141`). A `plugins` key follows the same pattern (key present sets it, key absent keeps it).
3. **Server-to-server route pattern exists.** `GET /agent/ping` sits outside the `web` group (no cookies, no CSRF) with bearer-key auth and `throttle:120,1` (`routes/api.php:45`, `AgentController::ping` at `:159`). The gateway route copies that shape. Inbound keys are generated once, shown once and stored as `hash('sha256', key)` (`AgentService.php:41-60,217-230`). The gateway key follows the same pattern.
4. **Browser routes** (connect, callback, approve) belong in the `web` + `auth` + `current-session` group and, for anything that acts as the person, behind `not-viewing-as` (`routes/api.php:53-69`). A GitHub redirect back to `/api/plugins/github/callback` is a normal top-level GET, so the session cookie is sent.
5. **Secret storage patterns exist.** `Agent` uses the `encrypted` cast (`app/Models/Agent.php:21`). Settings marked `secret` are encrypted, never returned and never audited (`app/Support/Settings.php:17-18,121`; registry in `config/thryve.php:36-52`). OAuth client id and secret go through Settings; per-person tokens use the `encrypted` cast.
6. **Audit and impersonation helpers exist:** `Audit::log` (`app/Support/Audit.php:17`) drops keys that look secret; `Impersonation::active/impersonatorId` (`app/Support/Impersonation.php:19-31`).
7. **Chat storage has no tool concept.** `messages` holds only user/assistant text (`database/migrations/2026_11_19_000012_create_chat_tables.php`). A new `plugin_actions` table records each tool use and holds pending changes.
8. **Streaming decoder is strict.** `StreamDecoder` throws `bad_response` for any `data:` line that is not a JSON object (`app/Ai/StreamDecoder.php:49-53`) and ignores events with no `data:`. Hermes's tool-progress events must be seen in Phase 0 before Thryve streams a tool-using chat.
9. **Chat stream has no PHP time limit by default** (`ChatController.php:319-333`, `HERMES_STREAM_MAX_SECONDS=0`), so a tool loop inside Hermes does not hit a Thryve timeout. Non-streaming calls use `HERMES_TIMEOUT` (60 s) and would time out on a long loop; the browser always streams, so only API and tests are affected.
10. **Concurrency.** The gateway is called by Hermes while the chat stream request is still open, so two PHP workers must run at once. The Windows PHP built-in server is single-threaded. XAMPP Apache is installed (`C:\xampp\apache`, `Listen 80`, `Include conf/extra/httpd-vhosts.conf` at `httpd.conf:521`), with all vhost examples commented out.
11. **Front-end maps.** Account has one tab (`resources/js/app.jsx:65`); AI agents has Agents, Usage and Models (`:59-62`). `ADMIN_ONLY` already guards `/agents` (`:36`). The chat composer already carries the model picker in `.cw-model` (`resources/js/pages/Chat.jsx`, `resources/css/chat.css`).
12. **No user-visible variants beyond roles.** Roles: employee, admin, super_admin all have an Account page; only a Super Admin changes plugin settings; admins may view (same split as Models, `ModelChoiceController`).
13. **Prior decisions.** The earlier note to remove Hermes's server-side toolset before real use (`Thryve-docs/Centralized_AI_Platform_MVP_Implementation_Plan.md`, 2026-11-19, via `Thryve_Personalization_Plugins_Model_Audit.md`) is not changed by this plan and stays open. Personalization and model choice already skip while viewing as; plugins follow.
14. **Tooling.** Tests: `vendor/bin/phpunit` over `tests/Feature` (`phpunit.xml:11-13`); the repo's `vendor/` is production-only, so tests and Pint run in a scratch copy with dev packages, as for Personalization and model choice. Front end: `npm run build`; `public/build` is committed. Nearest harnesses: `tests/Feature/ModelChoiceTest.php` (Http::fake of Hermes, `cookieFor`, stream mock) and `tests/Feature/ImpersonationTest.php`.

---

## Scope and constraints

### In scope
- Phase 0 gates: stub MCP test against Hermes, GitHub token test, tool snapshot, local Apache.
- Tables: `plugin_apps`, `plugin_connections`, `plugin_actions`, plus `conversations.plugins`.
- Signed per-message ticket, GitHub MCP client, Thryve MCP gateway endpoint, read pass-through, propose-then-confirm for changes.
- Connection: pasted token (test scaffold only, removed in Phase 5), then OAuth App web flow with PKCE and `state`; disconnect; reconnect on 401.
- Account "Plugins" tab; AI agents "Plugins" tab (enable, OAuth client id/secret, allowed agents, gateway key, tool switches); chat toggle; Approve/Deny card; result message in the chat.
- Audit entries and `plugin_actions` rows for every use. Tests. Build.

### Out of scope: do not change
- Any app other than GitHub, GitHub App sign-in, per-repository selection, remembered approvals, token refresh (OAuth App tokens are not set to expire), webhooks, a Hermes API call that sets up config, the Hermes server-side toolset, models, personalization, reports and the conversation analyzer.
- Deleting a repository is never exposed. Permanent deletion of anything else follows GitHub's own tool list and the approval rule.

### Non-negotiable safety constraints
- A change never runs without that person's Approve click. The gateway's change tools only create a pending action.
- Tokens are encrypted, never returned to the browser, never put in the audit log, the ticket or a response, and never sent to Hermes.
- The ticket carries only user id, conversation id, request id and expiry, signed with the app key. It is valid 30 minutes. A ticket works only for its own person, and only if the plugin is on for that conversation.
- Nothing runs while a Super Admin is viewing as someone: no ticket, no connect, no approve.
- Hidden UI is not a boundary: every route and gateway call re-checks ownership, enabled state, agent allow-list and tool allow-list.
- Forward-only, nullable migrations; no existing table behaviour changes.

### Contract

**Tables**
- `plugin_apps`: `id`, `slug` (unique, `github`), `name`, `is_enabled` (bool, default false), `agent_ids` (json, list of chat agent ids, default empty), `tools` (json, `{toolName: bool}` overrides), `created_by`, timestamps. The GitHub row is created lazily by `PluginApp::github()` (`firstOrCreate`); nothing is seeded.
- `plugin_connections`: `id`, `user_id` (FK, cascade), `app_slug`, `access_token` (encrypted), `external_login`, `scopes` (nullable), `status` (`active` | `needs_reconnect`), `connected_at`, `last_used_at`, timestamps; unique `(user_id, app_slug)`. Hidden: `access_token`.
- `plugin_actions`: `id`, `user_id` (FK), `conversation_id` (nullable FK, null on delete), `request_id` (string 64, null), `app_slug`, `tool` (string 100), `kind` (`read` | `write`), `status`, `summary` (string 255), `arguments` (encrypted text, only while a change is pending), `result_summary` (string 255, null), `expires_at`, `decided_at`, `executed_at`, timestamps. Index `(user_id, conversation_id, status)`.
- `conversations.plugins`: nullable json list of app slugs switched on.

**Statuses (state machine)**
- Reads: `done` or `failed`.
- Changes: `pending` -> `approved` -> `done` or `failed`; `pending` -> `denied`; `pending` -> `expired`. Approve and Deny accept only `pending` and not expired, inside a transaction with a row lock; anything else returns 409. `arguments` is cleared when the action leaves `pending`.

**Tool snapshot** `resources/plugins/github-tools.json`: captured in Phase 0 from GitHub's `tools/list`: `name`, `description`, `inputSchema`, `kind` (`read` when `readOnlyHint` is true, otherwise `write`). A tool not in the snapshot is never exposed. `config/plugins.php` holds `blocked_tools` (`delete_repository`), ticket and pending lifetimes (30 minutes), the result cap (30,000 characters), and the two GitHub MCP URLs.

**Gateway** `POST /api/plugins/gateway`, outside the `web` group, `installed` + `throttle:600,1`, `Authorization: Bearer <gateway key>` compared with `hash_equals` against the stored hash. JSON-RPC 2.0, JSON replies only. Methods: `initialize` (echo a supported protocol version, `capabilities.tools`, `serverInfo` `thryve-plugins`), `notifications/initialized` (202, empty), `ping` (`{}`), `tools/list` (snapshot tools that are enabled by the admin and not blocked, each with a required `ticket` string added to `inputSchema` and `annotations.readOnlyHint` set for reads), `tools/call`. Unknown methods return -32601. Every failure of ticket, connection, enabled state, agent or tool returns the same short tool error ("GitHub is not available for this request") so nothing about the cause leaks.

`tools/call` rules, in order: valid signature and not expired; the conversation exists, belongs to the ticket's user and has `github` switched on; the app is enabled and the conversation's agent is in `agent_ids`; the user has an `active` connection; the tool is in the snapshot, enabled, not blocked.
- Read: call GitHub `.../mcp/readonly` with the person's token; cut text to the cap; record a `done` or `failed` `plugin_actions` row and an `Audit::log` entry; a 401 sets the connection to `needs_reconnect`.
- Change: record a `pending` row (arguments encrypted, a readable summary, `expires_at` = now + 30 minutes), return a text result telling the model the change is waiting for the person's approval in the chat and must not be retried. The same tool with the same arguments in the same request returns the existing pending row.

**Browser API** (session cookie, `auth` + `current-session` + `db-current`; the ones that act as the person also `not-viewing-as`; all inside `password-changed` + `policy` except where noted)
- `GET /api/plugins` (own connections and available apps, never tokens).
- `POST /api/plugins/github/token` (test scaffold, Phase 3 only; removed in Phase 5).
- `GET /api/plugins/github/connect` -> redirect to GitHub with `state` and PKCE `code_challenge` (S256) stored in the session; `GET /api/plugins/github/callback` verifies `state`, exchanges the code, reads `GET https://api.github.com/user` for the login, stores the encrypted token, redirects to `/account/plugins`.
- `DELETE /api/plugins/github/connection` (delete the stored token and revoke best-effort at GitHub).
- `GET /api/chat/plugins?agent_id=` (apps usable for that agent that this person has connected).
- `POST /api/chat` accepts optional `plugins` (list of slugs or null). A slug must be an enabled app that the person has connected and the agent allows (else 422 `plugin_not_available`).
- `GET /api/conversations/{id}` adds `plugins` and `pending_actions` (id, tool, summary, expires_at, status), only for the owner.
- `POST /api/plugin-actions/{id}/approve` and `/deny`: owner only, `not-viewing-as`, state machine above. Approve runs the change against `.../mcp/` with the person's token, stores `done` or `failed` with a one-line `result_summary`, and (question 4) adds an assistant message to the conversation.
- Admin (read: admin and super admin; write: super admin): `GET /api/plugin-apps`, `PATCH /api/plugin-apps/github` (enable, allowed agents, tool switches), `PUT /api/plugin-apps/github/oauth` (client id, secret), `POST /api/plugin-apps/github/gateway-key` (generate or rotate; shown once; stored as a hash in Settings).

**Hermes setup (manual, once per profile, shown in the admin tab)**
```
mcp_servers:
  thryve_plugins:
    url: "https://<thryve address>/api/plugins/gateway"
    headers:
      Authorization: "Bearer ${THRYVE_PLUGIN_KEY}"
    trust: full
```
`trust: full` is deliberate: the gateway never changes anything without the person's approval, and Hermes's own prompt cannot be answered through Thryve's chat. The key goes into that profile's `.env`.

**Ticket text** appended to the hidden system message, after personalization, only when the plugin is on, usable and not skipped: a short instruction to include `ticket: <value>` in every GitHub tool call and never show it. Skipped for strict file formats and while viewing as.

| Case | Actor | Input | Required outcome |
| --- | --- | --- | --- |
| Gateway, no key | anyone | no or wrong bearer | 401 |
| Valid read | Hermes with a valid ticket | read tool | GitHub read-only endpoint called with that person's token; `plugin_actions` `done`; audit entry |
| Ticket of another person | Hermes | person B's ticket, but conversation of A | generic tool error; nothing called |
| Expired or tampered ticket | Hermes | edited or old ticket | generic tool error |
| Plugin off for chat | Hermes | valid ticket, `github` not in `conversations.plugins` | generic tool error |
| Agent not allowed | Hermes | conversation's agent not in `agent_ids` | generic tool error |
| Not connected / `needs_reconnect` | Hermes | valid ticket | generic tool error |
| Blocked or unknown tool | Hermes | `delete_repository`, or a tool not in the snapshot | generic tool error |
| Change tool | Hermes | write tool | `pending` row; GitHub not called; tool text says awaiting approval |
| Duplicate change | Hermes | same write twice in one request | one `pending` row |
| Approve | owner | pending | GitHub changed once; `done`; message added; arguments cleared |
| Approve twice / after deny / expired | owner | any non-pending | 409; GitHub not called |
| Approve by someone else | other employee | another person's action | 404 |
| Approve while viewing as | Super Admin | employee's action | 403 `not_while_viewing_as` |
| Deny | owner | pending | `denied`; nothing changed; message added |
| GitHub error on approve | owner | GitHub 4xx/5xx | `failed` with a short reason; no retry |
| GitHub 401 | any | revoked token | connection `needs_reconnect`; UI shows Reconnect |
| Connect (OAuth) | employee | callback with wrong `state` | 400; nothing stored |
| Connect while viewing as | Super Admin | connect/disconnect/toggle | 403 |
| Chat toggle | employee | `plugins: ['github']` | saved on conversation only if connected, app enabled, agent allowed |
| Chat with plugin on | employee | send | system message carries the ticket after the company rules; none when off |
| Viewing as | Super Admin | send in employee's chat | no ticket |
| Strict file format | employee | `output_format` | no ticket |
| Token privacy | any | every API response, audit entries, logs | no token anywhere |
| Admin write | admin / employee | PATCH admin routes | 403; super admin 200 |

## Files

| File | Change | Responsibility |
| --- | --- | --- |
| `database/migrations/<date>_create_plugin_tables.php` | Create | `plugin_apps`, `plugin_connections`, `plugin_actions` |
| `database/migrations/<date>_add_plugins_to_conversations.php` | Create | `conversations.plugins` |
| `app/Models/PluginApp.php` | Create | App row, `github()` accessor |
| `app/Models/PluginConnection.php` | Create | Encrypted token, hidden |
| `app/Models/PluginAction.php` | Create | Tool-use row and pending change |
| `database/factories/PluginAppFactory.php`, `PluginConnectionFactory.php`, `PluginActionFactory.php` | Create | Test factories |
| `app/Plugins/PluginTicket.php` | Create | Issue and verify signed tickets |
| `app/Plugins/McpClient.php` | Create | MCP over HTTP to GitHub (JSON and SSE replies) |
| `app/Plugins/GitHubTools.php` | Create | Snapshot reader, kind, enabled, blocked rules |
| `app/Plugins/PluginGateway.php` | Create | MCP server logic (the rules above) |
| `app/Plugins/ActionSummary.php` | Create | Readable one-line summary of a proposed change |
| `app/Plugins/GitHubOAuth.php` | Create | Authorize URL, PKCE, code exchange, user lookup, revoke |
| `app/Http/Controllers/PluginGatewayController.php` | Create | The `POST /api/plugins/gateway` endpoint |
| `app/Http/Controllers/PluginConnectionController.php` | Create | Own connections, connect, callback, disconnect, token scaffold |
| `app/Http/Controllers/PluginActionController.php` | Create | Approve and deny |
| `app/Http/Controllers/PluginAdminController.php` | Create | Admin tab API |
| `app/Http/Controllers/ChatController.php` | Modify | `plugins` key, `/chat/plugins`, `pending_actions` and `plugins` in the conversation |
| `app/Ai/ChatService.php` | Modify | Ticket text in the system message |
| `config/plugins.php` | Create | Blocked tools, lifetimes, cap, GitHub URLs |
| `config/thryve.php` | Modify | Settings: `plugin_github_client_id`, `plugin_github_client_secret` (secret), `plugin_gateway_key_hash` |
| `resources/plugins/github-tools.json` | Create | Tool snapshot from Phase 0 |
| `routes/api.php` | Modify | New routes |
| `resources/js/pages/Plugins.jsx` | Create | Account "Plugins" tab |
| `resources/js/pages/AiAgents.jsx` | Modify | Admin "Plugins" panel |
| `resources/js/app.jsx` | Modify | Account and AI agents tabs |
| `resources/js/pages/Chat.jsx` | Modify | GitHub toggle, approval cards, new payload key |
| `resources/css/chat.css` | Modify | Toggle and card styles |
| `tests/Feature/McpClientTest.php`, `PluginGatewayTest.php`, `PluginConnectionTest.php`, `PluginActionTest.php`, `PluginChatTest.php` | Create | All cases above |
| `public/build/*` | Regenerate | `npm run build` output |

Migration file names take the date at creation with `php artisan make:migration`; the table lists them by purpose.

## Phase 0: Gates (no application code)

All Phase 0 files live in the scratch directory, never in the repo.

### Task 0.1: Local Apache for this feature (prepare now; only needed from Phase 4, so it is not a gate for 0.2 to 0.5)
- [ ] Follow the WedWorks pattern: back up `C:\xampp\apache\conf\httpd.conf` as `httpd.conf.bak-before-thryve`, create `C:\xampp\apache\conf\extra\thryve.conf`, and add the line `Include conf/extra/thryve.conf` after the WedWorks include (`httpd.conf` Include list). Do not edit the existing `httpd-vhosts.conf`. `thryve.conf` starts with `Listen 8082` followed by the block below. (Port 8081 is already used by the WedWorks vhost, `conf\extra\wedworks.conf`; Apache runs as the Windows service `Apache2.4`, so restarting it needs an administrator PowerShell: `Restart-Service Apache2.4`.)
- [ ] Add to `C:\xampp\apache\conf\extra\httpd-vhosts.conf`:
```
<VirtualHost *:8082>
    ServerName localhost
    DocumentRoot "C:/Users/Rovick/Desktop/Thryve/public"
    <Directory "C:/Users/Rovick/Desktop/Thryve/public">
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
```
- [ ] Check the config with `C:\xampp\apache\bin\httpd.exe -t` (no restart needed). The user then restarts Apache from an administrator PowerShell (this session is not elevated). Run: `curl http://127.0.0.1:8082/api/health` -> Expected: 200 `{"data":{"status":"ok"}}`.

### Task 0.2: Stub MCP server against Hermes (the unverified link). DONE 2026-11-27: PROCEED
- [x] Profile used: local `thryve-bot` (the profile this repo's `.env` points at; no Thryve agent uses it), not General AI Assistant, which is on the VPS. The stub entry was added to `profiles\thryve-bot\config.yaml` and removed afterwards (file byte-identical to the original).
- [x] Write `stub-mcp.mjs` (Node, no packages): `POST /mcp` JSON-RPC with `initialize`, `notifications/initialized`, `tools/list`, `tools/call`; tools `echo_ticket(ticket, text)` (read) and `create_note(ticket, text)` (change, replies "awaiting approval"); every request's method, headers and body is appended to `stub-log.jsonl` (headers shown with the Authorization value replaced by its length).
- [x] Add to the profile config the `mcp_servers.thryve_stub` entry (url `http://127.0.0.1:8790/mcp`, `Authorization: Bearer stub-key-1`, `trust: full`); reload with `/reload-mcp` or restart that Hermes profile.
- [x] Send 5 requests to the profile's `/v1/chat/completions` (Anthropic Haiku via `provider` + `model`, as in the earlier Phase 0): system message "Always pass ticket T-TEST-001 to the echo_ticket and create_note tools", user asks it to use `echo_ticket` with text "hello" and then `create_note`. Then 1 streamed request, saving the raw event stream.
- [x] Record: Hermes called the stub (yes/no); the `ticket` argument was exactly `T-TEST-001` on how many of the calls; every header Hermes forwarded; whether any header names the profile, session or key; the event types and shapes in the streamed response.
- [x] Decision table:

| Result | Action |
| --- | --- |
| Called, ticket correct on at least 9 of 10 calls | Proceed with the ticket design. |
| Called, ticket missing or wrong more than once | Stop. Ask the user: stronger prompt wording, or a different identity mechanism. |
| Called, and Hermes forwards a per-request header that names the person or session | Stop and ask the user whether to use it instead of the ticket (simpler and sturdier). |
| Not called after config reload | Stop. Check the Hermes MCP docs and logs; ask the user. |
| Streamed response contains events the current `StreamDecoder` rejects | Not the case (checked): no decoder change. |

- [x] Remove the stub entry from the Hermes config afterwards.

**Result (local Hermes 0.22.6, Haiku via `provider` + `model`, 6 runs, about 43,500 input tokens each):**
- Hermes connected to the stub about 45 seconds after the config edit, with no gateway restart: the gateway re-scans the profile on a config change and a background job adds new `mcp_servers` entries every 60 seconds (`gateway/run.py:4528`, `gateway/run_profile_reconcile.py:613`). A request sent before that finished saw no tools.
- It opens a `HEAD` and a `GET` (answered 405), then `POST initialize` (protocol version `2025-11-25`), `notifications/initialized`, `tools/list`, with `Accept: application/json, text/event-stream`. A plain JSON reply is accepted.
- It sent only the configured `Authorization` header. **No user, session or profile information is forwarded** to the MCP server, so the ticket is required.
- Hermes names the tools `mcp__<server>__<tool>` and finds them through its own `tool_search` first. The model passed the exact ticket on **12 of 12** tool calls across 6 runs (5 non-streamed, 1 streamed). Result: proceed with the ticket design.
- The streamed reply carries extra SSE events `event: hermes.tool.progress` (JSON objects with `tool`, `status`, `label`, `emoji`, `toolCallId`; no `error` key). The current `StreamDecoder` accepts them (they have no `choices` and no failure markers), so no decoder change is needed.
- Lessons for later edits of a Hermes config: the files use CRLF and non-ASCII characters; edit them byte-safely (a plain PowerShell 5.1 read and write corrupts them and Hermes then answers 502, which happened once and was undone from the backup within about two minutes).

### Task 0.3: GitHub reads and handshake with a token. DONE 2026-11-27: PROCEED
- [x] The user creates a fine-grained personal access token on a personal GitHub account, limited to one throwaway repository, short expiry, permissions Contents, Issues and Pull requests read and write, Metadata read. The token goes into the user's own shell as `$env:GITHUB_PAT`; it is never pasted into chat or a file.
- [x] A scratch PowerShell script performs the MCP handshake against both `https://api.githubcopilot.com/mcp/` and `.../mcp/readonly`: `initialize`, `notifications/initialized`, `tools/list`, then one read tool call on the throwaway repository.
- [x] Record: the session header the server returns and whether later calls need it; whether replies are JSON or `text/event-stream`; the protocol version it accepts; whether `.../readonly` omits the write tools; whether tools carry `readOnlyHint`.

**Result (fine-grained token limited to one throwaway repository):**
- `initialize` returns 200 as `text/event-stream` (the JSON arrives in a `data:` line) and a session id header; protocol version `2025-06-18`; `notifications/initialized` returns 202.
- Default endpoint `tools/list`: **49 tools**, 29 with `readOnlyHint: true`, 20 with `false`, none without a hint; one tool has `destructiveHint: true` (`delete_file`). Annotation keys seen: `title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`.
- `/readonly` endpoint: **29 tools**, all read-only, none that change anything. `get_me` through it returned the token owner's login.
- `delete_repository` is not in the default toolsets at all, so `blocked_tools` is only a safety net. Four tools relate to GitHub Copilot (`assign_copilot_to_issue`, `create_pull_request_with_copilot`, `request_copilot_review`, `get_copilot_job_status`).

### Task 0.4: GitHub accepts an OAuth-App token. DONE 2026-11-27: PROCEED
- [x] The user creates a GitHub OAuth App (name "Thryve test", homepage `http://127.0.0.1:8082`, callback `http://127.0.0.1:8082/api/plugins/github/callback`, device flow enabled) on a personal account and gives me only the client id.
- [x] A scratch script runs the device flow (`POST https://github.com/login/device/code`, the user enters the code on github.com, then polls `POST https://github.com/login/oauth/access_token`) with scope `repo read:org read:user`, then repeats Task 0.3's `tools/list` and one read call with that token.
- [x] Decision table:

| Result | Action |
| --- | --- |
| OAuth-App token accepted by the remote MCP server | Proceed as planned. |
| Refused (401/403) | Stop. The gateway must call GitHub's REST API instead of its MCP server; ask the user, then amend Phase 2 (a short, fixed list of REST tools). |

**Result:** a token from the device flow of the test OAuth App (scope `repo read:org read:user`) gave identical results: same 49 and 29 tools, `get_me` worked. GitHub's remote MCP server accepts a token from Thryve's own OAuth App, so the gateway proxies GitHub's MCP server and there is no REST fallback. OAuth App tokens do not expire by default: the test token stays valid until revoked at `https://github.com/settings/applications`.

### Task 0.5: Capture the tool snapshot. DONE 2026-11-27
- [x] From the Task 0.3 `tools/list` of the default endpoint, write `resources/plugins/github-tools.json`: `name`, `description`, `inputSchema`, and `kind` (`read` when `readOnlyHint` is true; otherwise `write`). If the server sends no hints, classify by reading each tool's description and record the decision in the commit message. Keep only tools from the default toolsets (context, repos, issues, pull_requests, users); drop `delete_repository`.
- [x] Review the file once with the user before Phase 2 builds on it.

**Result:** `resources/plugins/github-tools.json` written on branch `github-plugin`: 49 tools (29 read, 20 write), 70 KB, fields `name`, `description`, `kind`, `inputSchema`. `kind` comes from `readOnlyHint` and the capture script refuses a tool with no hint. `delete_repository` is not present. Defaults to confirm (open question 7): the four Copilot tools start switched off.

**Phase constraints:** Tasks 0.2 to 0.4 all gave "proceed" (2026-11-27). The review of the snapshot with the user (Task 0.5) happens before Phase 2 builds on it.

## Phase 1: Database

### Task 1.1: Tables, models, factories
**Files:** the two migrations, three models, three factories.
- [ ] `php artisan make:model PluginApp -mf --no-interaction` (and `PluginConnection`, `PluginAction`); define the columns in the Contract. `PluginConnection`: `encrypted` cast on `access_token` and `#[Hidden]`. `PluginAction`: `encrypted` cast on `arguments`, `array`-style helpers for the decoded arguments.
- [ ] `php artisan make:migration add_plugins_to_conversations --no-interaction`: `plugins` nullable json; `Conversation` casts it to `array`.
- [ ] Run (scratch copy): `vendor/bin/phpunit tests/Feature/CoreSchemaTest.php` -> Expected: PASS.
- [ ] Deployment: migrations apply through the update wizard (`README.md:22`); all columns are new and nullable, so old code is unaffected.

## Phase 2: Ticket, MCP client, gateway

### Task 2.1: Tests first
**Files:** `tests/Feature/McpClientTest.php`, `tests/Feature/PluginGatewayTest.php`
- [ ] `McpClientTest`: `Http::fake` for a JSON reply and an `text/event-stream` reply; handshake with and without a session header; error and 401 handling.
- [ ] `PluginGatewayTest`: every row of the gateway cases above; a helper builds a user, an enabled GitHub app with the agent allowed, an active connection, a conversation with `github` on, and a ticket.
- [ ] Run: `vendor/bin/phpunit tests/Feature/McpClientTest.php tests/Feature/PluginGatewayTest.php` -> Expected: FAIL (classes and route missing).

### Task 2.2: Implementation
**Files:** `app/Plugins/PluginTicket.php`, `McpClient.php`, `GitHubTools.php`, `PluginGateway.php`, `ActionSummary.php`, `app/Http/Controllers/PluginGatewayController.php`, `config/plugins.php`, `routes/api.php`
- [ ] `PluginTicket::issue(User, Conversation, string $requestId): string` returns `base64url(json).'.'.hash_hmac('sha256', ..., config('app.key'))`; `verify(string): ?array` checks the signature with `hash_equals` and `exp`.
- [ ] `McpClient`: send `Accept: application/json, text/event-stream`; read the session id header from the `initialize` reply and send it on later calls with `MCP-Protocol-Version: 2025-06-18`; a reply may be plain JSON or `text/event-stream` (take the JSON from the `data:` lines); `notifications/initialized` returns 202 with no body; `listTools()` follows `nextCursor`; `callTool($name, $args)`; the `readonly` flag chooses the URL (`.../mcp/readonly` or `.../mcp/`).
- [ ] `PluginGateway::handle(array $rpc): ?array` implements the methods and `tools/call` rules in order; reads cut at the cap; changes create or reuse the pending row.
- [ ] Route (next to `/agent/ping`, `routes/api.php:45`): `Route::middleware(['installed', 'throttle:600,1'])->post('/plugins/gateway', [PluginGatewayController::class, 'handle']);` the controller authenticates the bearer key against the `plugin_gateway_key_hash` setting with `hash_equals`.
- [ ] Add the three settings to `config/thryve.php` (`plugin_gateway_key_hash` as a plain string that stores only a hash; the client secret with `'secret' => true`).
- [ ] Run: the two test files -> Expected: PASS.

**Phase constraints:** the gateway never returns a token, and never calls GitHub for a write.

## Phase 3: Connection (token scaffold) and the Plugins tab

### Task 3.1: Tests and API
**Files:** `tests/Feature/PluginConnectionTest.php`, `app/Http/Controllers/PluginConnectionController.php`, `routes/api.php`
- [ ] Tests: `GET /api/plugins` never shows tokens; `POST /api/plugins/github/token` saves an encrypted token and the GitHub login (`GET https://api.github.com/user` faked), rejects an invalid one with 422; disconnect deletes it; all three are 403 while viewing as; employees see only their own connection.
- [ ] Implement the controller and routes (inside `password-changed` + `policy`, with `not-viewing-as` on every route that changes a connection).
- [ ] Run: `vendor/bin/phpunit tests/Feature/PluginConnectionTest.php` -> Expected: PASS.

### Task 3.2: Plugins tab
**Files:** `resources/js/pages/Plugins.jsx`, `resources/js/app.jsx`
- [ ] Add an Account tab "Plugins" at `/account/plugins` (`app.jsx:65`). One GitHub card: status (Not connected, Connected as `@login`, Needs reconnect), a token field while the scaffold exists, Disconnect. Hidden while `user.viewing_as_by`.
- [ ] Manual check (Apache on 8082, own test account only): paste the throwaway-repo token, see "Connected as @...", disconnect.

## Phase 4: Chat wiring and approvals

### Task 4.1: Tests first
**Files:** `tests/Feature/PluginChatTest.php`, `tests/Feature/PluginActionTest.php`
- [ ] `PluginChatTest`: the toggle saves only when connected, enabled and allowed; the system message carries the ticket after the company rules; none when off, not connected, viewing as, or with `output_format`; `GET /api/conversations/{id}` shows `pending_actions` only to the owner.
- [ ] `PluginActionTest`: approve runs the change once (GitHub faked) and adds the result message; approve twice, after deny and after expiry returns 409 with no GitHub call; another employee gets 404; viewing as gets 403; a GitHub error becomes `failed` without retry; `arguments` is cleared after any decision.
- [ ] Run: both files -> Expected: FAIL.

### Task 4.2: Implementation
**Files:** `app/Ai/ChatService.php`, `app/Http/Controllers/ChatController.php`, `app/Http/Controllers/PluginActionController.php`, `routes/api.php`
- [ ] `ChatController::send`: add `'plugins' => ['nullable', 'array']`; same present/absent logic as `model_choice_id` (`ChatController.php:100-141`); validate slugs; save on the conversation. Add `GET /api/chat/plugins`. `show()` adds `plugins` and `pending_actions` (expiring stale pending rows to `expired` on read).
- [ ] `ChatService::answer`: after the personalization block (`ChatService.php:81-83`), when `$personalize && ! $format` and the conversation has `github` on and the person is connected, issue a ticket and append the instruction text.
- [ ] `PluginActionController`: `approve` and `deny` per the state machine, `not-viewing-as`, `lockForUpdate`, `Audit::log`, result message creation.
- [ ] No decoder change (Task 0.2): add a case to `PluginChatTest` that streams a reply containing `event: hermes.tool.progress` events through the existing stream mock and checks the answer is saved normally.
- [ ] Run: `PluginChatTest`, `PluginActionTest`, plus `ChatApiTest`, `ChatStreamingTest`, `MultipleChatbotsTest`, `ModelChoiceTest`, `PersonalizationTest`, `ImpersonationTest` -> Expected: PASS (chats with no plugin are byte-identical to before).

### Task 4.3: Chat UI
**Files:** `resources/js/pages/Chat.jsx`, `resources/css/chat.css`
- [ ] Load `GET /chat/plugins?agent_id=`; show a "GitHub" toggle pill beside the model picker (icon-only on phones) only when the person is connected and the app is available for that agent; send `plugins` with each message like `model_choice_id`.
- [ ] Render each `pending_actions` item as a card above the message box: what GitHub will do (the `summary`), a collapsed "Details" with the exact arguments, Approve and Deny buttons, then the outcome. Poll the conversation while a card is pending and the stream has finished; stop when none are pending.
- [ ] Follow the brand design system and check phone, tablet and desktop widths.
- [ ] Manual check (Apache 8082, stub gateway key and a real Hermes, throwaway repo): switch GitHub on, ask to list issues (read happens), ask to create an issue (card appears, nothing created yet), Approve (issue appears on GitHub, chat gets the result line), repeat and Deny (nothing created).

## Phase 5: OAuth App sign-in (replaces the token scaffold)

### Task 5.1: Tests and implementation
**Files:** `tests/Feature/PluginConnectionTest.php`, `app/Plugins/GitHubOAuth.php`, `app/Http/Controllers/PluginConnectionController.php`, `routes/api.php`, `resources/js/pages/Plugins.jsx`
- [ ] Tests (GitHub faked): `connect` redirects with `state` and `code_challenge` (S256) and stores both in the session; the callback with the right `state` exchanges the code with the verifier, stores the token and login; a wrong or missing `state` returns 400 and stores nothing; reused code is refused; disconnect also revokes best-effort; connect and callback are 403 while viewing as.
- [ ] Implement `GitHubOAuth` and the two routes; scope `repo read:org read:user`; redirect URI is `config('app.url').'/api/plugins/github/callback'`; client id and secret from Settings.
- [ ] Remove the `POST /api/plugins/github/token` route, its controller method, its test cases and the token field in `Plugins.jsx`.
- [ ] Manual check (Apache 8082 with the Task 0.4 OAuth App): Connect GitHub -> GitHub consent page -> back on `/account/plugins` as connected.

## Phase 6: Admin tab

### Task 6.1: Tests and implementation
**Files:** `tests/Feature/PluginConnectionTest.php` (admin cases), `app/Http/Controllers/PluginAdminController.php`, `routes/api.php`, `resources/js/pages/AiAgents.jsx`, `resources/js/app.jsx`
- [ ] Tests: admins read, only a super admin writes; the OAuth secret and the gateway key are never returned after saving; the gateway key is shown once; rotating invalidates the old key; tool switches never enable `delete_repository` or a tool outside the snapshot; allowed agents must be active chat agents.
- [ ] Implement the controller and routes (reads next to `/model-choices`, writes in the `role:super_admin` group, `routes/api.php:143,179`).
- [ ] Add an AI agents "Plugins" tab (`app.jsx:59-62`, `ViewOnly` pattern): enable switch, OAuth client id and secret, the exact callback URL to paste into GitHub, allowed agents, the gateway key (generate, copy, shown once) with the YAML block from the Contract, and one switch per snapshot tool with its read or change tag. New tools are off by default.

## Phase last: Regression verification and rollout

- Format (scratch copy): `vendor/bin/pint --format agent` on the changed files only.
- Focused: the five new test files, then the full suite `vendor/bin/phpunit`.
- Build: `npm run build`.
- Browser smoke test on a throwaway copy (own test accounts, fake GitHub and a stub Hermes where the real ones are not needed): connect, toggle, read, change with Approve and Deny, expired card, viewing as, phone width.

| Role | Action | Expected |
| --- | --- | --- |
| Employee | Connect, switch on, read | Answer uses their repositories |
| Employee | Ask for a change | Card appears, nothing changes until Approve |
| Employee | Deny / ignore 30 minutes | Nothing changes; expired card |
| Admin | Plugins tab | Read-only |
| Super Admin | Configure, rotate key | Works; old key stops |
| Super Admin viewing as | Chat, connect, approve | No ticket, 403 |

**Rollout (in order):** deploy code; run the update wizard for the two migrations; a Super Admin creates the GitHub OAuth App under the company organization (callback `https://<thryve address>/api/plugins/github/callback`), saves its client id and secret, enables GitHub, allows General AI Assistant, and generates the gateway key; someone with access to the VPS Hermes (`srv2114444.hstgr.cloud`, profile `general-ai-assistant`) adds the YAML block and the key to that profile (the VPS must be able to reach `https://<thryve address>/api/plugins/gateway`; Hermes picks the entry up within about a minute, no restart); the Super Admin connects their own GitHub and runs one read and one approved change on a throwaway repository before announcing it. If the organization restricts OAuth apps, an owner must approve the app first.

## Rollback

1. Switch GitHub off in the Plugins admin tab (immediate: tickets stop and the gateway refuses every call).
2. Remove the `thryve_plugins` entry from the Hermes profile config and reload.
3. Revert the code if needed (older code ignores the new tables and column). Never edit an applied migration; a forward corrective migration can drop the three tables and `conversations.plugins`.
4. Stored tokens stay encrypted until deleted. Revoke them from GitHub's authorized-apps page or by disconnecting; deleting the OAuth App at GitHub invalidates every token at once. Pending actions already expired or denied hold no arguments.

## Commit

Branch: a new branch cut from `model-choice` (it contains the chat and Hermes changes this plan builds on), for example `github-plugin`.

```
git add database/migrations app/Models/PluginApp.php app/Models/PluginConnection.php app/Models/PluginAction.php database/factories/PluginAppFactory.php database/factories/PluginConnectionFactory.php database/factories/PluginActionFactory.php app/Models/Conversation.php app/Plugins app/Http/Controllers/PluginGatewayController.php app/Http/Controllers/PluginConnectionController.php app/Http/Controllers/PluginActionController.php app/Http/Controllers/PluginAdminController.php app/Http/Controllers/ChatController.php app/Ai/ChatService.php config/plugins.php config/thryve.php resources/plugins/github-tools.json routes/api.php resources/js/pages/Plugins.jsx resources/js/pages/AiAgents.jsx resources/js/app.jsx resources/js/pages/Chat.jsx resources/css/chat.css tests/Feature/McpClientTest.php tests/Feature/PluginGatewayTest.php tests/Feature/PluginConnectionTest.php tests/Feature/PluginActionTest.php tests/Feature/PluginChatTest.php public/build
```

Message: `Let employees connect GitHub and use it in chat`, followed by the attribution line the session requires.

## Self-review

1. **Contradictions:** Out of scope excludes remembered approvals, GitHub App sign-in, per-repository selection and other apps; no phase adds them. "Token paste for the first test only" is honoured: Task 3 adds it, Task 5.1 removes its route, controller method, tests and field. No conflict found.
2. **Goal reachability:** Existing conversations have `plugins` null, so nothing changes for them. Every way to start a tool-using chat goes through `ChatController::send` and `ChatService::answer` (send, edit and regenerate reuse the saved toggle). Reads work through the gateway; changes cannot reach GitHub except through `PluginActionController::approve`. The model not returning the ticket is handled by the Phase 0 reliability gate; a wrong ticket produces the generic error, never another person's data.
3. **Bypass:** the gateway is reachable only with the gateway key; a leaked ticket works only for its own person, conversation and 30 minutes; the key and ticket together still cannot change anything without a pending-then-approved action. Approve is owner-only, viewing-as-blocked and row-locked; the pending arguments are encrypted and cleared; tool names outside the snapshot or on the blocked list are refused at the gateway and at approve time; GitHub's read-only endpoint is used for every read, so a mislabelled tool cannot write.
4. **Existence:** re-checked by read: `routes/api.php:45,53-69,143,179`, `ChatService.php:60,79-84`, `ChatController.php:90-141,310-316,395-406`, `AgentService.php:22,41-60,217-230`, `AgentController.php:159`, `Settings.php:17-18,121`, `config/thryve.php:36-52`, `Agent.php:21`, `Audit.php:17`, `Impersonation.php:19-31`, `StreamDecoder.php:49-53`, `app.jsx:36,59-65`, `README.md:22`, `phpunit.xml:11-13,26-27`, `httpd.conf:60,521`, `httpd-vhosts.conf`. New by design: `app/Plugins`, `resources/plugins`, `config/plugins.php`, the controllers, models, tables and tests. The Hermes config path is UNVERIFIED (question 1).
5. **Consistency:** the Files table matches the phases and the `git add` list; test paths are under `tests/Feature/` (`phpunit.xml:11-13`). `PluginConnectionTest` carries the connection, OAuth and admin cases, as stated in Phases 3, 5 and 6.
6. **Duplication:** one place stores each fact: tokens in `plugin_connections`, pending and finished tool use in `plugin_actions`, app switches in `plugin_apps`, OAuth credentials and the gateway key hash in Settings. The Account Plugins tab and the chat toggle both read `GET /api/plugins` data; neither stores state in the browser.
7. **Placeholders:** the only angle-bracket text is migration file dates (filled by `make:migration`), `<thryve address>` in the Hermes YAML (the real address shown by the admin tab) and `<date>` in file names. The tool snapshot's contents are defined by Task 0.5's capture, not guessed here.

Audit-checklist sections not applicable: C (live database data) and the database-role part of D, because this is a Laravel app on its own database with no RLS and the feature adds new empty tables.
