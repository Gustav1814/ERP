<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $rows = DB::table('inventory_types')
            ->whereNull('deleted_at')
            ->orderBy('name')
            ->get(['id', 'name']);

        $grouped = [
            'data_bearing' => [],
            'non_data_bearing' => [],
        ];

        foreach ($rows as $row) {
            $classification = $this->classificationForName((string) $row->name);
            $grouped[$classification][] = $row;
        }

        foreach ($grouped as $classification => $items) {
            $sort = 1;
            foreach ($items as $row) {
                DB::table('inventory_types')
                    ->where('id', $row->id)
                    ->update([
                        'data_classification' => $classification,
                        'sort_order' => $sort++,
                        'updated_at' => now(),
                    ]);
            }
        }
    }

    public function down(): void
    {
        // Keep the column values as-is; the previous migration recreates the field.
    }

    private function classificationForName(string $name): string
    {
        $normalized = strtolower($name);

        $nonDataPatterns = [
            'battery',
            'batteries',
            'cable',
            'charger',
            'charging',
            'dimensions',
            'dock',
            'headset',
            'keyboard',
            'monitor',
            'mouse',
            'power',
            'printer',
            'projector',
            'ram',
            'rack',
            'screen',
            'speaker',
            'stand',
            'toner',
            'tv',
            'ups',
            'wires',
        ];

        foreach ($nonDataPatterns as $pattern) {
            if (str_contains($normalized, $pattern)) {
                return 'non_data_bearing';
            }
        }

        $dataPatterns = [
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

        foreach ($dataPatterns as $pattern) {
            if (str_contains($normalized, $pattern)) {
                return 'data_bearing';
            }
        }

        return 'non_data_bearing';
    }
};
