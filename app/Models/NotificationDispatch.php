<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationDispatch extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'notification_scenario_id',
        'dedupe_key',
        'title',
        'body',
        'recipient_count',
        'metadata',
        'sent_at',
    ];

    protected $casts = [
        'metadata' => 'array',
        'sent_at' => 'datetime',
        'recipient_count' => 'integer',
    ];

    public function scenario(): BelongsTo
    {
        return $this->belongsTo(NotificationScenario::class, 'notification_scenario_id');
    }
}
