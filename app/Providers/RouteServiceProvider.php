<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

class RouteServiceProvider extends ServiceProvider
{
    /**
     * The path to your application's "home" route.
     *
     * Typically, users are redirected here after authentication.
     *
     * @var string
     */
    public const HOME = '/home';

    /**
     * Define your route model bindings, pattern filters, and other route configuration.
     */
    public function boot(): void
    {
        RateLimiter::for('api', function (Request $request) {
            $perMinute = (int) env('ERP_API_RATE_LIMIT_PER_MINUTE', 300);
            if ($perMinute < 1) {
                $perMinute = 300;
            }

            $user = $request->user();
            $accessToken = $user?->currentAccessToken();
            $accessTokenId = $accessToken && method_exists($accessToken, 'getKey')
                ? $accessToken->getKey()
                : null;
            $actorKey = $accessTokenId
                ? 'token:'.$accessTokenId
                : ($user ? 'user:'.$user->getAuthIdentifier() : 'ip:'.$request->ip());
            $trafficType = $request->isMethodSafe() ? 'read' : 'write';

            return Limit::perMinute($perMinute)->by($actorKey.':'.$trafficType);
        });

        $this->routes(function () {
            Route::middleware('api')
                ->prefix('api')
                ->group(base_path('routes/api.php'));

            Route::middleware('web')
                ->group(base_path('routes/web.php'));
        });
    }
}
