<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('erp_order_manual_details')) {
            return;
        }

        Schema::create('erp_order_manual_details', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->unique()->constrained('erp_orders')->cascadeOnDelete();
            $table->text('summary')->nullable();
            $table->text('notes')->nullable();
            $table->boolean('services_selection_locked')->default(false);
            $table->timestamp('services_selection_locked_at')->nullable();
            $table->unsignedBigInteger('services_selection_locked_by_id')->nullable();
            $table->string('services_selection_locked_by_name', 150)->nullable();
            $table->string('services_selection_locked_by_email', 190)->nullable();
            $table->timestamps();
        });

        Schema::create('erp_order_manual_services', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->string('service_type', 40);
            $table->string('service_name', 190);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->unique(['erp_order_id', 'service_type', 'service_name'], 'erp_order_manual_services_unique');
            $table->index(['service_type', 'service_name'], 'erp_manual_services_type_name_idx');
        });

        Schema::create('erp_order_inventory_details', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->unique()->constrained('erp_orders')->cascadeOnDelete();
            $table->string('pickup_by', 150)->nullable();
            $table->string('tracking_number', 150)->nullable();
            $table->string('account_manager', 150)->nullable();
            $table->date('delivered_date')->nullable();
            $table->longText('bol')->nullable();
            $table->string('summary_layout', 80)->nullable();
            $table->timestamp('summary_table_updated_at')->nullable();
            $table->timestamp('summary_table_locked_at')->nullable();
            $table->unsignedBigInteger('summary_table_locked_by_id')->nullable();
            $table->string('summary_table_locked_by_name', 150)->nullable();
            $table->string('summary_table_locked_by_email', 190)->nullable();
            $table->string('rough_summary_weight_mode', 40)->nullable();
            $table->timestamp('rough_summary_locked_at')->nullable();
            $table->unsignedBigInteger('rough_summary_locked_by_id')->nullable();
            $table->string('rough_summary_locked_by_name', 150)->nullable();
            $table->string('rough_summary_locked_by_email', 190)->nullable();
            $table->timestamps();

            $table->index('account_manager');
            $table->index('pickup_by');
            $table->index('delivered_date');
        });

        Schema::create('erp_order_inventory_summary_rows', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->foreignId('company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->string('source_order_id', 100)->nullable();
            $table->string('source_kind', 40)->default('summary_table');
            $table->unsignedInteger('row_index')->default(0);
            $table->string('inventory_type', 150)->nullable();
            $table->string('inventory_number', 80)->nullable();
            $table->string('data_classification', 40)->nullable();
            $table->string('order_id', 150)->nullable();
            $table->string('location', 150)->nullable();
            $table->string('part_number', 150)->nullable();
            $table->string('device_type', 150)->nullable();
            $table->string('serial_number', 150)->nullable();
            $table->string('model_type', 200)->nullable();
            $table->string('processor', 200)->nullable();
            $table->string('gpu', 200)->nullable();
            $table->string('ram', 100)->nullable();
            $table->string('storage', 200)->nullable();
            $table->string('os', 150)->nullable();
            $table->string('battery_health', 100)->nullable();
            $table->string('display', 150)->nullable();
            $table->string('touch', 40)->nullable();
            $table->string('cosmetic_condition_grade', 80)->nullable();
            $table->text('notes')->nullable();
            $table->boolean('data_wipe_enabled')->default(false);
            $table->string('data_wipe_calendar', 64)->nullable();
            $table->string('hdd_model', 200)->nullable();
            $table->string('hdd_serial_number', 200)->nullable();
            $table->string('secondary_hdd_model', 200)->nullable();
            $table->string('secondary_hdd_serial_number', 200)->nullable();
            $table->string('next_step', 150)->nullable();
            $table->string('pk_status', 120)->nullable();
            $table->date('pk_date')->nullable();
            $table->string('asin', 80)->nullable();
            $table->text('pk_team_notes')->nullable();
            $table->timestamp('marketplace_pushed_at')->nullable();
            $table->string('marketplace_pushed_by', 190)->nullable();
            $table->timestamp('marketplace_processed_at')->nullable();
            $table->string('marketplace_processed_by', 190)->nullable();
            $table->string('marketplace_shipment_id', 120)->nullable();
            $table->date('marketplace_shipment_date')->nullable();
            $table->string('marketplace_listing_status', 120)->nullable();
            $table->string('marketplace_listed_type', 80)->nullable();
            $table->timestamp('marketplace_listed_at')->nullable();
            $table->timestamps();

            $table->unique(['erp_order_id', 'source_kind', 'row_index'], 'erp_order_summary_row_position_unique');
            $table->index(['company_id', 'data_classification'], 'erp_summary_rows_company_class_idx');
            $table->index('device_type');
            $table->index('serial_number');
            $table->index('source_order_id');
            $table->index('marketplace_pushed_at');
            $table->index('marketplace_processed_at');
        });

        Schema::create('erp_order_summary_row_marketplace_adjustments', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('summary_row_id');
            $table->string('adjustment_id', 80)->nullable();
            $table->string('label', 120)->nullable();
            $table->text('value')->nullable();
            $table->boolean('enabled')->default(false);
            $table->boolean('custom')->default(false);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->foreign('summary_row_id', 'erp_summary_adjustments_row_fk')
                ->references('id')
                ->on('erp_order_inventory_summary_rows')
                ->cascadeOnDelete();
            $table->index(['summary_row_id', 'position'], 'erp_order_summary_row_adjustments_position_index');
        });

        Schema::create('erp_order_summary_row_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('summary_row_id')->constrained('erp_order_inventory_summary_rows')->cascadeOnDelete();
            $table->string('media_type', 40)->default('picture');
            $table->string('name', 255)->nullable();
            $table->string('path', 500)->nullable();
            $table->text('url')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->index(['summary_row_id', 'media_type'], 'erp_order_summary_row_media_type_index');
        });

        Schema::create('erp_order_simple_summary_rows', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->unsignedInteger('row_index')->default(0);
            $table->string('order_number', 150)->nullable();
            $table->string('device_type', 150)->nullable();
            $table->string('data_classification', 40)->nullable();
            $table->string('count', 80)->nullable();
            $table->string('weight_lbs', 80)->nullable();
            $table->timestamps();

            $table->unique(['erp_order_id', 'row_index'], 'erp_order_simple_summary_position_unique');
            $table->index('device_type');
        });

        Schema::create('erp_order_rough_summary_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->unsignedInteger('line_index')->default(0);
            $table->string('device_type', 150)->nullable();
            $table->string('data_classification', 40)->nullable();
            $table->string('count', 80)->nullable();
            $table->string('weight_lbs', 80)->nullable();
            $table->string('weight_mode', 40)->nullable();
            $table->timestamps();

            $table->unique(['erp_order_id', 'line_index'], 'erp_order_rough_summary_position_unique');
            $table->index('device_type');
        });

        Schema::create('erp_order_certificates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->unsignedInteger('position')->default(0);
            $table->string('name', 255)->nullable();
            $table->string('path', 500)->nullable();
            $table->text('url')->nullable();
            $table->timestamps();

            $table->index(['erp_order_id', 'position'], 'erp_order_certificates_order_position_idx');
            $table->index('path');
        });

        Schema::create('erp_order_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->string('media_type', 40);
            $table->unsignedInteger('position')->default(0);
            $table->string('name', 255)->nullable();
            $table->string('path', 500)->nullable();
            $table->text('url')->nullable();
            $table->timestamps();

            $table->index(['erp_order_id', 'media_type', 'position'], 'erp_order_media_type_position_index');
            $table->index('path');
        });

        Schema::create('erp_order_payload_attributes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->string('payload_source', 40)->default('crm_payload');
            $table->string('path', 500);
            $table->string('path_hash', 64);
            $table->string('value_type', 40);
            $table->longText('value_text')->nullable();
            $table->decimal('value_number', 18, 4)->nullable();
            $table->boolean('value_boolean')->nullable();
            $table->timestamps();

            $table->unique(['erp_order_id', 'payload_source', 'path_hash'], 'erp_order_payload_attribute_unique');
            $table->index(['payload_source', 'value_type'], 'erp_payload_attributes_source_type_idx');
        });

        Schema::create('erp_order_status_tracks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->constrained('erp_orders')->cascadeOnDelete();
            $table->string('track', 80);
            $table->string('status', 120)->nullable();
            $table->timestamp('updated_at_from_payload')->nullable();
            $table->unsignedBigInteger('updated_by_id')->nullable();
            $table->string('updated_by_name', 150)->nullable();
            $table->string('updated_by_email', 190)->nullable();
            $table->timestamps();

            $table->unique(['erp_order_id', 'track'], 'erp_order_status_tracks_order_track_unique');
            $table->index(['track', 'status'], 'erp_order_status_tracks_track_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('erp_order_status_tracks');
        Schema::dropIfExists('erp_order_payload_attributes');
        Schema::dropIfExists('erp_order_media');
        Schema::dropIfExists('erp_order_certificates');
        Schema::dropIfExists('erp_order_rough_summary_lines');
        Schema::dropIfExists('erp_order_simple_summary_rows');
        Schema::dropIfExists('erp_order_summary_row_media');
        Schema::dropIfExists('erp_order_summary_row_marketplace_adjustments');
        Schema::dropIfExists('erp_order_inventory_summary_rows');
        Schema::dropIfExists('erp_order_inventory_details');
        Schema::dropIfExists('erp_order_manual_services');
        Schema::dropIfExists('erp_order_manual_details');
    }
};
