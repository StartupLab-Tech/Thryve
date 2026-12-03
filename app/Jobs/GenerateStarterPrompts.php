<?php

namespace App\Jobs;

use App\Ai\ProviderException;
use App\Ai\StarterPromptGenerator;
use App\Ai\TokenLimitReached;
use App\Models\Agent;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Writes an agent's welcome-screen starter prompts from its description. A failure leaves the old prompts in place,
 * and the welcome screen simply shows none, so chat is never affected.
 */
class GenerateStarterPrompts implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public int $agentId, public string $description) {}

    /** @return array<int, int> */
    public function backoff(): array
    {
        return [60, 300];
    }

    public function handle(StarterPromptGenerator $generator): void
    {
        $agent = Agent::active()->find($this->agentId);
        // The description was edited again after this job was queued: a newer job covers it.
        if (! $agent || trim((string) $agent->description) !== $this->description) {
            return;
        }

        try {
            $prompts = $generator->generate($agent);
        } catch (TokenLimitReached) {
            return;
        } catch (ProviderException $e) {
            if ($e->retryable) {
                throw $e;
            }

            return;
        }

        if ($prompts !== []) {
            $agent->update(['starter_prompts' => $prompts]);
        }
    }
}
