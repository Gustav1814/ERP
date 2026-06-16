<?php

namespace App\Models\Crm;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Device extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'erp_order_id',
        'company_id',
        'source_order_id',
        'device_type',
        'serial_number',
        'model_type',
        'part_number',
        'location',
        'processor',
        'gpu',
        'ram',
        'storage',
        'os',
        'battery_health',
        'display',
        'touch',
        'cosmetic_condition_grade',
        'notes',
        'data_wipe_enabled',
        'data_wipe_calendar',
        'hdd_model',
        'hdd_serial_number',
        'secondary_hdd_model',
        'secondary_hdd_serial_number',
        'next_step',
    ];

    protected $casts = [
        'data_wipe_enabled' => 'boolean',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(ErpOrder::class, 'erp_order_id');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }
}
