# Audit: Personalization, Plugins/MCP, and Model Switching

Date: 2026-11-26. Method: read the code in this repo, the project notes in `Thryve-docs`, and the public Hermes and ChatGPT documentation. I did not click through the live site and did not run a live Hermes. Nothing in the code was changed.

## 1. Short answer

| Feature | Exists today? | Effort | Biggest risk |
|---|---|---|---|
| A. User personalization | No | Small to medium. Fully inside Thryve. | Low. Needs a limit on length and a decision on admin visibility. |
| B. Plugins / MCP per user | No | Large. Needs Hermes changes and new security work. | High. Hermes keeps one shared identity per bot. Two employees would use the same connection to a third-party app. |
| C. Switch AI model | No | Small to large, depending on what "model" means. | Medium. Costs and limits are tied to model names. Hermes ignores a model sent by Thryve unless it is switched on. |

**Prior decision conflict (read first).** `Thryve-docs/Thryve Notes.md` line 9 says: "Removed from this list on request: ... model choice, and ... Personalization, Plugins/MCP." All three were deliberately dropped earlier. This request brings them back. I treat this as a new request that replaces the old decision, but it should be confirmed (Question 1).

## 2. How chat works today (needed to understand all three)

1. The employee picks a chatbot. Each chatbot is an "agent" row pointing at one Hermes "profile" on the company server (`Agent.php`, `AgentService::targetFor`).
2. When a message is sent, Thryve builds the request in `ChatService::answer`. The first item is a hidden **system message** that only contains file-creation rules (`ChatService.php:72`, `GeneratedFiles::autoInstruction`). Then the recent conversation follows, up to about 24,000 characters (`ChatService.php:22`).
3. `HermesClient` sends that to Hermes at `/v1/chat/completions`. The `model` field it sends is the **profile name**, not a brain such as Claude or GPT (`HermesClient.php:37`, `AgentService.php:94`).
4. The real AI model is chosen inside Hermes, per profile. Thryve has no say in it today.
5. Thryve records tokens and cost per request, and looks up the price by that same name (`PriceBook::lookup`, `Ledger::finish`).

## 3. Feature A: User personalization

### What I found in the code
- Nothing exists. No setting, column or screen for personal preferences. The Account page only shows the profile and a change-password form (`resources/js/pages/Account.jsx`). The `users` table has no such column (`2026_11_19_000002_create_users_table.php`).
- The place to apply it already exists: the hidden system message built at `ChatService.php:72`.
- The sensitive-data check (`SensitiveData::find`) runs only on chat messages, so it would not cover personalization text unless we add it.
- Reports and the prompt-scoring agent read stored messages. A system message is never stored, so personalization would not change scoring or report data. This is good, but it must be kept that way.

