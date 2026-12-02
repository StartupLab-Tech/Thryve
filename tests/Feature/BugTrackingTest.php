<?php

namespace Tests\Feature;

use App\Models\BugReport;
use App\Models\BugReportAttachment;
use App\Models\Role;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\SimulatesDevices;
use Tests\TestCase;

class BugTrackingTest extends TestCase
{
    use RefreshDatabase, SimulatesDevices;

    protected function setUp(): void
    {
        parent::setUp();
        $this->useDatabaseSessions();
        $this->seed(RoleSeeder::class);
        Storage::fake('private');
    }

    private function reportData(array $overrides = []): array
    {
        return $overrides + [
            'title' => 'Cannot submit a prompt', 'location' => 'Chat page',
            'description' => 'Send stops responding.', 'expected_result' => 'The agent should answer.',
            'severity' => 'high',
        ];
    }

    public function test_every_role_can_submit_without_optional_fields_and_cannot_choose_the_owner_or_status(): void
    {
        foreach (array_keys(Role::ALL) as $role) {
            $user = $this->makeUser($role);
            [, $cookie] = $this->signIn($user);
            $this->device($cookie)->postJson('/api/bug-reports', $this->reportData([
                'user_id' => 99999, 'status' => 'completed',
            ]))->assertCreated()->assertJsonPath('data.status', 'submitted')
                ->assertJsonPath('data.reporter.id', $user->id)
                ->assertJsonPath('data.error_message', null)->assertJsonCount(0, 'data.attachments');
        }
        $this->assertDatabaseCount('bug_reports', 3);
    }

    public function test_users_and_regular_admins_can_only_list_and_open_their_own_reports(): void
    {
        $owner = $this->cookieFor(Role::EMPLOYEE);
        $id = $this->device($owner)->postJson('/api/bug-reports', $this->reportData())->json('data.id');
        foreach ([Role::EMPLOYEE, Role::ADMIN] as $role) {
            $cookie = $this->cookieFor($role);
            $this->device($cookie)->getJson('/api/bug-reports?user_id=1')->assertOk()->assertJsonCount(0, 'data');
            $this->device($cookie)->getJson('/api/bug-reports/'.$id)->assertNotFound();
            $this->device($cookie)->patchJson('/api/bug-reports/'.$id.'/status', ['status' => 'completed', 'expected_status' => 'submitted'])->assertForbidden();
        }
        $this->device($owner)->getJson('/api/bug-reports/'.$id)->assertOk();
        $this->device($owner)->patchJson('/api/bug-reports/'.$id.'/status', ['status' => 'completed', 'expected_status' => 'submitted'])->assertForbidden();
        $super = $this->cookieFor(Role::SUPER_ADMIN);
        $this->device($super)->getJson('/api/bug-reports')->assertOk()->assertJsonCount(1, 'data');
        $this->device($super)->getJson('/api/bug-reports/'.$id)->assertOk();
    }

    public function test_superadmin_can_use_all_statuses_and_optional_messages_are_preserved_in_history(): void
    {
        $owner = $this->cookieFor(Role::EMPLOYEE);
        $id = $this->device($owner)->postJson('/api/bug-reports', $this->reportData())->json('data.id');
        $superUser = $this->makeUser(Role::SUPER_ADMIN);
        [, $super] = $this->signIn($superUser);
        $statuses = ['under_review', 'in_progress', 'awaiting_information', 'ready_for_retest', 'completed', 'closed', 'reopened', 'duplicate', 'not_a_bug', 'submitted'];
        foreach ($statuses as $index => $status) {
            $this->device($super)->patchJson('/api/bug-reports/'.$id.'/status', [
                'status' => $status, 'expected_status' => $index === 0 ? 'submitted' : $statuses[$index - 1],
                ...($index === 0 ? ['message' => 'Checking the send button.'] : []),
            ])->assertOk()->assertJsonPath('data.status', $status);
        }
        $r = $this->device($owner)->getJson('/api/bug-reports/'.$id)->assertOk()->assertJsonCount(10, 'data.updates');
        $r->assertJsonPath('data.updates.0.message', 'Checking the send button.')
            ->assertJsonPath('data.updates.0.actor.id', $superUser->id)
            ->assertJsonPath('data.updates.1.message', null);
    }

    public function test_invalid_input_and_stale_status_changes_do_not_save(): void
    {
        $owner = $this->cookieFor(Role::EMPLOYEE);
        $this->device($owner)->postJson('/api/bug-reports', [])->assertUnprocessable();
        $this->device($owner)->postJson('/api/bug-reports', $this->reportData(['severity' => 'critical']))->assertUnprocessable();
        $this->assertDatabaseCount('bug_reports', 0);
        $id = $this->device($owner)->postJson('/api/bug-reports', $this->reportData())->json('data.id');
        $super = $this->cookieFor(Role::SUPER_ADMIN);
        $this->device($super)->patchJson('/api/bug-reports/'.$id.'/status', ['status' => 'unknown', 'expected_status' => 'submitted'])->assertUnprocessable();
        $this->device($super)->patchJson('/api/bug-reports/'.$id.'/status', ['status' => 'in_progress', 'expected_status' => 'submitted'])->assertOk();
        $this->device($super)->patchJson('/api/bug-reports/'.$id.'/status', ['status' => 'completed', 'expected_status' => 'submitted'])->assertConflict();
        $this->assertDatabaseCount('bug_report_updates', 1);
        $this->assertDatabaseHas('bug_reports', ['id' => $id, 'status' => 'in_progress']);
    }

