<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inventory_types', function (Blueprint $table) {
            $table->string('data_classification', 32)
                ->default('non_data_bearing')
                ->after('name');
        });

        $dataBearingPatterns = [
            'aio',
            'cell phone',
            'chrome box',
            'chromebook',
            'desktop',
            'drive',
            'firewall',
            'hard drive',
            'hdd',
            'imac',
            'ipad',
            'laptop',
            'loose drive',
            'mac ',
            'macbook',
            'networking',
            'phone',
            'router',
            'server',
            'ssd',
            'surface',
            'switch',
            'tablet',
            'tape drive',
            'tower server',
            'unifi',
            'wap',
            'workstation',
        ];

        $rows = DB::table('inventory_types')
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->get(['id', 'name']);

        $dataBearing = [];
        $nonDataBearing = [];

        foreach ($rows as $row) {
            $name = strtolower((string) $row->name);
            $isDataBearing = false;

            foreach ($dataBearingPatterns as $pattern) {
                if (str_contains($name, $pattern)) {
                    $isDataBearing = true;
                    break;
                }
            }

            if ($isDataBearing) {
                $dataBearing[] = $row;
            } else {
                $nonDataBearing[] = $row;
            }
        }

        $sort = 1;
        foreach ($dataBearing as $row) {
            DB::table('inventory_types')
                ->where('id', $row->id)
                ->update([
                    'data_classification' => 'data_bearing',
                    'sort_order' => $sort++,
                    'updated_at' => now(),
                ]);
        }

        $sort = 1;
        foreach ($nonDataBearing as $row) {
            DB::table('inventory_types')
                ->where('id', $row->id)
                ->update([
                    'data_classification' => 'non_data_bearing',
                    'sort_order' => $sort++,
                    'updated_at' => now(),
                ]);
        }
    }

    public function down(): void
    {
        Schema::table('inventory_types', function (Blueprint $table) {
            $table->dropColumn('data_classification');
        });
    }
};
