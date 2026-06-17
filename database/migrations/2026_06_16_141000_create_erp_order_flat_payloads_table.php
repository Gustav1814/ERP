<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('erp_order_flat_payloads')) {
            return;
        }

        Schema::create('erp_order_flat_payloads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('erp_order_id')->unique()->constrained('erp_orders')->cascadeOnDelete();

            $table->string('source_system', 120)->nullable();
            $table->unsignedBigInteger('source_lead_id')->nullable();
            $table->string('source_order_id', 120)->nullable();

            $table->string('order_title', 255)->nullable();
            $table->string('order_status', 120)->nullable();
            $table->longText('order_message')->nullable();
            $table->string('order_quantity', 120)->nullable();
            $table->decimal('order_estimate_value', 12, 2)->nullable();
            $table->decimal('order_pickup_cost', 12, 2)->nullable();
            $table->string('order_pickup_cost_status', 120)->nullable();
            $table->string('order_qualify_status', 120)->nullable();
            $table->string('order_type_of_equipment', 500)->nullable();
            $table->string('order_data_destruction_type', 120)->nullable();

            $table->string('company_name', 255)->nullable();
            $table->string('company_primary_contact_name', 190)->nullable();
            $table->string('company_primary_email', 190)->nullable();
            $table->string('company_primary_phone', 80)->nullable();
            $table->string('company_customer_type', 120)->nullable();
            $table->string('company_lead_channel', 120)->nullable();
            $table->string('company_hear_about_us', 190)->nullable();

            $table->date('schedule_start_date')->nullable();
            $table->date('schedule_pickup_date')->nullable();

            $table->string('company_binding_mode', 80)->nullable();

            $table->text('pickup_address_line1')->nullable();
            $table->text('pickup_address_line2')->nullable();
            $table->string('pickup_address_city', 120)->nullable();
            $table->string('pickup_address_state', 120)->nullable();
            $table->string('pickup_address_zip', 255)->nullable();
            $table->string('pickup_address_country', 120)->nullable();

            $table->text('billing_address_line1')->nullable();
            $table->text('billing_address_line2')->nullable();
            $table->string('billing_address_city', 120)->nullable();
            $table->string('billing_address_state', 120)->nullable();
            $table->string('billing_address_zip', 255)->nullable();
            $table->string('billing_address_country', 120)->nullable();

            $table->text('manual_summary')->nullable();
            $table->text('manual_notes')->nullable();
            $table->text('manual_services_text')->nullable();
            $table->text('manual_serialization_services_text')->nullable();
            $table->timestamp('manual_services_selection_updated_at')->nullable();
            $table->unsignedBigInteger('manual_services_selection_updated_by_id')->nullable();
            $table->string('manual_services_selection_updated_by_name', 150)->nullable();
            $table->string('manual_services_selection_updated_by_email', 190)->nullable();
            $table->boolean('manual_services_selection_locked')->default(false);
            $table->timestamp('manual_services_selection_locked_at')->nullable();
            $table->unsignedBigInteger('manual_services_selection_locked_by_id')->nullable();
            $table->string('manual_services_selection_locked_by_name', 150)->nullable();
            $table->string('manual_services_selection_locked_by_email', 190)->nullable();

            $table->timestamps();

            $table->index('source_order_id');
            $table->index('source_lead_id');
            $table->index('company_primary_email');
            $table->index('schedule_pickup_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('erp_order_flat_payloads');
    }
};
