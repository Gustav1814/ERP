<?php

namespace App\Http\Middleware;

use App\Models\Crm\CompanyUser;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureCompanyPortalUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user instanceof CompanyUser) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        if (! $user->portal_enabled) {
            return response()->json(['message' => 'Portal access is disabled for this account.'], 403);
        }

        if ($user->trashed()) {
            return response()->json(['message' => 'This portal account is no longer active.'], 403);
        }

        if (! $user->tokenCan('company-portal')) {
            return response()->json(['message' => 'This token cannot access the company portal.'], 403);
        }

        if (! $user->company()->exists()) {
            return response()->json(['message' => 'This portal company is no longer active.'], 403);
        }

        return $next($request);
    }
}
