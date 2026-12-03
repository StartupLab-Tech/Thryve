<?php

namespace Tests\Feature;

use App\Jobs\GenerateStarterPrompts;
use App\Models\Agent;
use App\Models\Role;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\Concerns\SimulatesDevices;
use Tests\TestCase;

/** The welcome-screen prompts of each chatbot are written from its description, in the background, only when it changes. */
class StarterPromptsTest extends TestCase
{
    use RefreshDatabase, SimulatesDevices;

    protected function setUp(): void
    {
        parent::setUp();
        $this->useDatabaseSessions();
        $this->seed(RoleSeeder::class);
        config(['services.hermes.url' => null, 'services.hermes.key' => null]);
    }

    private function agent(?string $description = 'Helps you build new AI agents'): Agent
    {
        return Agent::create(['name' => 'Creator', 'slug' => 'creator', 'base_url' => 'https://ai.example.com', 'profile' => 'creator', 'is_default' => true,
            'description' => $description, 'outbound_key' => 'key-1234567890123456', 'outbound_fingerprint' => 'abcd']);
    }

    private function completion(string $text): array
    {
        return ['model' => 'creator', 'choices' => [['message' => ['content' => $text], 'finish_reason' => 'stop']], 'usage' => ['prompt_tokens' => 40, 'completion_tokens' => 30]];
    }

    public function test_the_job_stores_prompts_the_agent_wrote_for_its_description(): void
    {
        Http::fake(['*' => Http::response($this->completion("Here you go:\n[\"Create a support agent\", \"Write a prompt for my agent\", \"Create a support agent\", \"Add tools to my agent\", \"Test my agent\", \"One more\"]"))]);
        $agent = $this->agent();

        GenerateStarterPrompts::dispatchSync($agent->id, 'Helps you build new AI agents');

        $this->assertSame(['Create a support agent', 'Write a prompt for my agent', 'Add tools to my agent', 'Test my agent'], $agent->fresh()->starter_prompts);
        Http::assertSent(fn ($r) => str_contains($r['messages'][0]['content'], 'Helps you build new AI agents'));
    }

    public function test_an_unusable_answer_keeps_the_existing_prompts(): void
    {
        Http::fake(['*' => Http::response($this->completion('Sorry, I cannot do that.'))]);
        $agent = $this->agent();
        $agent->update(['starter_prompts' => ['Old prompt']]);

        GenerateStarterPrompts::dispatchSync($agent->id, 'Helps you build new AI agents');

        $this->assertSame(['Old prompt'], $agent->fresh()->starter_prompts);
    }

    public function test_a_job_for_an_older_description_does_nothing(): void
    {
        Http::fake();
        $agent = $this->agent('Newer description');

        GenerateStarterPrompts::dispatchSync($agent->id, 'Older description');

        Http::assertNothingSent();
        $this->assertNull($agent->fresh()->starter_prompts);
    }

    public function test_changing_the_description_queues_a_job_and_the_same_description_does_not(): void
    {
        Queue::fake();
        $sa = $this->cookieFor(Role::SUPER_ADMIN);
        $agent = $this->agent();

        $this->device($sa)->patchJson("/api/agents/{$agent->id}", ['description' => 'Helps you build new AI agents'])->assertOk();
        Queue::assertNothingPushed();

        $this->device($sa)->patchJson("/api/agents/{$agent->id}", ['description' => 'Writes meeting minutes'])->assertOk();
        Queue::assertPushed(GenerateStarterPrompts::class, fn ($job) => $job->agentId === $agent->id && $job->description === 'Writes meeting minutes');
    }

    public function test_clearing_the_description_removes_the_prompts(): void
    {
        Queue::fake();
        $sa = $this->cookieFor(Role::SUPER_ADMIN);
        $agent = $this->agent();
        $agent->update(['starter_prompts' => ['Old prompt']]);

        $this->device($sa)->patchJson("/api/agents/{$agent->id}", ['description' => ''])->assertOk();

        $this->assertNull($agent->fresh()->starter_prompts);
        Queue::assertNothingPushed();
    }

    public function test_chat_sends_each_agents_own_prompts(): void
    {
        $agent = $this->agent();
        $agent->update(['starter_prompts' => ['Create a support agent']]);
        $employee = $this->cookieFor(Role::EMPLOYEE);

        $this->device($employee)->getJson('/api/chat/agents')->assertOk()->assertJsonPath('data.0.starter_prompts', ['Create a support agent']);
    }

    public function test_the_command_queues_only_agents_with_a_description_and_no_prompts_and_not_again_soon(): void
    {
        Queue::fake();
        $missing = $this->agent();
        Agent::create(['name' => 'Done', 'slug' => 'done', 'base_url' => 'https://b.example.com', 'description' => 'Has prompts', 'starter_prompts' => ['x'], 'outbound_key' => 'key-1234567890123456', 'outbound_fingerprint' => 'abcd']);
        Agent::create(['name' => 'Bare', 'slug' => 'bare', 'base_url' => 'https://c.example.com', 'outbound_key' => 'key-1234567890123456', 'outbound_fingerprint' => 'abcd']);

        $this->artisan('thryve:starter-prompts')->assertSuccessful();
        Queue::assertPushed(GenerateStarterPrompts::class, 1);
        Queue::assertPushed(GenerateStarterPrompts::class, fn ($job) => $job->agentId === $missing->id);

        $this->artisan('thryve:starter-prompts')->assertSuccessful();
        Queue::assertPushed(GenerateStarterPrompts::class, 1);
    }
}
