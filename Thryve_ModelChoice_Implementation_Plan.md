# Model Choice (people pick which AI model answers) Implementation Plan

**Goal:** In the chat box a person can pick from the AI models the Super Admin has approved, the next answers use that model, each answer shows which model was used, and usage and cost reports record that model.
**Root cause:** Thryve sends only the Hermes profile name as `model` (`app/Ai/AgentService.php:94`, `app/Ai/HermesClient.php:37,203`), and the ledger, price list and reports are all keyed by that same string (`app/Ai/ChatService.php:104`, `app/Ai/PriceBook.php:12-16`). There is no per-request model, no list of approved models and no record of the model used (the streaming result just repeats the profile name, `HermesClient.php:51`).
**Approach:** Add an admin-approved `model_choices` table filled from Hermes's live model list, store the pick on the conversation, send `provider` + exact `model` to Hermes for that conversation's requests, and record the model used on the message and the usage row. Without a pick, everything behaves exactly as today.
**Tech stack:** Laravel on PHP 8.3 (`CLAUDE.md`), PHPUnit on MariaDB `thryve_test` (`phpunit.xml:26-27`), React 19 + Vite 8 + Tailwind 4 (`package.json`).
**Source:** User request in chat (audit feature C, `Thryve_Personalization_Plugins_Model_Audit.md` section 5), then the design chosen in chat on 2026-11-26/27. Expected result: "a small Model dropdown showing only approved models ... each answer shows which model produced it ... usage and cost reports show the model that actually answered ... Super Admins can add, remove and rename approved models and set a default." Design decisions confirmed by the user: models are detected live from Hermes and shown only to the Super Admin; the Super Admin chooses which detected models employees may use; exact provider/model names; one company-wide list for v1.

## Open questions (resolve before implementing)

| # | Question | Why it matters | Recommended answer |
| --- | --- | --- | --- |
| 1 | Do pricier models use the daily token limit faster? | `Allowance` counts tokens, not money (`app/Ai/Ledger.php:18`). | No: tokens count the same for every model in v1. Cost still shows per model in reports. |
| 2 | One price per model name, even if two providers offer it? | `PriceBook` is keyed by model name only (`app/Ai/PriceBook.php:12-16`). | Yes for v1: the price is per exact model name. Offer a given model name through one provider only. |
| 3 | Models billed by subscription (for example the ChatGPT or Codex provider, currently the default) have no per-token price. May the admin enter a price of 0? | A price is required before a model can be enabled; `PriceController` already allows 0 (`app/Http/Controllers/PriceController.php:30-31`). | Yes: allow 0.0000 so subscription models can be enabled and show cost 0. |
| 4 | Is the production Hermes the same as the local one I checked? | Phase 0 ran against the local Hermes only. | Repeat the Phase 0 checks on production (read the catalog, one `provider` + `model` call) before deploying. |
| 5 | **New from Phase 0:** Hermes echoes the requested model name in `response.model`, even for the baseline profile call (it returned `thryve-bot`). So Thryve cannot see if Hermes silently fell back to another model. Accept that "shows which model answered" means "which model was asked for"? | The plan promised to show the model that really answered and to record it for cost. | Yes for v1: record and show the requested model. Ask the Hermes side whether it can report the real model (header or field) before promising more. |

---

## Live database/system validation: 2026-11-26

Read-only GET requests against the local Hermes at `http://127.0.0.1:8642` using the key from `.env` (never printed). No tokens spent, no data changed.

