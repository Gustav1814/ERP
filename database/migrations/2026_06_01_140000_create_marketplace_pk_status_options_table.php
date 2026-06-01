<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marketplace_pk_status_options', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        $now = now();
        foreach ([
            'FBA Listing Created',
            'FBM Listing Created',
            'Other Markets - listed',
            'eBay with Issues',
            'Move to Recycle',
            'UAE',
            'Sold Wholesale',
        ] as $index => $name) {
            DB::table('marketplace_pk_status_options')->insert([
                'name' => $name,
                'sort_order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('marketplace_pk_status_options');
    }
};
