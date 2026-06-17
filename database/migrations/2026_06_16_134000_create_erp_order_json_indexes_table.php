<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('erp_order_json_indexes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->unique()->constrained('erp_orders')->cascadeOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->string('source_order_id', 100)->nullable();
            $table->string('account_manager', 150)->nullable();
            $table->string('pickup_by', 150)->nullable();
            $table->date('delivered_date')->nullable();
            $table->string('summary_layout', 80)->nullable();
            $table->boolean('has_inventory_detail')->default(false);
            $table->unsignedInteger('summary_row_count')->default(0);
            $table->unsignedInteger('simple_summary_count')->default(0);
            $table->unsignedInteger('rough_summary_line_count')->default(0);
            $table->unsignedInteger('data_bearing_device_count')->default(0);
            $table->unsignedInteger('non_data_bearing_device_count')->default(0);
            $table->json('inventory_types_json')->nullable();
            $table->json('services_json')->nullable();
            $table->json('next_steps_json')->nullable();
            $table->timestamp('payload_synced_at')->nullable();
            $table->timestamps();

            $table->index('company_id');
            $table->index('source_order_id');
            $table->index('account_manager');
            $table->index('pickup_by');
            $table->index('delivered_date');
            $table->index('has_inventory_detail');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('erp_order_json_indexes');
    }
};
