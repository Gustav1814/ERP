<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\CompanyUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class CompanyPortalSettingsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $search = trim((string) $request->input('search', ''));
        $page = max(1, (int) $request->input('page', 1));
        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $query = CompanyUser::query()
            ->with('company:id,name')
            ->whereNotNull('email')
            ->where('email', '!=', '')
            ->latest('updated_at');

        if ($search !== '') {
            $terms = preg_split('/\s+/', $search, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $query->where(function ($outer) use ($terms) {
                foreach ($terms as $term) {
                    $like = '%'.addcslashes($term, '%_\\').'%';
                    $outer->where(function ($builder) use ($like) {
                        $builder
                            ->where('name', 'like', $like)
                            ->orWhere('email', 'like', $like)
                            ->orWhere('phone', 'like', $like)
                            ->orWhere('role', 'like', $like)
                            ->orWhereHas('company', fn ($company) => $company->where('name', 'like', $like));
                    });
                }
            });
        }

        $paginator = $query->paginate($perPage, ['*'], 'page', $page);

        return response()->json([
            'data' => collect($paginator->items())
                ->map(fn (CompanyUser $user) => $this->presentUser($user))
                ->values()
                ->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function update(Request $request, CompanyUser $companyUser): JsonResponse
    {
        if (! $companyUser->email) {
            return response()->json([
                'message' => 'This contact does not have an email address. Add an email on the company record before enabling portal access.',
            ], 422);
        }

        $data = $request->validate([
            'portal_enabled' => ['sometimes', 'boolean'],
            'password' => ['nullable', 'string', 'min:8', 'max:128'],
            'generate_password' => ['sometimes', 'boolean'],
        ]);

        $generatedPassword = null;
        if (! empty($data['generate_password'])) {
            $generatedPassword = Str::password(14);
            $companyUser->password = Hash::make($generatedPassword);
        } elseif (array_key_exists('password', $data) && $data['password'] !== null && $data['password'] !== '') {
            $companyUser->password = $data['password'];
        }

        if (array_key_exists('portal_enabled', $data)) {
            $companyUser->portal_enabled = (bool) $data['portal_enabled'];
            if ($companyUser->portal_enabled && ! $companyUser->password) {
                $generatedPassword = $generatedPassword ?: Str::password(14);
                $companyUser->password = Hash::make($generatedPassword);
            }
        }

        $companyUser->save();
        $companyUser->loadMissing('company:id,name');

        $payload = [
            'data' => $this->presentUser($companyUser->fresh()),
        ];

        if ($generatedPassword) {
            $payload['generated_password'] = $generatedPassword;
        }

        return response()->json($payload);
    }

    /** @return array<string, mixed> */
    private function presentUser(CompanyUser $user): array
    {
        return [
            'id' => (int) $user->id,
            'company_id' => (int) $user->company_id,
            'company_name' => (string) ($user->company?->name ?? ''),
            'name' => (string) $user->name,
            'email' => strtolower((string) $user->email),
            'phone' => (string) ($user->phone ?? ''),
            'role' => (string) ($user->role ?? ''),
            'is_primary' => (bool) $user->is_primary,
            'portal_enabled' => (bool) $user->portal_enabled,
            'has_portal_password' => ! empty($user->password),
            'last_login_at' => optional($user->last_login_at)?->toIso8601String(),
            'updated_at' => optional($user->updated_at)?->toIso8601String(),
        ];
    }
}
