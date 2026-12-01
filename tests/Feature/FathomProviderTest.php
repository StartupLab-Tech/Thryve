<?php

namespace Tests\Feature;

use App\Models\PluginApp;
use App\Models\PluginConnection;
use App\Models\Role;
use App\Models\User;
use App\Plugins\AbstractProvider;
use App\Plugins\PluginAuthFailed;
use App\Plugins\PluginCallFailed;
use App\Plugins\PluginRegistry;
use App\Plugins\Providers\FathomProvider;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Fathom: sign in with the company's OAuth app, then read meetings, summaries and transcripts as the person. Everything it offers is a read. */
class FathomProviderTest extends TestCase
{
    use RefreshDatabase;

    private const API = 'https://api.fathom.ai/external/v1';

    private const TOKEN_URL = 'https://api.fathom.ai/external/v1/oauth2/token';

    private FathomProvider $provider;

    private PluginConnection $connection;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        Http::preventStrayRequests();
        PluginRegistry::forget();
        PluginApp::for('fathom', 'Fathom')->update(['oauth_client_id' => 'fathom-client', 'oauth_client_secret' => 'fathom-secret']);
        $this->provider = app(FathomProvider::class);
        $user = User::factory()->create(['role_id' => Role::where('name', Role::EMPLOYEE)->value('id')]);
        $this->connection = PluginConnection::factory()->create(['user_id' => $user->id, 'app_slug' => 'fathom', 'access_token' => 'fat-first', 'refresh_token' => 'fat-refresh-1',
            'token_expires_at' => now()->addMinutes(50), 'external_login' => 'Fathom account']);
    }

    protected function tearDown(): void
    {
        (new \ReflectionProperty(AbstractProvider::class, 'snapshots'))->setValue(null, []);
        PluginRegistry::forget();
        parent::tearDown();
    }

    public function test_every_tool_is_a_read_and_the_plugin_is_registered(): void
    {
        $tools = $this->provider->tools();

        $this->assertSame(['fathom_get_meeting_summary', 'fathom_get_meeting_transcript', 'fathom_list_meetings', 'fathom_list_team_members', 'fathom_list_teams'], collect(array_keys($tools))->sort()->values()->all());
        $this->assertSame(['read'], collect($tools)->pluck('kind')->unique()->values()->all());
        $this->assertInstanceOf(FathomProvider::class, PluginRegistry::find('fathom'));
    }

    public function test_the_sign_in_address_carries_the_client_the_one_scope_and_the_callback(): void
    {
        $url = $this->provider->authorizeUrl(PluginApp::for('fathom'), 'state-1', 'verifier');

        $this->assertStringStartsWith('https://fathom.video/external/v1/oauth2/authorize?', $url);
        parse_str((string) parse_url($url, PHP_URL_QUERY), $q);
        $this->assertSame(['fathom-client', 'code', 'public_api', 'state-1'], [$q['client_id'], $q['response_type'], $q['scope'], $q['state']]);
        $this->assertStringEndsWith('/api/plugins/fathom/callback', $q['redirect_uri']);
    }

    public function test_the_code_is_exchanged_for_a_token_with_a_refresh_token(): void
    {
        Http::fake([self::TOKEN_URL => Http::response(['access_token' => 'fat-new', 'refresh_token' => 'fat-r', 'expires_in' => 3600])]);

        $got = $this->provider->exchange(PluginApp::for('fathom'), 'the-code', 'verifier');

        $this->assertSame(['token' => 'fat-new', 'scopes' => 'public_api', 'refresh_token' => 'fat-r', 'expires_in' => 3600], $got);
        Http::assertSent(fn (Request $r) => $r['grant_type'] === 'authorization_code' && $r['code'] === 'the-code' && $r['client_secret'] === 'fathom-secret');
    }

    public function test_a_refused_code_is_reported_without_a_token(): void
    {
        Http::fake([self::TOKEN_URL => Http::response(['error' => 'invalid_grant'], 400)]);

        $this->expectException(PluginCallFailed::class);
        $this->provider->exchange(PluginApp::for('fathom'), 'bad', 'verifier');
    }

    public function test_listing_meetings_passes_only_the_named_options_with_the_persons_token(): void
    {
        Http::fake([self::API.'/meetings*' => Http::response(['items' => [['title' => 'Weekly sync', 'recording_id' => 42]], 'next_cursor' => null])]);

        $r = $this->provider->callTool($this->connection, 'fathom_list_meetings', ['created_after' => '2026-11-01T00:00:00Z', 'include_summary' => true, 'include_transcript' => true, 'x' => 'y'], true);

        $this->assertFalse($r['is_error']);
        $this->assertStringContainsString('Weekly sync', $r['text']);
        Http::assertSent(function (Request $request) {
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $q);

            return $request->hasHeader('Authorization', 'Bearer fat-first') && $q === ['created_after' => '2026-11-01T00:00:00Z'];
        });
    }

    public function test_summary_and_transcript_use_the_recordings_endpoints_and_need_a_recording_id(): void
    {
        Http::fake([self::API.'/recordings/42/summary' => Http::response(['summary' => ['markdown_formatted' => '- decided']]), self::API.'/recordings/42/transcript' => Http::response(['transcript' => [['text' => 'hello']]])]);

        $this->assertStringContainsString('decided', $this->provider->callTool($this->connection, 'fathom_get_meeting_summary', ['recording_id' => 42], true)['text']);
        $this->assertStringContainsString('hello', $this->provider->callTool($this->connection, 'fathom_get_meeting_transcript', ['recording_id' => '42'], true)['text']);
        $this->expectException(PluginCallFailed::class);
        $this->provider->callTool($this->connection, 'fathom_get_meeting_summary', ['recording_id' => '../teams'], true);
    }

    public function test_a_tool_fathom_does_not_offer_is_refused(): void
    {
        $this->expectException(PluginCallFailed::class);
        $this->provider->callTool($this->connection, 'fathom_delete_everything', [], true);
    }

    public function test_an_expired_token_is_renewed_with_the_refresh_token_and_the_new_pair_is_kept(): void
    {
        $this->connection->update(['token_expires_at' => now()->subMinute()]);
        Http::fake([
            self::TOKEN_URL => Http::response(['access_token' => 'fat-renewed', 'refresh_token' => 'fat-refresh-2', 'expires_in' => 3600]),
            self::API.'/teams*' => Http::response(['items' => [['name' => 'Sales']]]),
        ]);

        $r = $this->provider->callTool($this->connection, 'fathom_list_teams', [], true);

        $this->assertStringContainsString('Sales', $r['text']);
        $fresh = $this->connection->fresh();
        $this->assertSame(['fat-renewed', 'fat-refresh-2'], [$fresh->access_token, $fresh->refresh_token]);
        Http::assertSent(fn (Request $q) => str_starts_with($q->url(), self::API.'/teams') && $q->hasHeader('Authorization', 'Bearer fat-renewed'));
    }

    public function test_a_refused_refresh_token_means_the_person_must_connect_again(): void
    {
        Http::fake([self::TOKEN_URL => Http::response(['error' => 'invalid_grant'], 400), self::API.'/teams*' => Http::response('', 401)]);

        $this->expectException(PluginAuthFailed::class);
        $this->provider->callTool($this->connection, 'fathom_list_teams', [], true);
    }

    public function test_being_limited_by_fathom_is_said_plainly_with_the_wait(): void
    {
        Http::fake([self::API.'/meetings*' => Http::response('', 429, ['Retry-After' => '30'])]);

        $r = $this->provider->callTool($this->connection, 'fathom_list_meetings', [], true);

        $this->assertTrue($r['is_error']);
        $this->assertStringContainsString('30 seconds', $r['text']);
    }
}
