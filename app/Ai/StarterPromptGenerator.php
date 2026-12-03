<?php

namespace App\Ai;

use App\Models\Agent;
use Illuminate\Support\Str;

/**
 * Asks an agent to suggest a few example messages that fit its own description, for the chat welcome screen.
 * Cost goes to the system allowance (purpose "analysis"), never to an employee.
 */
class StarterPromptGenerator
{
    public const COUNT = 4;

    public const MAX_LENGTH = 80;

    public function __construct(private HermesClient $hermes, private AgentService $agents, private AgentRunner $runner) {}

    /**
     * @return array<int, string> empty when the agent cannot be reached or answers with nothing usable
     *
     * @throws ProviderException
     * @throws TokenLimitReached
     */
    public function generate(Agent $agent): array
    {
        $description = trim((string) $agent->description);
        $target = $this->agents->targetFor($agent);
        if ($description === '' || $target === null) {
            return [];
        }

        $count = self::COUNT;
        $max = self::MAX_LENGTH;
        $messages = [[
            'role' => 'user',
            'content' => "A chat assistant is described to employees like this:\n\n\"{$description}\"\n\n"
                ."Write {$count} different example messages an employee could send it as a first message, each under {$max} characters, "
                .'written as the employee speaking, specific to what this assistant does. '
                .'Reply with only a JSON array of strings, with no other text.',
        ]];

        $out = $this->runner->run(null, $agent, 'starter-prompts-'.Str::lower(Str::random(10)), $target['model'],
            fn () => $this->hermes->chat($messages, $target), 'analysis');

        return $this->parse((string) ($out['result']['content'] ?? ''));
    }

    /** @return array<int, string> */
    public function parse(string $content): array
    {
        if (! preg_match('/\[.*\]/s', $content, $match)) {
            return [];
        }
        $list = json_decode($match[0], true);
        if (! is_array($list)) {
            return [];
        }

        return collect($list)
            ->filter(fn ($item) => is_string($item))
            ->map(fn (string $item) => trim($item))
            ->filter(fn (string $item) => $item !== '' && mb_strlen($item) <= self::MAX_LENGTH)
            ->unique()
            ->take(self::COUNT)
            ->values()
            ->all();
    }
}
