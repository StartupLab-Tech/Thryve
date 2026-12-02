<?php

namespace App\Http\Controllers;

use App\Http\Responses\Api;
use App\Models\BugReport;
use App\Models\Role;
use App\Support\Audit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class BugReportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['page' => ['nullable', 'integer', 'min:1']]);
        $reports = $this->visible($request)->with('reporter')->latest('id')->paginate(20, ['*'], 'page', $data['page'] ?? 1);

        return Api::ok($reports->getCollection()->map(fn (BugReport $report): array => $this->present($report)), [
            'current_page' => $reports->currentPage(), 'last_page' => $reports->lastPage(), 'total' => $reports->total(),
            'statuses' => BugReport::STATUSES, 'severities' => BugReport::SEVERITIES,
            'max_screenshots' => BugReport::MAX_SCREENSHOTS, 'max_screenshot_kb' => BugReport::MAX_SCREENSHOT_KB,
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $report = $this->visible($request)->findOrFail($id);
        Gate::authorize('view', $report);

        return Api::ok($this->details($report));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'location' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:10000'],
            'expected_result' => ['required', 'string', 'max:10000'],
            'error_message' => ['nullable', 'string', 'max:10000'],
            'severity' => ['required', Rule::in(array_keys(BugReport::SEVERITIES))],
            'screenshots' => ['nullable', 'array', 'max:'.BugReport::MAX_SCREENSHOTS],
            'screenshots.*' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg', 'max:'.BugReport::MAX_SCREENSHOT_KB, 'dimensions:max_width=10000,max_height=10000'],
        ]);
        $stored = [];
        try {
            $report = DB::transaction(function () use ($request, $data, &$stored): BugReport {
                $report = BugReport::create([
                    'user_id' => $request->user()->id, 'title' => $data['title'], 'location' => $data['location'],
                    'description' => $data['description'], 'expected_result' => $data['expected_result'],
                    'error_message' => $data['error_message'] ?? null, 'severity' => $data['severity'], 'status' => 'submitted',
                ]);
                foreach ($request->file('screenshots', []) as $file) {
                    $key = 'bug-reports/'.Str::random(40).'.bin';
                    $stored[] = $key;
                    Storage::disk('private')->putFileAs('bug-reports', $file, basename($key));
                    $report->attachments()->create([
                        'original_name' => Str::limit(preg_replace('/[\x00-\x1F\x7F\/\\\\]/', '', $file->getClientOriginalName()), 250, ''),
                        'storage_key' => $key, 'mime_type' => $file->getMimeType(), 'size' => $file->getSize(),
                    ]);
                }
                Audit::log('bug_report.submitted', $request->user(), $report);

                return $report;
            });
        } catch (\Throwable $exception) {
            foreach ($stored as $key) {
                Storage::disk('private')->delete($key);
            }
            throw $exception;
        }

        return Api::ok($this->details($report), status: 201);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        Gate::authorize('updateStatus', BugReport::class);
        $data = $request->validate([
            'status' => ['required', Rule::in(array_keys(BugReport::STATUSES))],
            'expected_status' => ['required', Rule::in(array_keys(BugReport::STATUSES))],
            'message' => ['nullable', 'string', 'max:5000'],
        ]);
        $result = DB::transaction(function () use ($request, $id, $data): ?BugReport {
            $report = BugReport::lockForUpdate()->findOrFail($id);
            if ($report->status !== $data['expected_status']) {
                return null;
            }
            if ($report->status === $data['status']) {
                return $report;
            }
            $report->updates()->create([
                'actor_id' => $request->user()->id, 'from_status' => $report->status,
                'to_status' => $data['status'], 'message' => $data['message'] ?? null,
            ]);
            $report->update(['status' => $data['status']]);
            Audit::log('bug_report.status_changed', $request->user(), $report, ['status' => $report->status]);

            return $report;
        });
        if ($result === null) {
            return Api::error('report_changed', 'This report was updated elsewhere. Reload it before changing its status.', 409);
        }

        return Api::ok($this->details($result));
    }

    public function download(Request $request, int $id, int $attachment): StreamedResponse
    {
        $report = $this->visible($request)->findOrFail($id);
        Gate::authorize('view', $report);
        $file = $report->attachments()->findOrFail($attachment);
        abort_unless(Storage::disk('private')->exists($file->storage_key), 404);

        return Storage::disk('private')->download($file->storage_key, $file->original_name, [
            'Content-Type' => 'application/octet-stream', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store',
        ]);
    }

    private function visible(Request $request): Builder
    {
        return BugReport::query()->when(! $request->user()->hasRole(Role::SUPER_ADMIN), fn (Builder $query): Builder => $query->where('user_id', $request->user()->id));
    }

    /** @return array<string, mixed> */
    private function present(BugReport $report): array
    {
        return [
            'id' => $report->id, 'title' => $report->title, 'location' => $report->location,
            'severity' => $report->severity, 'status' => $report->status,
            'reporter' => ['id' => $report->reporter->id, 'name' => $report->reporter->name],
            'created_at' => $report->created_at->toIso8601String(), 'updated_at' => $report->updated_at->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    private function details(BugReport $report): array
    {
        $report->load(['reporter', 'attachments', 'updates.actor']);

        return $this->present($report) + [
            'description' => $report->description, 'expected_result' => $report->expected_result,
            'error_message' => $report->error_message,
            'attachments' => $report->attachments->map(fn ($file): array => ['id' => $file->id, 'name' => $file->original_name, 'size' => (int) $file->size])->all(),
            'updates' => $report->updates->map(fn ($update): array => [
                'id' => $update->id, 'from_status' => $update->from_status, 'to_status' => $update->to_status,
                'message' => $update->message, 'actor' => ['id' => $update->actor->id, 'name' => $update->actor->name],
                'created_at' => $update->created_at->toIso8601String(),
            ])->all(),
        ];
    }
}
