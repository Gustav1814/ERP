<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Spatie\Permission\Models\Role;

class NotificationScenario extends Model
{
    protected $fillable = [
        'slug',
        'name',
        'title_template',
        'body_template',
        'trigger_type',
        'sla_track',
        'sla_status',
        'sla_business_days',
        'is_system',
        'is_enabled',
        'notify_admin',
    ];

    protected $casts = [
        'is_system' => 'boolean',
        'is_enabled' => 'boolean',
        'notify_admin' => 'boolean',
        'sla_business_days' => 'integer',
    ];

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'notification_scenario_roles');
    }
}
