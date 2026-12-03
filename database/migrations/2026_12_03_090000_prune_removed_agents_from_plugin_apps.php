<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Removing a chatbot used to leave its id in each plugin's allowed list, which then blocked saving that list. Clean those up.
return new class extends Migration
{
    public function up(): void
    {
        $live = DB::table('agents')->whereNull('removed_at')->where('type', 'chat')->pluck('id')->map(fn ($id) => (int) $id)->all();

        foreach (DB::table('plugin_apps')->whereNotNull('agent_ids')->get(['id', 'agent_ids']) as $row) {
            $ids = array_map('intval', (array) json_decode((string) $row->agent_ids, true));
            $kept = array_values(array_intersect($ids, $live));
            if ($kept !== $ids) {
                DB::table('plugin_apps')->where('id', $row->id)->update(['agent_ids' => json_encode($kept)]);
            }
        }
    }

    public function down(): void
    {
        // Nothing to restore: the removed chatbots no longer exist for people.
    }
};
