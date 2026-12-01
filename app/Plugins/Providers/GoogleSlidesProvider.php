<?php

namespace App\Plugins\Providers;

/** Google Slides: read presentations and propose edits. */
final class GoogleSlidesProvider extends GoogleProduct
{
    public function slug(): string
    {
        return 'google-slides';
    }

    public function name(): string
    {
        return 'Google Slides';
    }

    public function description(): string
    {
        return 'Read your Google Slides presentations, and propose edits that wait for your approval.';
    }

    protected function server(): string
    {
        return 'slides';
    }

    protected function scopes(): string
    {
        return 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/presentations';
    }
}
