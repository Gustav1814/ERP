<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** @var list<string> */
    private const COLUMNS = [
        'cmos_test_result',
        'speaker_test_result',
        'lcd_test_result',
        'keyboard_test_result',
        'touchpad_test_result',
        'wifi_test_result',
        'battery_test_result',
        'webcam_test_result',
    ];

    public function up(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            $after = 'secondary_hdd_serial_number';
            foreach (self::COLUMNS as $column) {
                if (! Schema::hasColumn('erp_order_inventory_summary_rows', $column)) {
                    $table->string($column, 255)->nullable()->after($after);
                    $after = $column;
                }
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            foreach (self::COLUMNS as $column) {
                if (Schema::hasColumn('erp_order_inventory_summary_rows', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
