<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('bug_reports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('title', 200);
            $table->string('location', 255);
            $table->text('description');
            $table->text('expected_result');
            $table->text('error_message')->nullable();
            $table->string('severity', 10);
            $table->string('status', 32)->default('submitted');
            $table->timestamps();
            $table->index(['user_id', 'id']);
        });
        Schema::create('bug_report_updates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('bug_report_id')->constrained()->cascadeOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->string('from_status', 32);
            $table->string('to_status', 32);
            $table->text('message')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['bug_report_id', 'id']);
        });
        Schema::create('bug_report_attachments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('bug_report_id')->constrained()->cascadeOnDelete();
            $table->string('original_name', 255);
            $table->string('storage_key', 160)->unique();
            $table->string('mime_type', 32);
            $table->unsignedBigInteger('size');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('bug_report_attachments');
        Schema::dropIfExists('bug_report_updates');
        Schema::dropIfExists('bug_reports');
    }
};
