<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkspaceTheme extends Model
{
    public const ACCENT_IDS = [
        'sapphire',
        'indigo',
        'violet',
        'cyan',
        'emerald',
        'rose',
        'sunset',
        'gold',
    ];

    public const THEME_MODES = [
        'light',
        'dark',
    ];

    protected $fillable = [
        'accent_id',
        'theme_mode',
    ];

    public static function current(): self
    {
        return static::query()->firstOrCreate(
            ['id' => 1],
            [
                'accent_id' => 'sapphire',
                'theme_mode' => 'light',
            ],
        );
    }

    public static function normalizeAccentId(?string $accentId): string
    {
        $key = strtolower(trim((string) $accentId));

        return in_array($key, self::ACCENT_IDS, true) ? $key : 'sapphire';
    }

    public static function normalizeThemeMode(?string $themeMode): string
    {
        $key = strtolower(trim((string) $themeMode));

        return in_array($key, self::THEME_MODES, true) ? $key : 'light';
    }
}
