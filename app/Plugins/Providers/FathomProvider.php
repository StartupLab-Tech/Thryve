<?php

namespace App\Plugins\Providers;

use App\Models\PluginApp;
use App\Models\PluginConnection;
use App\Plugins\AbstractProvider;
use App\Plugins\PluginAuthFailed;
use App\Plugins\PluginCallFailed;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Fathom (AI meeting notes), signed in with the company's Fathom OAuth app. Fathom's public API only reads, so every tool is a read and runs
 * at once. The person's own token is used; it can see the meetings they recorded and those shared with them or their team.
 *
 * Fathom's refresh tokens work once: each renewal returns a new one and cancels the old. A renewal is therefore done under a lock, so two
 * requests at the same moment cannot both spend the same token.
 */
final class FathomProvider extends AbstractProvider
{
    public function slug(): string
    {
        return 'fathom';
    }

    public function name(): string
    {
        return 'Fathom';
    }

    public function description(): string
    {
        return 'Read your Fathom meeting recordings: the list of meetings, their summaries and transcripts.';
    }

    public function adminNote(): ?string
    {
        return 'Register an OAuth app at fathom.video/marketplace_applications/new, add the callback address below as its redirect address (Fathom needs HTTPS for it), then paste its Client ID and Client secret here. Fathom allows one scope, public_api.';
    }

    public function authorizeUrl(PluginApp $app, string $state, string $verifier): string
    {
        return config('plugins.fathom.authorize_url').'?'.http_build_query([
            'client_id' => $app->oauth_client_id, 'redirect_uri' => $this->callbackUrl(), 'response_type' => 'code', 'scope' => config('plugins.fathom.scopes'), 'state' => $state,
        ]);
    }

    public function exchange(PluginApp $app, string $code, string $verifier): array
    {
        try {
            $response = Http::asForm()->acceptJson()->timeout(20)->post((string) config('plugins.fathom.token_url'), [
                'grant_type' => 'authorization_code', 'code' => $code, 'client_id' => $app->oauth_client_id, 'client_secret' => $app->oauth_client_secret, 'redirect_uri' => $this->callbackUrl(),
            ]);
        } catch (ConnectionException) {
            throw new PluginCallFailed('Fathom could not be reached.');
        }
        $token = $response->json('access_token');
        if (! $response->successful() || ! is_string($token) || $token === '') {
            throw new PluginCallFailed('Fathom did not accept the sign-in.');
        }
        $got = ['token' => $token, 'scopes' => (string) config('plugins.fathom.scopes')];
        if (is_string($refresh = $response->json('refresh_token')) && $refresh !== '') {
            $got['refresh_token'] = $refresh;
        }
        if (is_numeric($expires = $response->json('expires_in'))) {
            $got['expires_in'] = (int) $expires;
        }

        return $got;
    }

    /** Fathom has no "who am I" call, so the person is shown as a connected Fathom account. A call that works proves the token is good. */
    public function identity(string $token): string
    {
        try {
            $response = Http::withToken($token)->acceptJson()->timeout(20)->get(config('plugins.fathom.api_url').'/teams');
        } catch (ConnectionException) {
            throw new PluginCallFailed('Fathom could not be reached.');
        }
        if (! $response->successful()) {
            throw new PluginCallFailed('Fathom did not accept the sign-in.');
        }

        return 'Fathom account';
    }

    public function revoke(PluginApp $app, string $token): void
    {
        // Fathom documents no revoke call: the person removes the app in their Fathom settings.
    }