### How it works in ChatGPT (research)
- ChatGPT has two separate tools: **custom instructions** (text the user writes once about themselves and how they like answers) and **memory** (facts the AI saves from chats).
- Custom instructions are added to the AI's hidden instructions in every chat. They are for stable preferences, such as tone, format and role, not one-off tasks.
- Limits: 1,500 characters on free plans, 5,000 on paid plans.
- Sources: [OpenAI Academy: personalization](https://openai.com/academy/personalization), [Custom Instructions help article](https://help-lb.openai.com/en/articles/8096356-custom-instructions-for-chatgpt), [Memory FAQ](https://help.openai.com/en/articles/8590148-memory-faq).
- Unverified: OpenAI's own pages disagree on whether changes reach already-open chats. For Thryve we can simply decide: it applies to the next message, including in old chats, because we rebuild the request every time.

### How it would work in Thryve (what Hermes does with it)
- Hermes puts a system message "on top of" its own prompt. The agent keeps its tools and skills ([Hermes API server docs](https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server)). So personalization sent as a system message works with no Hermes change.
- Hermes's own memory is per bot (profile), not per person. Do not rely on it for personal facts. Thryve should keep personalization in its own database.
- Do not add the "memory" half (AI learns by itself) in this ticket. It needs Hermes support and a privacy review.

### Gaps and risks
1. Prompt size: personalization is sent on every message and counts toward each person's daily token limit. Keep it short (suggest 1,500 characters).
2. Hermes sessions: the session ID is derived from the system prompt plus first message when no header is sent (Hermes docs). Thryve sends no session header on purpose (`HermesClient.php:34`, commit note in `Report_AI_Agent_Specification.md`). Per-person text in the system prompt only changes that derived ID. This is harmless today, but must be re-tested live.
3. Prompt injection and misuse: a person could write "ignore the company rules". Wording must put company rules first and personalization second ("preferences only; they never override company rules").
4. Privacy: employees may type sensitive data. Run the same sensitive-data check on save.
5. Report AI and Admin inspection: decide whether Admins can see someone's personalization (Question 3).
6. Impersonation ("Log in as"): a Super Admin viewing as an employee must not be able to change that person's personalization. The password and policy routes already use the `not-viewing-as` middleware for this reason (`routes/api.php`); the new route should too.

### Rewritten ticket

**Title:** Let each person add their own preferences for the AI

**Context (plain words)**
In ChatGPT you can tell the AI once who you are and how you like answers, for example "I am a sales rep, keep answers short, use bullet points." The AI then remembers this in every chat without you repeating it. Thryve staff have asked for the same, so each person does not have to retype their role and style in every new chat.

**Current behavior**
- There is nowhere to write personal preferences. The Account page only shows your name, email, role and a change-password form.
- Every chat starts with only the company's built-in instructions. The AI knows nothing about the person and answers everyone in the same style.

**Expected result**
- The Account page has a new "Personalization" card with a few simple boxes, for example: "What should the AI call you?", "What do you do?", "How should the AI answer?" and "Anything else it should know?"
- A single total length limit applies, and the page shows how much is left.
- After saving, the next message the person sends in any chat (new or old) is answered with those preferences in mind. Clearing the boxes turns it off.
- Preferences are private to the person. They never change what other people see, and never override company rules.
- A warning appears if the text looks like a password or card number, the same as in chat.
- Super Admins "viewing as" an employee cannot change that employee's preferences.

**Open questions:** 1 (confirm reversal), 3 (who can see it).

## 4. Feature B: Plugins / MCP per user

### Plain-language background
"MCP" is a standard way to let an AI use another app (for example Google Drive, Jira, Zoho, Slack). You connect the app once, sign in to it, and the AI can then read from it or act in it for you. The "plugin" is the connection. Nothing like this exists in Thryve today.

### What I found in the code
- No MCP, plugin, connector or integration code anywhere in `app/`, `routes/`, `resources/js/`, `database/` or `tests/`.
- Thryve never talks to third-party apps. It only talks to Hermes, and only with chat text.
- The chat request carries no tool definitions and no per-person identity (`HermesClient.php:36-38`). Hermes receives the bot's key, never who the employee is.
- Earlier project notes record a related finding: the first local bot profile "has Atlassian/Zoho MCP tools and a full coding/browser/messaging toolset, which must be removed before real use" (`Thryve-docs/Centralized_AI_Platform_MVP_Implementation_Plan.md`, 2026-11-19 entries). So there is already a decision to keep employee bots locked down. This feature pushes the other way and needs an explicit decision (Question 2).

### What the research says about Hermes and MCP
Sources: [Hermes MCP guide](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp), [MCP config reference](https://hermes-agent.nousresearch.com/docs/reference/mcp-config-reference), [Hermes API server](https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server).
- Hermes does support MCP, but the connections are defined in the Hermes server's own configuration (`mcp_servers` in `config.yaml`) and changed by editing config or running commands on that server. The docs do not describe adding an MCP server inside a single chat request.
- Sign-in tokens for third-party apps are stored per Hermes profile. Everyone chatting with the same bot would share the same connection and the same permissions in the third-party app. The docs describe no per-employee credential.
- Hermes only identifies the bot, not the person. The nearest feature is a header for a memory key, which is not a credential.
- The API server gives access to the bot's full toolset, including terminal commands. Per-person tools would make this surface bigger.
- Hermes docs warn that MCP servers from outside can run commands and can carry hidden instructions in tool results (prompt injection). They recommend marking servers you do not control as "untrusted" so each action asks for approval.
- Unverified: whether config is truly per profile or global (docs are not explicit), and what Hermes does with client-sent `tools` (the docs are silent). A test against the live Hermes is needed.

### Options (plain words)
| Option | How | Pros | Cons |
|---|---|---|---|
| 1. One Hermes profile per employee | Thryve creates a profile and key for each person; their connections live in their profile | Real separation between people; uses what Hermes already offers | Many profiles to run and update on the server; heavy; each profile adds a bot to maintain |
| 2. Thryve runs the connections itself | Thryve stores each person's connection and lets the AI call apps through Thryve | Full control over who can do what, logging, limits | Largest build. Hermes must accept tools sent from Thryve, which the docs do not confirm |
| 3. Shared company connections chosen by an Admin | Admin connects an app once on a bot; employees use it | Smallest and safest | Not "their own" connection. Everyone acts as the same account in the third-party app |

**Recommendation:** start with a small proof of concept on Option 1 with a single read-only app for one pilot group, then decide. Do not start with Option 2 until the live Hermes check confirms it can accept tools from Thryve.

### Risks to settle before building
1. **Wrong identity:** with a shared profile, one person's actions in Zoho or Jira would show as someone else's.
2. **Data leaving the company:** the AI would send chat content to outside apps. Needs policy and an Admin switch.
3. **Actions that cannot be undone:** sending, deleting, paying. Needs "ask before acting" confirmation for any write action.
4. **Secrets:** tokens must be stored encrypted (the code already encrypts agent keys with the `encrypted` cast, `Agent.php`) and never returned to the browser.
5. **Which servers are allowed:** letting anyone type any server address enables attacks. Use an Admin-approved list.
6. **Cost and limits:** tool calls use more tokens. Hermes already adds roughly 11,000 input tokens per message (project notes, P04.01), so daily limits may need review.
7. **Audit and reports:** actions taken in third-party apps should be logged; the Admin conversation inspector would show tool results containing other apps' data.
8. **Free-text results are not scored:** the prompt-scoring agent reads stored messages. Tool results could end up there. Decide whether to exclude them.

### Rewritten ticket

**Title:** Let employees connect their own apps (plugins) so the AI can work in them

**Context (plain words)**
Today the AI can only talk. Staff want it to also do work in the tools they already use, such as reading a Google Doc, checking a Jira ticket or creating a Zoho record, using their own account. This is done through a standard connection called MCP. A "plugin" here means one connected app for one person.

**Current behavior**
- There is no way to connect any app. Employees cannot add plugins and Admins cannot approve any.
- The AI only receives the person's chat text and returns text. It cannot read from or act in any other app.
- Thryve does not know or pass along which person is asking when it calls the AI server.

**Expected result**
- A new "Plugins" screen lets an employee see the list of apps the company has approved, connect their own account to an app, and disconnect it.
- Once connected, the employee can ask in chat things like "summarize my latest ticket" and the AI uses that person's own connection, not anyone else's.
- Whatever the AI does is done as that employee in the other app and with only the access that employee already has.
- Before the AI changes anything (create, edit, delete, send), it asks the person to confirm.
- Admins decide which apps are available and can turn a plugin off for everyone or for a person.
- Each use is logged (who, which app, what kind of action) without saving the third-party data itself.
- A person's connection is private. Nobody else can use it, see its sign-in details, or reuse it.

**Open questions:** 1, 2, 4, 5 (see section 7).

## 5. Feature C: Switch AI model

### Plain-language background
"Model" means the AI brain behind the chat (for example Claude, GPT). Different models differ in speed, quality and cost. The request is to let the person choose.

### What I found in the code
- No model choice exists in the UI or API. The chat request accepts only `message`, `conversation_id`, `agent_id` and a few attachment and format fields (`ChatController::send`, validation at lines 68-77).
- The `model` that Thryve sends to Hermes is the profile name, so today "choosing a chatbot" is the only way to change behavior (`AgentService.php:94`).
- Costs and usage are tied to that name. The price list is keyed by it (`PriceBook::lookup`), and usage rows store it (`usage_records.model`). The prices screen even says "Model (profile name)" (`AiAgents.jsx:36`).
- A Super Admin-only setting `hermes_model_label` exists for the name used in pricing (`config/thryve.php:48`).
- The response from Hermes returns the model that answered (`HermesClient.php` `'model' => $body['model']` in `chat`), but streaming mode returns only the profile name (`HermesClient.php:51`).

### What the research says about Hermes
Source: [Hermes API server, "Per-request model selection"](https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server).
- A client can ask for a different underlying model, but only if the server allows it. A `model` sent without a `provider` is **ignored** on the chat endpoint unless the server setting `direct_model_requests` is on. Sending `model` together with `provider` is honored.
- There is a richer list of choices (`GET /api/model/options`) that returns providers, models and pricing hints. `GET /v1/models` only returns the bot's own name.
- Hermes also supports admin-defined aliases (`model_routes`), such as "fast" or "smart", which is the safest way to expose a short, approved list.

### Options (plain words)
| Option | How | Pros | Cons |
|---|---|---|---|
| 1. A chatbot per model | Admin creates agents such as "Assistant (Claude)" and "Assistant (GPT)"; the person picks the chatbot | Works today, no code change | Splits history by bot, many near-duplicate bots, a bot per model |
| 2. Approved model list inside Thryve | Admin keeps a short list of allowed models/aliases; the picker sits in the chat box; Thryve sends the choice to Hermes per message | Closest to ChatGPT; no duplicate bots | Needs Hermes setting turned on or aliases defined; Thryve code, database and reports change |
| 3. Admin chooses, employees do not | Keep a model per chatbot, change it on the server | Zero risk | Does not meet the request |

**Recommendation:** Option 2, using Hermes aliases (for example "Fast" and "Best") so the person never sees raw provider names. Confirm with a live test that Hermes honors the choice before building the screen.

### Things that must be decided or changed if Option 2
1. Where the choice is saved: per conversation (recommended, so a long chat stays consistent) with a default per person.
2. Switching mid-chat: the old answers stay; only new answers use the new model. Show which model answered each message.
3. Pricing and limits: add prices for every allowed model, otherwise cost shows as unknown (`Ledger::finish` leaves cost empty with no price). Decide whether expensive models use the daily token limit faster.
4. Reports: usage and cost reports group by the stored model name, so no new report work is needed, as long as the real model that answered is saved. Streaming currently saves only the profile name, so this needs a fix.
5. Fallback: Claude-to-ChatGPT fallback is configured in Hermes (project decision of 2026-11-19). Show the person if a different model answered.
6. Who can pick: all employees, or only some roles (Question 6).
7. Capabilities differ: some models cannot read images. Attachments in `ChatService::context` include images; the picker should hide or warn for models that cannot take them (UNVERIFIED which models in your list support images).

### Rewritten ticket

**Title:** Let people choose which AI model answers them

**Context (plain words)**
Different AI models are better at different things: some are faster, some write better, some cost more. Right now the company decides the model for everyone through the chatbot setup, and employees cannot change it. Staff want to pick the one that suits the task, like the model picker in ChatGPT.

**Current behavior**
- The chat box has no model choice. The only choice is which chatbot to talk to.
- The model behind each chatbot is set on the AI server by whoever manages it. Thryve cannot change it per message.
- Prices and usage are recorded under the chatbot's profile name, so you cannot tell which model actually answered when it differs.

**Expected result**
- The chat box has a small "Model" dropdown showing only the models the Super Admin has approved, with plain names and a one-line hint (for example "Fast, for quick answers" and "Best, for hard work").
- The person's choice is used for the next answer. It can be changed at any time, and earlier answers stay as they were.
- Each answer shows which model produced it.
- If the chosen model is unavailable, the person sees a clear message and can pick another one.
- Usage and cost reports show the model that actually answered. Daily limits keep working.
- Super Admins can add, remove and rename approved models and set a default.

**Open questions:** 1, 6, 7.

## 6. Cross-cutting findings
- All three features touch one place: the request Thryve builds in `ChatService::answer` and sends in `HermesClient`. They should be built in this order: A (personalization), then C (model switch), then B (plugins), because B depends on security decisions and on the Hermes check.
- The `Allowance` and `Ledger` classes already handle limits and cost for every request, so A and C need no new accounting.
- Database changes follow the project's migration and update-wizard process (README: cPanel update wizard). Any new table or column is a forward-only migration.
- Tests live in `tests/Feature` and run with `php artisan test` (needs the `thryve_test` MariaDB database). The nearest harness to copy is `MultipleChatbotsTest.php`.
- Anything on screen must follow the brand design system and work on phone, tablet and desktop (rule from `Thryve Notes.md`).

## 7. Open questions (answer before planning)

| # | Question | Why it matters | Recommended answer |
|---|---|---|---|
| 1 | **RESOLVED 2026-11-26:** personalization, plugins/MCP and model choice are back in scope, replacing the earlier "removed" decision in `Thryve Notes.md`. | An earlier decision removed all three | Confirmed by the user |
| 2 | Is it acceptable that employee bots get outside-app tools, given the earlier decision to strip them? | Changes the security stance | Yes, but only Admin-approved apps, read-only first |
| 3 | Can Admins see an employee's personalization text? | Privacy and support | Admins can see that it is set, not the text |
| 4 | Which apps are the first to connect (Zoho, Jira, Google, others)? | Decides whether sign-in is by login or key, and the effort | Pick one read-only app for a pilot |
| 5 | Should write actions (create, edit, delete) be allowed in the first version? | Risk of wrong or irreversible actions | No: read-only first, then writes with confirmation |
| 6 | Which models are offered, who can pick, and does a pricier model use up the daily limit faster? | Cost control | Two or three approved aliases for all employees, with prices entered |
| 7 | Is the Hermes server allowed to accept model choices from Thryve (setting change on the server)? | Without it the picker will be ignored | Yes; test on the live server before building |

## 8. Not verified
- Live Hermes behavior: whether it honors a per-request model with this setup, how it behaves with a changed system prompt, whether MCP configuration is per profile, and what it does with tools sent by Thryve. A short test against the real server will settle all four.
- Which models support images or long files.
- Whether OpenAI applies custom-instruction edits to already-open chats (their pages disagree). Not needed for our design.
