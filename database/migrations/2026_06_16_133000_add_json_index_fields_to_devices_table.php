<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->string('data_classification', 32)
                ->default('non_data_bearing')
                ->after('device_type');
            $table->string('source_section', 32)
                ->default('summary_table')
                ->after('data_classification');

            $table->index('data_classification');
            $table->index('source_section');
        });
    }

    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->dropIndex(['data_classification']);
            $table->dropIndex(['source_section']);
            $table->dropColumn(['data_classification', 'source_section']);
        });
    }
};
