<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('next_step_options', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120)->unique();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        $now = now();
        foreach ([
            'Clean',
            'Other Markets',
            'eBay w/Issue',
            'USA Repair',
            'Dubai Repair',
            'Recycle',
            'Unknown',
            'Whole Sale',
            'Pending Support',
        ] as $index => $name) {
            DB::table('next_step_options')->insert([
                'name' => $name,
                'sort_order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('next_step_options');
    }
};
