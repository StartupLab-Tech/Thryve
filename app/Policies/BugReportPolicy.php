<?php

namespace App\Policies;

use App\Models\BugReport;
use App\Models\Role;
use App\Models\User;

class BugReportPolicy
{
    public function view(User $user, BugReport $report): bool
    {
        return $user->hasRole(Role::SUPER_ADMIN) || $report->user_id === $user->id;
    }

    public function updateStatus(User $user): bool
    {
        return $user->hasRole(Role::SUPER_ADMIN);
    }
}
