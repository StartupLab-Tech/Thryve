<?php

namespace App\Plugins\Providers;

/** Google Calendar: read events and free times, and propose changes to events. */
final class GoogleCalendarProvider extends GoogleProduct
{
    public function slug(): string
    {
        return 'google-calendar';
    }

    public function name(): string
    {
        return 'Google Calendar';
    }

    public function description(): string
    {
        return 'Read your Google Calendar events and free times, and propose new or changed events that wait for your approval.';
    }

    protected function server(): string
    {
        return 'calendar';
    }

    protected function scopes(): string
    {
        return 'https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.freebusy https://www.googleapis.com/auth/calendar.events.readonly https://www.googleapis.com/auth/calendar.events';
    }
}
