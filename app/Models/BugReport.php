<?php

namespace App\Models;

use Database\Factories\BugReportFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BugReport extends Model
{
    /** @use HasFactory<BugReportFactory> */
    use HasFactory;

    public const STATUSES = [
        'submitted' => 'Submitted', 'under_review' => 'Under Review',
        'in_progress' => 'In Progress', 'awaiting_information' => 'Awaiting Information',
        'ready_for_retest' => 'Ready for Retest', 'completed' => 'Completed',
        'closed' => 'Closed', 'reopened' => 'Reopened', 'duplicate' => 'Duplicate',
        'not_a_bug' => 'Not a Bug',
    ];

    public const SEVERITIES = ['low' => 'Low', 'medium' => 'Medium', 'high' => 'High'];

    public const MAX_SCREENSHOTS = 3;

    public const MAX_SCREENSHOT_KB = 4096;

    protected $guarded = [];

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(BugReportAttachment::class)->orderBy('id');
    }

    public function updates(): HasMany
    {
        return $this->hasMany(BugReportUpdate::class)->orderBy('id');
    }
}
