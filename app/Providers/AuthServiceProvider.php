<?php

namespace App\Providers;

use Illuminate\Support\Facades\Gate;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The model to policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        //
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        // Super Admin implicitly passes every permission/gate check, including any added later.
        Gate::before(function ($user) {
            if (method_exists($user, 'hasRole') && ($user->hasRole('Super Admin', 'sanctum') || $user->hasRole('Super Admin'))) {
                return true;
            }

            return null;
        });
    }
}