    public function test_screenshots_are_private_and_downloads_require_report_access(): void
    {
        $owner = $this->cookieFor(Role::EMPLOYEE);
        $r = $this->device($owner)->post('/api/bug-reports', $this->reportData([
            'screenshots' => [UploadedFile::fake()->image('error.png')],
        ]), ['Accept' => 'application/json'])->assertCreated();
        $id = $r->json('data.id');
        $fileId = $r->json('data.attachments.0.id');
        $this->assertCount(1, Storage::disk('private')->allFiles('bug-reports'));
        $this->assertArrayNotHasKey('storage_key', $r->json('data.attachments.0'));
        $url = '/api/bug-reports/'.$id.'/attachments/'.$fileId;
        $this->device($owner)->get($url)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        foreach ([Role::EMPLOYEE, Role::ADMIN] as $role) {
            $this->device($this->cookieFor($role))->getJson($url)->assertNotFound();
        }
        $this->device($this->cookieFor(Role::SUPER_ADMIN))->get($url)->assertOk();
        $this->device(null)->getJson($url)->assertUnauthorized();
    }

    public function test_invalid_oversized_or_excess_screenshots_are_rejected_without_files_or_reports(): void
    {
        $cookie = $this->cookieFor(Role::EMPLOYEE);
        foreach ([
            [UploadedFile::fake()->createWithContent('fake.png', 'not an image')],
            [UploadedFile::fake()->image('large.jpg')->size(4097)],
            array_map(fn (int $i): UploadedFile => UploadedFile::fake()->image('error'.$i.'.png'), range(1, 4)),
        ] as $files) {
            $this->device($cookie)->post('/api/bug-reports', $this->reportData(['screenshots' => $files]), ['Accept' => 'application/json'])->assertUnprocessable();
        }
        $this->assertDatabaseCount('bug_reports', 0);
        $this->assertSame([], Storage::disk('private')->allFiles());
    }

    public function test_guest_and_deactivated_sessions_cannot_submit(): void
    {
        $this->device(null)->postJson('/api/bug-reports', $this->reportData())->assertUnauthorized();
        $user = $this->makeUser();
        [, $cookie] = $this->signIn($user);
        $user->is_active = false;
        $user->save();
        $this->device($cookie)->postJson('/api/bug-reports', $this->reportData())->assertUnauthorized();
    }

    public function test_screenshot_ids_cannot_be_used_under_another_report(): void
    {
        $user = $this->makeUser();
        $first = BugReport::factory()->create(['user_id' => $user->id]);
        $second = BugReport::factory()->create(['user_id' => $user->id]);
        $attachment = BugReportAttachment::create([
            'bug_report_id' => $first->id, 'original_name' => 'test.png',
            'storage_key' => 'bug-reports/test.bin', 'mime_type' => 'image/png', 'size' => 3,
        ]);
        Storage::disk('private')->put($attachment->storage_key, 'png');
        [, $cookie] = $this->signIn($user);
        $this->device($cookie)->getJson('/api/bug-reports/'.$second->id.'/attachments/'.$attachment->id)->assertNotFound();
    }

    public function test_lists_are_paginated_and_reports_survive_reporter_deactivation(): void
    {
        $user = $this->makeUser();
        BugReport::factory()->count(21)->create(['user_id' => $user->id]);
        $other = $this->makeUser();
        BugReport::factory()->create(['user_id' => $other->id]);
        [, $cookie] = $this->signIn($user);
        $this->device($cookie)->getJson('/api/bug-reports')->assertOk()->assertJsonCount(20, 'data')->assertJsonPath('meta.total', 21);
        $this->device($cookie)->getJson('/api/bug-reports?page=2')->assertOk()->assertJsonCount(1, 'data');
        $user->is_active = false;
        $user->save();
        $super = $this->cookieFor(Role::SUPER_ADMIN);
        $this->device($super)->getJson('/api/bug-reports')->assertOk()->assertJsonPath('meta.total', 22);
    }

    public function test_failure_after_upload_rolls_back_the_report_and_cleans_up_its_files(): void
    {
        $cookie = $this->cookieFor(Role::EMPLOYEE);
        BugReportAttachment::creating(static function (): void {
            throw new \RuntimeException('Simulated attachment record failure');
        });
        try {
            $this->device($cookie)->post('/api/bug-reports', $this->reportData([
                'screenshots' => [UploadedFile::fake()->image('error.png')],
            ]), ['Accept' => 'application/json'])->assertStatus(500);
            $this->assertDatabaseCount('bug_reports', 0);
            $this->assertSame([], Storage::disk('private')->allFiles());
        } finally {
            BugReportAttachment::flushEventListeners();
        }
    }
}
