<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('high_score_run_sessions', function (Blueprint $table) {
            $table->timestamp('quest_completed_at')->nullable();
        });

        Schema::table('high_scores', function (Blueprint $table) {
            $table->foreignId('run_session_id')->nullable()->unique();
        });
    }

    public function down(): void
    {
        Schema::table('high_scores', function (Blueprint $table) {
            $table->dropUnique(['run_session_id']);
            $table->dropColumn('run_session_id');
        });

        Schema::table('high_score_run_sessions', function (Blueprint $table) {
            $table->dropColumn('quest_completed_at');
        });
    }
};
