<?php

namespace App\Models\Crm;

use App\Casts\SafeErpOrderStatusCast;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ErpOrder extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'company_id',
        'company_user_id',
        'billing_address_id',
        'pickup_address_id',
        'pickup_inbound_source',
        'pickup_inbound_count',
        'pickup_total_weight_lbs',
        'pickup_photos_json',
        'pickup_notes',
        'pickup_signature',
        'source_system',
        'source_lead_id',
        'source_order_id',
        'title',
        'type_of_equipment',
        'quantity',
        'estimate_value',
        'pickup_cost',
        'pickup_cost_status',
        'status',
        'statuses',
        'current_statuses',
        'qualify_status',
        'data_destruction_type',
        'message',
        'attachments_json',
        'crm_payload_json',
        'start_date',
        'pickup_date',
        'serialization_pending_at',
        'picked_up_at',
        'marketplace_pushed_at',
    ];

    protected $casts = [
        'attachments_json' => 'array',
        'pickup_photos_json' => 'array',
        'crm_payload_json' => 'array',
        'estimate_value' => 'float',
        'pickup_inbound_count' => 'integer',
        'pickup_total_weight_lbs' => 'float',
        'pickup_cost' => 'float',
        'status' => SafeErpOrderStatusCast::class,
        'statuses' => 'array',
        'current_statuses' => 'array',
        'start_date' => 'date:Y-m-d',
        'pickup_date' => 'date:Y-m-d',
        'serialization_pending_at' => 'datetime',
        'picked_up_at' => 'datetime',
        'marketplace_pushed_at' => 'datetime',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function companyUser(): BelongsTo
    {
        return $this->belongsTo(CompanyUser::class);
    }

    public function detailRows(): HasMany
    {
        return $this->hasMany(ErpOrderDetail::class, 'erp_order_id');
    }
}
