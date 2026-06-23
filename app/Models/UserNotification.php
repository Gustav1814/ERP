<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserNotification extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'notification_scenario_id',
        'scenario_slug',
        'title',
        'body',
        'link_url',
        'metadata',
        'read_at',
        'created_at',
    ];

    protected $casts = [
        'metadata' => 'array',
        'read_at' => 'datetime',
        'created_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scenario(): BelongsTo
    {
        return $this->belongsTo(NotificationScenario::class, 'notification_scenario_id');
    }
}
