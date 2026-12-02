# Audit: GitHub plugin (per-person connection, read and write)

Date: 2026-11-27. Method: live tests against the local Hermes (one token-spending, the rest read-only), a read of the official Claude, ChatGPT, Hermes, MCP, GitHub and Google pages, and a read of the Thryve code on branch `model-choice`. Nothing in the code was changed. No GitHub or Google account was connected. This replaces the earlier Google Drive audit; its findings are kept in the appendix because they are why GitHub is the better pilot.

## 1. Short answer

A GitHub plugin that works like the Claude and ChatGPT ones is possible, and GitHub is an easier first app than Google Drive: its official remote server already has read and write tools, and its sign-in needs no company-wide Google account or verification process. The one blocker is on the Hermes side: Hermes ignores tools that Thryve sends with a request, so Thryve cannot hand Hermes a person's GitHub tools. The workable design is a small GitHub gateway inside Thryve that Hermes calls. Each person's own GitHub login stays in Thryve. Two links still need a test (section 6).

Goal as I understand it: an employee clicks Connect, signs in to their own GitHub account once, and can then ask the AI in chat to work in their repositories (search, read, and make changes such as issues, comments, branches and file edits). Anything that changes data asks for approval first, as in Claude and ChatGPT. Every action runs as that employee. No extra features.

## 2. How Claude and ChatGPT do it (the target)

Same pattern in both, from their official pages:
1. An admin adds or approves the connector once.
2. Each person connects with their own account (OAuth 2.1, PKCE, consent screen).
3. The vendor stores and refreshes that person's token and sends it to the app as a bearer token on each call, so the app knows who is acting.
4. The person turns connectors on or off per chat, and individual tools can be blocked or switched off by admins.
5. Tools that can change data ask for confirmation (ChatGPT treats any tool without a read-only hint as a write; the choice can be remembered per conversation).
6. The vendor's servers make the calls, not the person's device.

## 3. Findings: Hermes (live tests on the local server, 2026-11-27)

