<?php

namespace Database\Factories;

use App\Models\BugReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BugReport>
 */
class BugReportFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'title' => fake()->sentence(),
            'location' => 'Chat page',
            'description' => fake()->paragraph(),
            'expected_result' => fake()->sentence(),
            'severity' => 'medium',
            'status' => 'submitted',
        ];
    }
}
