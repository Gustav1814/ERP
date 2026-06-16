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
        Schema::create('devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->foreignId('company_id')->constrained('companies');
            $table->string('source_order_id', 100)->nullable();
            $table->string('device_type', 150)->nullable();
            $table->string('serial_number', 150)->nullable();
            $table->string('model_type', 200)->nullable();
            $table->string('part_number', 150)->nullable();
            $table->string('location', 150)->nullable();
            $table->string('processor', 200)->nullable();
            $table->string('gpu', 200)->nullable();
            $table->string('ram', 100)->nullable();
            $table->string('storage', 200)->nullable();
            $table->string('os', 150)->nullable();
            $table->string('battery_health', 100)->nullable();
            $table->string('display', 150)->nullable();
            $table->string('touch', 20)->nullable();
            $table->string('cosmetic_condition_grade', 50)->nullable();
            $table->text('notes')->nullable();
            $table->boolean('data_wipe_enabled')->default(false);
            $table->string('data_wipe_calendar', 64)->nullable();
            $table->string('hdd_model', 200)->nullable();
            $table->string('hdd_serial_number', 200)->nullable();
            $table->string('secondary_hdd_model', 200)->nullable();
            $table->string('secondary_hdd_serial_number', 200)->nullable();
            $table->string('next_step', 150)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index('device_type');
            $table->index('company_id');
            $table->index(['erp_order_id', 'source_order_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('devices');
    }
};
