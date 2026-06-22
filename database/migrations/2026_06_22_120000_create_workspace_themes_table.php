<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workspace_themes', function (Blueprint $table) {
            $table->id();
            $table->string('accent_id', 32)->default('sapphire');
            $table->string('theme_mode', 8)->default('light');
            $table->timestamps();
        });

        DB::table('workspace_themes')->insert([
            'id' => 1,
            'accent_id' => 'sapphire',
            'theme_mode' => 'light',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('workspace_themes');
    }
};
