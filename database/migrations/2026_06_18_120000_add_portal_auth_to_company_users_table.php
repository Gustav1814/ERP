<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('company_users', function (Blueprint $table) {
            $table->string('password')->nullable()->after('role');
            $table->boolean('portal_enabled')->default(false)->after('password');
            $table->timestamp('last_login_at')->nullable()->after('portal_enabled');
            $table->timestamp('email_verified_at')->nullable()->after('last_login_at');
            $table->rememberToken()->after('email_verified_at');

            $table->index(['portal_enabled', 'email']);
        });
    }

    public function down(): void
    {
        Schema::table('company_users', function (Blueprint $table) {
            $table->dropIndex(['portal_enabled', 'email']);
            $table->dropRememberToken();
            $table->dropColumn([
                'password',
                'portal_enabled',
                'last_login_at',
                'email_verified_at',
            ]);
        });
    }
};
