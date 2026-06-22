<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkspaceTheme;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class WorkspaceThemeController extends Controller
{
    public function show()
    {
        $theme = WorkspaceTheme::current();

        return response()->json([
            'status' => 'ok',
            'data' => [
                'accent_id' => WorkspaceTheme::normalizeAccentId($theme->accent_id),
                'theme_mode' => WorkspaceTheme::normalizeThemeMode($theme->theme_mode),
            ],
        ]);
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'accent_id' => ['required', 'string', Rule::in(WorkspaceTheme::ACCENT_IDS)],
            'theme_mode' => ['required', 'string', Rule::in(WorkspaceTheme::THEME_MODES)],
        ]);

        $theme = WorkspaceTheme::current();
        $theme->fill([
            'accent_id' => WorkspaceTheme::normalizeAccentId($data['accent_id']),
            'theme_mode' => WorkspaceTheme::normalizeThemeMode($data['theme_mode']),
        ]);
        $theme->save();

        return response()->json([
            'status' => 'ok',
            'data' => [
                'accent_id' => $theme->accent_id,
                'theme_mode' => $theme->theme_mode,
            ],
        ]);
    }
}
