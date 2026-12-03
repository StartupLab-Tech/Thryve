<?php

namespace App\Console\Commands;

use App\Jobs\GenerateStarterPrompts;
use App\Models\Agent;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class GenerateMissingStarterPrompts extends Command
{
    /** Hours to wait before asking the same agent again, so one that cannot answer is not asked every hour. */
    private const RETRY_HOURS = 6;

    protected $signature = 'thryve:starter-prompts';

    protected $description = 'Queue starter prompts for chat agents that have a description but no prompts yet';

    public function handle(): int
    {
        $queued = 0;
        $agents = Agent::active()->chat()->where('is_enabled', true)->whereNotNull('outbound_key')
            ->whereNotNull('description')->where('description', '!=', '')
            ->where(fn ($q) => $q->whereNull('starter_prompts')->orWhere('starter_prompts', '[]'))
            ->get();

        foreach ($agents as $agent) {
            if (! Cache::add("starter-prompts-attempt:{$agent->id}", true, now()->addHours(self::RETRY_HOURS))) {
                continue;
            }
            GenerateStarterPrompts::dispatch($agent->id, trim($agent->description));
            $queued++;
        }
        $this->info("Queued starter prompts for {$queued} agent(s).");

        return self::SUCCESS;
    }
}
