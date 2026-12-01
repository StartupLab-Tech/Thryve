<?php

namespace App\Plugins\Providers;

/** Google Chat: read spaces and messages, and propose messages to send. Sending needs a Chat app set up in Google Cloud. */
final class GoogleChatProvider extends GoogleProduct
{
    public function slug(): string
    {
        return 'google-chat';
    }

    public function name(): string
    {
        return 'Google Chat';
    }

    public function description(): string
    {
        return 'Read your Google Chat spaces and messages, and propose messages that wait for your approval.';
    }

    protected function server(): string
    {
        return 'chat';
    }

    protected function scopes(): string
    {
        return 'https://www.googleapis.com/auth/chat.spaces.readonly https://www.googleapis.com/auth/chat.memberships.readonly https://www.googleapis.com/auth/chat.messages.readonly https://www.googleapis.com/auth/chat.messages.create https://www.googleapis.com/auth/chat.users.readstate https://www.googleapis.com/auth/chat.users.spacesettings';
    }
}
