<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BugReportAttachment extends Model
{
    protected $guarded = [];

    protected $hidden = ['storage_key'];
}