1. **Client-sent tools are ignored.** A fake `get_weather` tool sent to `/v1/chat/completions` (Anthropic Haiku via `provider` + `model`) produced no tool call. Hermes answered with its own web search and reported 43,561 input tokens. The same tool through `/v1/responses` was also ignored; the reply listed Hermes's own `tool_search` and `web_search` calls. So Thryve cannot give Hermes per-person tools in a request.
2. **Tools run on the Hermes server.** `GET /v1/capabilities` reports `tool_execution: "server"` and `admin_config_rw: false`: Hermes decides which tools exist, and there is no API to add or change them.
3. **Hermes already has its own tools** (web search ran without being asked). This is separate from plugins. An earlier project note said the full Hermes toolset should be removed before real use.
4. **Approvals exist on Hermes's side.** The capabilities list `run_approval_response` and `approval_events` as true (a `/v1/runs` flow). Thryve uses chat completions, which has no approval step.
5. **MCP is configured per profile on the server.** From the docs: `mcp_servers` in `config.yaml` (HTTP `url` + `headers`, or OAuth), one login per server per profile, no per-employee credentials, no per-request MCP servers. `identity_header` sends the profile name, not a person. I could not read the local `~/.hermes` folder (not on this machine's user profile), so which tools your bots already have is UNVERIFIED.
6. **Not testable without changing Hermes:** whether Hermes calls a remote HTTP MCP server with a static header correctly, and what it forwards per request. Both need a test MCP server added to a Hermes profile (section 6).

## 4. Findings: GitHub

1. **Official remote MCP server:** `https://api.githubcopilot.com/mcp/`. Not available for GitHub Enterprise Server; GitHub Enterprise Cloud works through its own address.
2. **Built-in controls that match what we need** (from GitHub's `remote-server.md`, read in full):
   - Read-only mode: header `X-MCP-Readonly`, or the path suffix `/readonly`.
   - Toolsets: header `X-MCP-Toolsets`, or the path `/x/{toolset}`. The default set is context, repos, issues, pull_requests and users. Others include actions, gists, git, labels, notifications, orgs, projects, discussions and security toolsets.
   - Single tools: header `X-MCP-Tools` with exact names. An invalid name stops the server from starting.
3. **Tools** (summary only, names not checked against the full reference): reads such as `get_file_contents`, `list_commits`, `search_code`, `issue_read`, `pull_request_read`; writes such as `create_or_update_file`, `push_files`, `create_branch`, `issue_write`, `update_pull_request`, `create_repository`, `fork_repository`; destructive ones such as `delete_file`, `merge_pull_request` and `delete_repository`. Whether tools carry `readOnlyHint` and `destructiveHint` is not stated in the pages I read.
4. **Authentication is the open point.** The docs show two ways in: one-click OAuth for specific hosts (VS Code and the listed clients), and a personal access token sent as `Authorization: Bearer <token>`. The README says each host "needs to configure a GitHub App or OAuth App" for OAuth. **The pages do not say whether the remote server accepts a token produced by Thryve's own OAuth App or GitHub App.** A community report suggests a custom OAuth app can work with Claude Desktop, but it is unconfirmed. A personal access token is documented and works.
5. **Direct API alternative:** Thryve's gateway can call GitHub's REST API itself with the person's token, so it does not depend on the answer to item 4. It is more code per tool.
6. **Per-person sign-in options** (from GitHub's OAuth pages, partly summarised):
   - **OAuth App:** standard web flow with PKCE (S256) and `state`. The `repo` scope gives read and write on public and private repos. Tokens do not expire unless the app opts in (8-hour access, 6-month refresh). A user can revoke at any time. No per-repository choice.
   - **GitHub App** (GitHub's own recommendation): fine-grained permissions, the person can choose repositories, access tokens last 8 hours with a refresh token valid 6 months. Tokens only reach what both the app and the person can reach.
   - **Personal access token pasted by each person:** works today with the server, but is not how Claude or ChatGPT connect. Fine for a first test.
7. **Organizations:** if an organization has OAuth app access restrictions (on by default for new orgs), its owner must approve the app before people can use it on that org's private repos. That owner approval is the "admin approves" step. The pages I read do not say whether GitHub reviews apps before arbitrary users can authorize them.
8. **Rate limits:** user-token limits apply; numbers not found.
9. **No Google-style approval process was found** for GitHub OAuth or GitHub Apps in the pages read (they do not cover it either way).

## 5. Findings: Thryve code

1. **Nothing for plugins exists.** No OAuth, MCP or tool-calling code in `app`, `routes`, `config` or `resources/js`. `composer.json` has no OAuth, GitHub or MCP package. Laravel's HTTP client is enough for the OAuth flow and for talking to GitHub, so no new dependency is needed.
2. **Token storage pattern exists:** `Agent` uses the `encrypted` cast for keys (`app/Models/Agent.php:21`). The same approach fits a table of per-person tokens, never returned to the browser.
3. **Chat does not store tool activity.** `messages` only has user and assistant text (`database/migrations/2026_11_19_000012_create_chat_tables.php`). A small record per tool use (who, which tool, read or write, result status, no repository content) is needed for audit and for showing "looked up an issue" in chat.
4. **The chat stream is long-running by design** (`ChatController.php:319-333`), with no PHP time limit by default. With a gateway, Hermes calls back into Thryve while the chat stream request is still open, so at least two PHP workers must run at once. Production Apache or PHP-FPM is fine; the PHP built-in server on Windows is single-threaded and would hang, so local testing needs Apache (XAMPP).
5. **Confirmation cannot wait inside a Hermes tool call.** Hermes waits for the tool result and the person's click may take minutes. The reliable pattern is propose-then-confirm: the gateway's write tools return "awaiting your approval" and do nothing, chat shows an Approve or Deny card, and Thryve performs the action itself once approved. How Hermes's own approval and elicitation flows would surface in Thryve's chat is UNVERIFIED.
6. **Identity needs a ticket.** Hermes cannot tell the gateway which employee is asking. A short-lived, single-person ticket created by Thryve for each message, placed in the hidden system message (like the personalization text) and echoed by the model on each tool call, identifies the person. A person only ever sees their own ticket. It is not tamper-proof against the model itself, so its lifetime should be short.
7. **Existing guards to reuse:** the `not-viewing-as` middleware and the "skip while viewing as" rule from personalization (a Super Admin must never use an employee's GitHub). `Audit::log` for audit entries. The Allowance and Ledger need no change, but repository content adds tokens, so read results need a size cap, as attachments already have.
8. **Reports and scoring are unaffected** because tool results are not stored as messages. Assistant answers that quote repository content are visible to admins in the conversation inspector, like any answer; the usage policy should say so.

## 6. Options

| Option | Idea | Problem |
|---|---|---|
| A. Thryve GitHub gateway that Hermes calls (recommended) | Thryve hosts one MCP endpoint. Hermes is configured once with that one server. Thryve holds each person's GitHub login and passes it on to GitHub, either through GitHub's own MCP server or the REST API. Read-only calls use GitHub's read-only mode; writes use propose-then-confirm. | Needs the test below. The ticket is a workaround for Hermes not knowing the user. |
| B. Thryve calls Anthropic's API directly with its MCP connector | Closest to how Claude works: a per-request token and no tool loop to build. | Bypasses Hermes (models, fallback, persona, the model picker), needs a new Anthropic key, supports only Claude models, has no built-in approval step. |
| C. One Hermes profile per employee with Hermes's own GitHub login | Matches Hermes's documented multi-user model. | No API to create profiles or connections, sign-in is by command line, heavy to run. Not realistic. |

**Tests still needed for A (need your OK):**
1. **Hermes link:** add one tiny test MCP server (a stub with fake tools, no GitHub) to a Hermes profile. Check that Hermes calls it, that the model passes a ticket argument reliably, and what Hermes forwards. This changes a Hermes config file on the machine that runs Hermes, so I will not do it without your go-ahead.
2. **GitHub token acceptance:** check that GitHub's remote server accepts the token type we plan to use. A personal access token is documented; a token from our own OAuth App is not. If it is refused, the gateway uses the REST API instead.

**Test accounts and data:** use a personal GitHub account and a throwaway repository only. For the first test a fine-grained personal access token limited to that one repository (with a short expiry) is the least risky way in.

## 7. Open questions (answer before planning)

| # | Question | Why it matters | Recommended answer |
|---|---|---|---|
| 1 | How should people connect GitHub: OAuth App, GitHub App, or a pasted personal access token? | Sets the sign-in flow and token handling. | Use a pasted token only for the first test. For the real flow, an OAuth App (simplest, same pattern as Claude and ChatGPT). A GitHub App can follow if you want per-repository choice. |
| 2 | Which actions count as "full access"? | Decides which tools are switched on and which are blocked. | Everything in the default toolsets (repos, issues, pull requests, users), every change asking first. Leave out deleting a repository, which cannot be undone. |
| 3 | Should merging a pull request and deleting a file be allowed (with approval)? | They change shared work and are hard to reverse. | Allow both, each asking first. |
| 4 | Should every change ask for approval, like Claude and ChatGPT? | Sets the approval flow. | Yes, ask every time in version 1. Remembering a choice per conversation can come later. |
| 5 | OK to add a test stub MCP server to your local Hermes profile? | The one unverified link in option A. | Yes, local only, removed afterwards. |
| 6 | OK to use XAMPP Apache instead of `php artisan serve` for local testing of this feature? | The gateway design needs two PHP workers at once. | Yes. |
| 7 | Which Hermes agents get GitHub (General AI Assistant, CognitiveOS, Test Bot)? Each needs the gateway entry in its own profile. | Operational setup, one file edit per profile. | Start with General AI Assistant only. |
| 8 | Which GitHub organization or account will staff use? | If it has OAuth app restrictions, an owner must approve the app. | Needed for rollout, not for the first test. |

## 8. Not verified

- Whether Hermes calls a remote HTTP MCP server correctly and what it forwards (section 6).
- Whether the model reliably passes a ticket on every call.
- Whether GitHub's remote server accepts a token from our own OAuth App or GitHub App.
- The exact tool names and whether they carry read-only and destructive hints (only a summary was read).
- Whether Hermes's own approval or elicitation flows could replace propose-then-confirm.
- Which tools your Hermes bots already have connected (the config folder is not on this machine).
- Rate limits for user tokens, and whether GitHub reviews public apps.
- Anything about a real GitHub account: no sign-in was attempted.

## Appendix: why Google Drive was set aside

- Google's official Drive MCP server (`https://drivemcp.googleapis.com/mcp/v1`, Streamable HTTP) has only 8 tools: search, read, download, metadata, permissions, recent files, create and copy. It has no edit, rename, move or trash, and its scopes are only read-only and `drive.file`. Its page status is unclear (Developer Preview on one page, generally available on others).
- The full `drive` scope is restricted data. An app only for people inside one Google Workspace organization can be set to Internal and skip verification. An outside app on a server needs about 6 weeks of verification and a yearly paid security assessment, and unverified apps are capped at 100 users. Testing-mode refresh tokens expire after 7 days.
- Full Drive access would therefore have needed the Drive REST API directly, a Google Workspace organization, and more setup, for no benefit over GitHub as a first app. The gateway design above would work for Drive too if it is chosen later.