- `GET {profile url}/v1/models` with the key → 200, `application/json`, 170 bytes, top-level fields `data`, `object` (this is the check `HermesClient::probe` already uses, `HermesClient.php:128`).
- `GET {profile url}/api/model/options` with the key → **200**, `application/json`, 37,775 bytes, top-level fields `model`, `provider`, `providers`. The same path at the server root (without `/p/<profile>`) → 401, and `/v1/models` at the root → 401. So the options call must use the agent's profile address (`Agent::url()`, `app/Models/Agent.php:68`) and its key.
- `providers` has 51 entries. Each entry has the fields `authenticated`, `capabilities`, `featured_models`, `free_tier`, `is_current`, `is_user_defined`, `models`, `name`, `pricing`, `slug`, `source`, `total_models`, `unavailable_models`.
- Only 4 providers are `authenticated: true`: `nous` (69 models), `anthropic` (14), `openai-codex` (17, the current one) and `custom:ollama` (1). The other 47 have 0 models. So the usable list is "authenticated providers' models".
- Models are plain strings, for example anthropic `claude-opus-5-5`, `claude-sonnet-5`, `claude-haiku-4-5-20251001`; openai-codex `gpt-5.6-terra`; ollama `qwen3.5:4b`; nous `anthropic/claude-fable-5.2` (provider-prefixed names). The current default reported is `gpt-5.6-terra` on provider `openai-codex`.
- `capabilities` per model holds only `fast` and `reasoning` (nous also `can_disable_reasoning`). **There is no image/vision flag**, so image support cannot be detected; the admin must set it.
- `pricing` is filled only for `nous` (strings such as `$6.40`); it is empty for anthropic, openai-codex and ollama. **Detected prices cannot be relied on**; the admin enters prices in the existing price list.
- The response contained no key-like text (pattern check for `sk-...` and `api_key` values).
- **Phase 0 result (local Hermes, 2026-11-27; four tiny requests, "Reply with the single word OK", model `claude-haiku-4-5-20251001`, provider `anthropic`):**
  - With `provider` + `model` (non-stream): 200, answer "OK", `usage` 13,954 input / 4 output.
  - With `model` only (no provider): 200, answer "OK", `usage` 11,272 / 5, **identical to the baseline** (below). So a model without a provider is ignored (matches Hermes's docs); `provider` + `model` changes the request's token counts, so it is honored.
  - Baseline, model = profile name `thryve-bot` (what Thryve sends today): 200, `usage` 11,272 / 5.
  - Streaming with `provider` + `model`: 200, `text/event-stream`, 4 events, usage chunk 13,954 / 4 (same as the non-stream call, so the same model answered). Every chunk carries a `model` field.
  - **`response.model` is an echo of the requested string in every case** (even `thryve-bot`). It cannot reveal which model really answered or a fallback.
  - Each call carries about 11,000 to 14,000 input tokens of Hermes's own prompt, as the audit's project notes said (P04.01).
- UNVERIFIED: production Hermes (Open question 4); whether a response header or field reports the real model (Open question 5); behavior when the requested model fails and Hermes falls back.

## Audit findings

1. **Where the model name is decided.** `AgentService::targetFor` builds `model = profile` (`AgentService.php:94`). `HermesClient::chat` posts `'model' => $model` (`HermesClient.php:203`) and `stream` posts `'model' => $target['model']` (`HermesClient.php:37`). Neither sends `provider`.
2. **Ledger model is the requested name, set before the call.** `ChatService::answer` passes `$target['model'] ?? Settings::get('hermes_model_label')` into `AgentRunner::run` (`ChatService.php:104`), which calls `Ledger::begin(... $model ...)` and later `finish`, pricing by `$r->model` (`Ledger.php:51`). `AgentRunner::run` never looks at the answer's model (`app/Ai/AgentRunner.php:44`).
3. **The model used is never recorded.** Non-stream `chat` returns `'model' => $body['model'] ?? null` (`HermesClient.php:271`) but nothing stores it. Stream returns `'model' => $target['model']` (`HermesClient.php:51`) and `StreamDecoder` never reads `model` from chunks (`app/Ai/StreamDecoder.php:56-75`).
4. **Messages.** Assistant messages are created in four places (`ChatService.php:111,123,140`) plus `GeneratedFiles::save` (`app/Ai/GeneratedFiles.php:215`). `Message` has `$guarded = []` (`app/Models/Message.php`) so a new column is writable.
5. **Conversations.** A conversation already carries an agent (`ChatController::pickAgent`, `ChatController.php:178-194`); agents cannot change mid-conversation (`accessProblem`, `:197`). `summary()` and `message()` build the API shapes (`ChatController.php:375,381`) and are the only places the chat UI reads from.
6. **Prices.** Append-only `price_entries`, `kind='agent'`, `model` up to 100 characters (`database/migrations/2026_11_19_000011_create_provider_tables.php:37-47`); the add route accepts `[A-Za-z0-9._:/-]` names (`PriceController.php:29`), which covers every name seen above (`qwen3.5:4b`, `anthropic/claude-fable-5.2`). Admins read prices, only a Super Admin adds (`routes/api.php:142,178`). The Prices screen text says prices match "the agent's profile name" (`resources/js/pages/AiAgents.jsx:33,36`); this copy must change.
7. **Existing access pattern.** Chatbot access is per agent via `Agent::availableTo/canUse` (`Agent.php:84-98`). Model access in v1 is company-wide, so no per-person table is needed.
8. **Pre-existing model setting.** `hermes_model_label` (`config/thryve.php:48`) is only the fallback name when no agent exists; unchanged.
9. **Transfer.** `ChatTransfer` exports an explicit field list per message (`app/Support/ChatTransfer.php:56-60`), so a new `messages.model` column neither breaks nor travels with a transfer. Imported messages will have a null model: accepted.
10. **Other consumers of `usage_records.model`.** `ReportExporter` lists it (`app/Reports/ReportExporter.php:21`). `ConversationAnalyzer` is the background analysis path and does not use `ChatService`; it is unchanged.
11. **Prior decisions.** `Thryve Notes.md` line 9 (in `Thryve-docs`, outside this repo) removed model choice; reversed by the user on 2026-11-26 (audit open question 1). Project decision 2026-11-19: the Claude-to-ChatGPT fallback is configured in Hermes, so a different model can answer than the one asked for; Phase 0 showed Hermes does not report which model really answered, so the plan records and shows the requested model (Open question 5).
12. **Authorization.** Employee routes sit in the `password-changed` + `policy` group (`routes/api.php:65`). Model admin reads go in the `role:admin,super_admin` group (as prices, `:142`), writes in `role:super_admin` (as `:178`). No database roles exist (Laravel app), so route middleware plus controller checks are the boundary.
13. **Tooling.** Tests run with `vendor/bin/phpunit` (the repo's `vendor/` is production-only: dev tools are not installed; use a scratch copy as done for Personalization). Nearest harness: `tests/Feature/MultipleChatbotsTest.php` (agent helper `:38-42`, `Http::fake`, `Http::assertSent`) and `tests/Feature/TokenAccountingTest.php`/`UsageAndPricesTest.php` for ledger and price checks. Front end: `npm run build`; the project commits `public/build` (memory: pushes include builds).

---

## Scope and constraints

### In scope
- `model_choices` table (approved models), `conversations.model_choice_id`, `messages.model`.
- `ModelCatalog` service: live fetch from the agent's Hermes (`/api/model/options`), 60-second cache, normalized list of authenticated providers' models. Never exposed raw to the browser.
- Admin API and "Models" tab (Super Admin edits, Admin views): detected vs approved, label, hint, image flag, enable (needs a price), default.
- Employee list endpoint and a "Model" dropdown in the chat box; model label on each answer.
- Sending `provider` + `model` to Hermes for conversations with a pick; recording the model used on the message and usage row.
- Image warning: a model without the image flag cannot be used in a conversation that has image attachments.
- Prices tab copy update.

### Out of scope: do not change
- Per-person or per-role model access, model-based daily limits, automatic fallback logic (Hermes owns fallback), Hermes configuration, the report/analysis agent path, `Allowance`, `PriceBook`, `PriceController` behavior, chat transfer, the Personalization feature.
- Detected prices (`pricing` in the options response) are not used.

### Non-negotiable safety constraints
- The browser never receives the Hermes address, key, provider catalog or any provider other than the approved models. Employees see only label, hint, exact model name, image flag and default flag.
- A model can only be approved if it is in the live detected list for the default chat agent when approving, and can only be enabled when a price is in force for its exact model name.
- Every pick is validated on the server (enabled choice, person may use the conversation); the dropdown is not a security boundary.
- Changes by a Super Admin are audit-logged (no secrets in metadata).
- Forward-only migrations; all new columns nullable so old code and old rows keep working.
- Without a pick (`model_choice_id` null) the Hermes request, the ledger model and cost are byte-identical to today.

### Contract

**Tables**
- `model_choices`: `id`, `provider` (string 64), `model` (string 100), `label` (string 100), `hint` (string 200, null), `supports_images` (bool, default false), `is_enabled` (bool, default false), `is_default` (bool, default false), `created_by` (users, nullable), timestamps. Unique `(provider, model)`.
- `conversations.model_choice_id`: nullable foreign key to `model_choices`, `nullOnDelete`.
- `messages.model`: nullable string 100: the model asked for, set only for answers that used a pick.

**Hermes request with a pick:** same URL (`Agent::url()`), body `model` = exact model string, `provider` = provider slug, `messages`, `stream` as today. Without a pick, no `provider` key and `model` = profile as today.

**`GET /api/model-choices`** (admin and super admin) → `{ agent: {id, name}, choices: [saved rows with price_in_force: bool and available: bool|null], detected: [{provider, provider_name, model, approved: bool}], live: bool }`. `live` is false when Hermes could not be reached (then `detected` is empty and `available` is null).
**`POST /api/model-choices`** (super admin): `{ provider, model, label, hint?, supports_images? }`. Rules: provider and model must appear in the current detected list (else 422 `model_not_detected`); unique pair (422); created disabled.
**`PATCH /api/model-choices/{id}`** (super admin): `{ label?, hint?, supports_images?, is_enabled?, is_default? }`. Enabling needs a price in force for the exact model (else 422 `price_missing`). Making one default clears the previous default in the same transaction; a disabled model cannot be default. There is no delete: disable instead.
**`GET /api/chat/models?agent_id=`** (any signed-in person who may use that agent): `{ models: [{id, label, hint, model, supports_images, is_default}], live: bool }`: enabled choices that the agent's Hermes currently lists. `live` false returns `models: []`.
**`POST /api/chat`** accepts optional `model_choice_id` (integer or null). When the key is present: null clears the pick; a number must be an enabled choice (else 422 `model_not_available`). The pick is saved on the conversation (new or existing) before answering. Regenerate and edit reuse the saved pick. If the conversation has any image attachment and the choice has `supports_images` false → 422 `model_no_images`.
**Conversation summary** gains `model_choice_id`. **Message** gains `model` (the model asked for, stored only when a pick was used) and `model_label` (the approved label, or the exact model name if that choice was later removed); both null when no pick was used. Because Hermes echoes the request, this is the model requested, not a verified answerer (Open question 5).

| Case | Actor | Input | Required outcome |
| --- | --- | --- | --- |
| Detect | Super Admin | open Models tab, Hermes reachable | detected list = authenticated providers' models, approved ones flagged |
| Detect, Hermes down | Super Admin | same, unreachable | 200 with `live: false`, no 500 |
| Approve | Super Admin | detected model + label | row created disabled |
| Approve typo | Super Admin | model not in detected list | 422 `model_not_detected` |
| Enable without price | Super Admin | enable unpriced model | 422 `price_missing` |
| Enable with price | Super Admin | after adding a price | enabled |
| Subscription model | Super Admin | price 0.0000 added, then enable | enabled; cost 0 |
| Default | Super Admin | set default on a second model | first loses default |
| Read-only admin | Admin | GET list, then POST/PATCH | GET 200; writes 403 |
| Employee write | Employee | POST/PATCH `/api/model-choices` | 403 |
| Employee list | Employee | `GET /api/chat/models` | only enabled and live-available choices, no provider or address |
| Pick and send | Employee | `model_choice_id` | Hermes request carries `provider` + exact `model`; conversation saves the pick; answer message has `model` |
| No pick | Employee | no key | request identical to today (no `provider`); message `model` null |
| Switch mid-chat | Employee | different id on the next send | earlier answers keep their model; new answer uses the new one |
| Regenerate / edit | Employee | after a pick | request uses the saved pick |
| Disabled pick | Employee | choice disabled after saving it | next send uses the agent default and the answer shows no model note (no pick was used) |
| Model gone from Hermes | Employee | catalog fetched, model absent | override dropped, agent default answers |
| Image + no-image model | Employee | image in conversation | 422 `model_no_images` |
| Usage row | Employee | pick used | `usage_records.model` = the requested exact model (the price key); cost uses that model's price |
| Model without provider | Employee | pick used | the request always carries `provider` (a model alone is ignored by Hermes) |
| Streaming | Employee | stream with pick | stream payload carries `provider` and the exact model; the message stores the requested model |
| Other person's chat | Employee B | A's conversation id | not found, as today |
| Viewing as | Super Admin viewing as employee | pick and send | works as the employee, charged to them |
| Signed out | Anonymous | any new route | 401 |

## Files

| File | Change | Responsibility |
| --- | --- | --- |
| `database/migrations/<date>_create_model_choices_table.php` | Create | New table |
| `database/migrations/<date>_add_model_choice_to_conversations_and_messages.php` | Create | `conversations.model_choice_id`, `messages.model` |
| `app/Models/ModelChoice.php` | Create | Model, enabled scope |
| `database/factories/ModelChoiceFactory.php` | Create | Test factory |
| `app/Ai/ModelCatalog.php` | Create | Live fetch, cache, normalize, availability |
| `app/Ai/HermesClient.php` | Modify | `modelOptions()`; add `provider` to chat/stream |
| `app/Ai/ChatService.php` | Modify | Resolve pick, override target, save `messages.model`, accept the pick |
| `app/Ai/GeneratedFiles.php` | Modify | `save()` stores the requested model |
| `app/Http/Controllers/ModelChoiceController.php` | Create | Admin list/approve/update |
| `app/Http/Controllers/ChatController.php` | Modify | `models()`, accept `model_choice_id`, image rule, summary/message fields |
| `routes/api.php` | Modify | New routes |
| `resources/js/pages/AiAgents.jsx` | Modify | "Models" panel; Prices copy |
| `resources/js/App.jsx` | Modify | New tab under AI agents |
| `resources/js/pages/Chat.jsx` | Modify | Model dropdown, send the pick |
| `resources/js/components/chat/Messages.jsx` | Modify | Model label under answers |
| `tests/Feature/ModelChoiceTest.php` | Create | All cases above |
| `public/build/*` | Regenerate | `npm run build` output |

Migration filenames take the date at creation with `php artisan make:migration`; the Files table lists them by purpose.

## Phase 0: Hermes gate (before any code)

### Task 0.1: Confirm per-request model on Hermes. DONE on local Hermes 2026-11-27; repeat on production (Open question 4)
**Needs the user's OK for a few tokens (Open question 5).** Use the production Hermes address and the Super Admin's agent key from the agents screen or `.env`; never paste the key into the plan or chat.
- [ ] Re-run the catalog check against production: `GET {profile url}/api/model/options` with the key. Expected: 200 with `providers`, same shape as above (settles Open question 4).
- [ ] Pick the cheapest authenticated model from the list. Send two non-streaming `POST {profile url}/v1/chat/completions` calls with message "Reply with the single word OK": (a) body with `model` + `provider`; (b) body with the exact model only (no `provider`).
- [ ] Record for each: HTTP status, the response `model` field, `usage`, and whether the answer came from the requested model (the response `model` should equal it).
- [ ] Then one streaming call with `provider` + `model` and read whether any chunk carries a `model` field.
- [ ] Decision table:

| Result of (a) | Result of (b) | Action |
| --- | --- | --- |
| honored (response model = requested) | ignored | Build as planned: always send `provider` + `model`. |
| honored | honored | Build as planned (still send both). |
| ignored | ignored | Stop. Ask the user to enable `direct_model_requests` on the Hermes server or to define `model_routes` aliases (a Hermes server change), then repeat this task. |
| error | error | Stop and report the error text (without the key). |


**Result (local Hermes):** `provider` + `model` honored, model alone ignored, streaming honored, `response.model` only echoes the request: row 1 of the table applies (build as planned, always send `provider`). Details in the validation section. Production still needs the same checks.

**Phase constraints:** no code is written until production confirms the same result.

## Phase 1: Database

### Task 1.1: Migrations and model
**Files:** the two migrations, `app/Models/ModelChoice.php`, `database/factories/ModelChoiceFactory.php`
- [ ] `php artisan make:model ModelChoice -mf --no-interaction`, then edit: table as in the Contract with unique `(provider, model)`; `casts`: booleans; scope `enabled()`.
- [ ] `php artisan make:migration add_model_choice_to_conversations_and_messages --no-interaction`: `conversations.model_choice_id` nullable `constrained('model_choices')->nullOnDelete()`; `messages.model` nullable string 100; `down()` drops both.
- [ ] Run: `vendor/bin/phpunit tests/Feature/CoreSchemaTest.php` (in the scratch copy with dev tools) → Expected: PASS.
- [ ] Deployment: migrations apply through the update wizard (`README.md:22`); code and migrations ship together; old code ignores the columns.

## Phase 2: Catalog service

### Task 2.1: `ModelCatalog`
**Files:** `app/Ai/ModelCatalog.php`, `app/Ai/HermesClient.php`
- [ ] `HermesClient::modelOptions(string $url, ?string $key): ?array` does `GET {url}/api/model/options` with the bearer key, 8-second timeout, no redirects, returns the decoded array or null on any failure (only a category ever leaves; no address in messages).
- [ ] `ModelCatalog::for(Agent $agent): array{live: bool, models: list<array{provider: string, provider_name: string, model: string}>}` calls the client, keeps only providers with `authenticated === true`, flattens `models` strings, caches successes for 60 seconds under a key with the agent id and a hash of its URL (cache store is `database`, `.env` `CACHE_STORE=database`), does not cache failures.
- [ ] `ModelCatalog::has(Agent $agent, string $provider, string $model): ?bool` returns null when not live.

## Phase 3: Admin API and chat plumbing

### Task 3.1: Admin controller and routes
**Files:** `app/Http/Controllers/ModelChoiceController.php`, `routes/api.php`
- [ ] `index`, `store`, `update` as in the Contract; the agent used is the default chat agent (`Agent::active()->chat()->where('is_default', true)->first()`); 422/409 when none exists.
- [ ] Name rule `regex:/^[A-Za-z0-9._:\/-]+$/`, max 100, same as prices (`PriceController.php:29`). Enabling checks `PriceBook::lookup($model)` is not null.
- [ ] Audit: `model_choice.created` and `model_choice.updated` with `['id', 'model', 'is_enabled']` only.
- [ ] Routes: `GET /model-choices` in the `role:admin,super_admin` group next to `/prices` (`routes/api.php:142`); `POST` and `PATCH /model-choices` in `role:super_admin` next to `/prices` (`:178`); `GET /chat/models` next to `/chat/agents` in the policy group (`:73`).

### Task 3.2: Employee list and send
**Files:** `app/Http/Controllers/ChatController.php`
- [ ] `models(Request)`: validate `agent_id` is one the person may use (reuse `Agent::availableTo`); return enabled choices intersected with `ModelCatalog::for($agent)`, `live` as specified.
- [ ] `send`: add `'model_choice_id' => ['nullable', 'integer']`; when `array_key_exists`, resolve it (null clears; otherwise `ModelChoice::enabled()->find` else 422 `model_not_available`); apply the image rule; save `conversations.model_choice_id`.
- [ ] `summary()` adds `model_choice_id`; `message()` adds `model` and `model_label`.

### Task 3.3: Use the pick
**Files:** `app/Ai/ChatService.php`, `app/Ai/HermesClient.php`, `app/Ai/GeneratedFiles.php`
- [ ] `ChatService::answer`: load `$c->model_choice_id`; if set and the choice is enabled and `ModelCatalog::has(...)` is not `false`, copy `$target` with `model` = choice model and `provider` = choice provider and pass that model to `AgentRunner::run` (so the ledger and price use it). If the catalog says the model is gone, or the choice is disabled, use the unchanged target.
- [ ] `HermesClient::chat` and `stream`: add `'provider' => $target['provider']` to the body only when present.
- [ ] `StreamDecoder` and `AgentRunner` need **no change** (Phase 0: `response.model` only echoes the request, so it adds nothing). The ledger already records the requested model passed in at the top of this task, so cost uses that model's price. `stream()` keeps returning `$target['model']`, which is now the pick's model.
- [ ] The four assistant `Message::create` calls and `GeneratedFiles::save` accept and store `model` (the requested model, only when a pick was used); failed and cancelled partial answers store it too.
- [ ] Run: `vendor/bin/phpunit tests/Feature/ChatApiTest.php tests/Feature/ChatStreamingTest.php tests/Feature/MultipleChatbotsTest.php tests/Feature/TokenAccountingTest.php tests/Feature/UsageAndPricesTest.php tests/Feature/HermesAdapterTest.php tests/Feature/AgentRunnerTest.php tests/Feature/PersonalizationTest.php tests/Feature/ImpersonationTest.php tests/Feature/AttachmentTest.php` → Expected: PASS (nothing changes without a pick).

## Phase 4: Tests

### Task 4.1: ModelChoiceTest
**File:** `tests/Feature/ModelChoiceTest.php` (`php artisan make:test --phpunit ModelChoiceTest --no-interaction`)
- [ ] Copy the agent and answer helpers from `tests/Feature/MultipleChatbotsTest.php:38-47`. Fake Hermes with two routes: `*/api/model/options` returns `{"model":"m1","provider":"anthropic","providers":[{"slug":"anthropic","name":"Anthropic","authenticated":true,"models":["claude-opus-5-5","claude-sonnet-5"]},{"slug":"openai-api","name":"OpenAI API","authenticated":false,"models":[]}]}` and `*/v1/chat/completions` returns the usual completion with `model` set to the requested name.
- [ ] One test per row of the acceptance table. Pattern for the request check:

```php
Http::assertSent(fn ($req) => str_ends_with($req->url(), '/v1/chat/completions')
    && $req['provider'] === 'anthropic' && $req['model'] === 'claude-opus-5-5');
```

- [ ] Add price rows with `PriceBook::add(...)` for priced cases and assert `UsageRecord::latest('id')->first()->model` and `cost`.
- [ ] Run (scratch copy): `vendor/bin/phpunit tests/Feature/ModelChoiceTest.php` → Expected before Phase 1-3: FAIL (routes and tables missing); after: PASS.

## Phase 5: Front end

### Task 5.1: Admin "Models" tab
**Files:** `resources/js/pages/AiAgents.jsx`, `resources/js/App.jsx`
- [ ] New `Models` panel and a tab `Models` at `/agents/models` after Prices (`resources/js/App.jsx:59-63`), shown read-only to admins (same `ViewOnly` pattern as Prices).
- [ ] Table: provider, exact model, label, hint, image flag, price status, enabled, default. A "Detected, not approved" section with an Approve button per model. When `live` is false show "Hermes could not be reached" and no detected list.
- [ ] Enable toggle that fails with `price_missing` shows the message and a link to the Prices tab.
- [ ] Update the Prices copy at `AiAgents.jsx:33,36`: prices are matched by exact model name (profile name for assistants with no model pick).

### Task 5.2: Chat dropdown and answer label
**Files:** `resources/js/pages/Chat.jsx`, `resources/js/components/chat/Messages.jsx`
- [ ] Load `GET /chat/models?agent_id=` for the current or picked agent. Show a small "Model" `Menu` (existing component, `Chat.jsx:12`) in the composer area, hidden when `models` is empty or `live` is false. First entry "Default" (no pick).
- [ ] Send `model_choice_id` with `/chat` (the existing `postJson('/chat', ...)` call, `Chat.jsx:232`); store the pick from `current.model_choice_id` when opening a conversation. Show the 422 `model_no_images` message inline.
- [ ] `Messages.jsx`: under an assistant answer with `m.model_label`, a small "Model: <label>" note, styled like the existing `m-note`.
- [ ] Follow the brand design system and check phone, tablet and desktop widths (memory: brand design strict, scrollbars).
- [ ] Run: `npm run build` → Expected: builds without errors. Manual check (scratch app, own test accounts): Super Admin approves a model with a price, an employee picks it and the answer shows the label; the Models tab shows "not reached" when Hermes is stopped.

## Phase last: Regression verification and rollout

- Format (scratch copy): `vendor/bin/pint --format agent` on the changed files.
- Focused: `vendor/bin/phpunit tests/Feature/ModelChoiceTest.php`, then the full suite `vendor/bin/phpunit` (needs the `thryve_test` database).
- Build: `npm run build`.

| Role | Action | Expected |
| --- | --- | --- |
| Super Admin | approve, price, enable, default | Works; unpriced model refuses to enable |
| Admin | open Models tab | Read-only |
| Employee | pick model, send, switch, regenerate | Request carries `provider` + `model`; label shown |
| Employee | no pick | Identical to today |
| Anyone | Hermes stopped | Dropdown hidden; chat uses the agent default |

After deploy: run the update wizard; open Models, approve one cheap model, add its price, enable it; do one chat as a test account and check the usage row's model and cost with a read-only count/select, never printing keys.

## Rollback

1. Revert the code (previous release). New columns and the table are ignored by old code; conversations that stored a pick answer with the agent default again.
2. To remove data, add a forward corrective migration (drop the two columns and the table); never edit an applied migration.
3. Approvals and model labels written during rollout stay in the database and remain valid.

## Commit

Branch: a new feature branch cut from `personalization-preferences` (or from `main` once that merges), because `ChatService.php` and `ChatController.php` are changed by both features.

```
git add database/migrations app/Models/ModelChoice.php database/factories/ModelChoiceFactory.php app/Ai/ModelCatalog.php app/Ai/HermesClient.php app/Ai/ChatService.php app/Ai/GeneratedFiles.php app/Http/Controllers/ModelChoiceController.php app/Http/Controllers/ChatController.php routes/api.php resources/js/pages/AiAgents.jsx resources/js/App.jsx resources/js/pages/Chat.jsx resources/js/components/chat/Messages.jsx tests/Feature/ModelChoiceTest.php public/build
```

Message: `Let people choose which AI model answers them`, followed by the attribution line the session requires.

## Self-review

1. **Contradictions:** Out of scope excludes per-person access and fallback logic; the plan has neither. "Without a pick behavior is identical to today" matches Task 3.3 (the override applies only when a pick exists; no other code path changes). No conflict found.
2. **Goal reachability:** Existing conversations have `model_choice_id` null, so they behave as before; new conversations can pick; edit, regenerate, stream and generated-file replies all go through `ChatService::answer` and `GeneratedFiles::save`, both covered. Found and fixed: the ledger model was set before the call (Task 3.3 passes the pick's model in, so cost uses that model's price), and Phase 0 showed Hermes echoes the request so the plan records the requested model instead of reading an answered one (Open question 5).
3. **Bypass:** Employees cannot reach `/api/model-choices` writes (route groups, tests for Admin and Employee 403). The pick is validated server-side against enabled choices, not trusted from the dropdown. The browser never sees the provider catalog (normalized in `ModelCatalog`, only approved fields returned). A disabled or removed model cannot be forced via an old `model_choice_id` (Task 3.3 re-checks enabled and live at answer time).
4. **Existence:** Re-checked by grep or read: `AgentService.php:94`, `HermesClient.php:37,51,203,271`, `ChatService.php:104,111,123,140`, `GeneratedFiles.php:215`, `AgentRunner.php`, `Ledger.php`, `PriceBook.php`, `PriceController.php:30,32-33`, `Agent::url/availableTo/canUse`, `ChatController::pickAgent/accessProblem/summary/message`, `routes/api.php:73,142,178`, `AiAgents.jsx:33,36`, `App.jsx:59-63`, `Chat.jsx:12,232`, `Messages.jsx`, `ChatTransfer.php:56-60`, `tests/Feature/MultipleChatbotsTest.php`, `UsageAndPricesTest.php`, `TokenAccountingTest.php`, `HermesAdapterTest.php`, `AgentRunnerTest.php`. New by design: `model_choices`, `ModelChoice`, `ModelCatalog`, `ModelChoiceController`, `modelOptions()`, `ModelChoiceTest`.
5. **Consistency:** The Files table matches the phases and the `git add` list (migrations covered by `database/migrations`; build output by `public/build`). Tests live in `tests/Feature/` (`phpunit.xml:11-13`).
6. **Duplication:** Detection is the only source of the model catalog; approvals are the only stored list; prices stay in `price_entries` (no price column on `model_choices`). The existing `hermes_model_label` setting is left as the no-agent fallback. No second source of truth.
7. **Placeholders:** The only angle brackets are migration filenames and `<label>` in the UI string, which are filled at creation by `make:migration` and the front end. Items not yet known are marked UNVERIFIED with the Phase 0 task that settles them.

Audit-checklist sections not applicable: the database-role (RLS) part of D, because this is a Laravel app with route-level authorization; C beyond schema, because the new tables start empty and the two new columns are nullable.