    public function callTool(PluginConnection $connection, string $tool, array $arguments, bool $readOnly): array
    {
        [$path, $query] = $this->request($tool, $arguments);
        $response = $this->get($connection, $path, $query);
        if ($response->status() === 401) {
            $this->renew($connection);
            $response = $this->get($connection, $path, $query);
        }
        if ($response->status() === 401) {
            throw new PluginAuthFailed('Fathom no longer accepts this login.');
        }
        if ($response->status() === 429) {
            $wait = (int) $response->header('Retry-After');

            return ['text' => 'Fathom is limiting how fast it can be asked right now. Try again'.($wait > 0 ? " in about {$wait} seconds" : ' in a minute').'.', 'is_error' => true];
        }
        if ($response->status() === 404) {
            return ['text' => 'Fathom has no recording with that ID that you can see.', 'is_error' => true];
        }
        if (! $response->successful()) {
            throw new PluginCallFailed("Fathom answered with status {$response->status()}.");
        }

        return ['text' => json_encode($response->json(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), 'is_error' => false];
    }

    /**
     * What a tool asks Fathom: its path and the query it is allowed to carry. Only named options pass, so the AI cannot reach another
     * endpoint or switch on the summary and transcript flags that Fathom does not allow for OAuth apps.
     *
     * @param  array<string, mixed>  $arguments
     * @return array{0: string, 1: array<string, mixed>}
     *
     * @throws PluginCallFailed
     */
    private function request(string $tool, array $arguments): array
    {
        $pick = fn (array $names) => array_filter(array_intersect_key($arguments, array_flip($names)), fn ($v) => $v !== null && $v !== '' && $v !== []);
        $recording = function () use ($arguments): int {
            $id = $arguments['recording_id'] ?? null;
            if (! is_numeric($id) || (int) $id < 1) {
                throw new PluginCallFailed('A recording_id is needed.');
            }

            return (int) $id;
        };

        return match ($tool) {
            'fathom_list_meetings' => ['/meetings', $pick(['cursor', 'created_after', 'created_before', 'recorded_by', 'teams', 'include_action_items', 'meeting_type'])],
            'fathom_get_meeting_summary' => ["/recordings/{$recording()}/summary", []],
            'fathom_get_meeting_transcript' => ["/recordings/{$recording()}/transcript", []],
            'fathom_list_teams' => ['/teams', $pick(['cursor'])],
            'fathom_list_team_members' => ['/team_members', $pick(['cursor', 'team'])],
            default => throw new PluginCallFailed('Fathom does not offer that tool.'),
        };
    }

    /** @param  array<string, mixed>  $query */
    private function get(PluginConnection $connection, string $path, array $query): Response
    {
        if ($connection->refresh_token && $connection->token_expires_at && $connection->token_expires_at->copy()->subSeconds(60)->isPast()) {
            $this->renew($connection);
        }
        try {
            return Http::withToken($connection->access_token)->acceptJson()->timeout(30)->get(config('plugins.fathom.api_url').$path, $query);
        } catch (ConnectionException) {
            throw new PluginCallFailed('Fathom could not be reached.');
        }
    }

    /**
     * Gets a new access token. Done under a lock and after re-reading the connection: if another request just renewed it, that one is used.
     *
     * @throws PluginAuthFailed Fathom no longer accepts the refresh token: the person has to connect again
     * @throws PluginCallFailed
     */
    private function renew(PluginConnection $connection): void
    {
        if (! $connection->refresh_token) {
            throw new PluginAuthFailed('Fathom no longer accepts this login.');
        }
        $stale = $connection->access_token;
        try {
            Cache::lock("fathom-renew-{$connection->id}", 15)->block(8, function () use ($connection, $stale) {
                $connection->refresh();
                if ($connection->access_token !== $stale) {
                    return; // someone else renewed it while this request waited
                }
                $app = PluginApp::for($this->slug());
                try {
                    $response = Http::asForm()->acceptJson()->timeout(20)->post((string) config('plugins.fathom.token_url'), [
                        'grant_type' => 'refresh_token', 'refresh_token' => $connection->refresh_token, 'client_id' => $app->oauth_client_id, 'client_secret' => $app->oauth_client_secret,
                    ]);
                } catch (ConnectionException) {
                    throw new PluginCallFailed('Fathom could not be reached.');
                }
                if (in_array($response->status(), [400, 401], true)) {
                    throw new PluginAuthFailed('Fathom no longer accepts this login.');
                }
                $token = $response->json('access_token');
                if (! $response->successful() || ! is_string($token) || $token === '') {
                    throw new PluginCallFailed("Fathom answered with status {$response->status()}.");
                }
                $connection->update([
                    'access_token' => $token,
                    'token_expires_at' => is_numeric($expires = $response->json('expires_in')) ? now()->addSeconds((int) $expires) : null,
                    'refresh_token' => is_string($new = $response->json('refresh_token')) && $new !== '' ? $new : $connection->refresh_token,
                ]);
            });
        } catch (LockTimeoutException) {
            throw new PluginCallFailed('Fathom is busy renewing this login. Try again.');
        }
    }
}
