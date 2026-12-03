<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('high_scores', 'ip_address')) {
            Schema::table('high_scores', function (Blueprint $table) {
                $table->text('ip_address')->nullable();
            });
        }
    }

    public function down(): void
    {
        // Retain stored data and any pre-existing column when rolling back application code.
    }
};
