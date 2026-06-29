<?php

namespace App\Models\Crm;

use App\Casts\SafeErpOrderStatusCast;
use App\Services\Crm\OrderRelationalPayloadService;
use App\Services\Crm\OrderRelationalSyncService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ErpOrder extends Model
{
    use HasFactory, SoftDeletes;

    private const VIRTUAL_RELATIONAL_ATTRIBUTES = [
        'attachments_json',
        'pickup_photos_json',
        'lead_images_json',
        'crm_payload_json',
        'statuses',
        'current_statuses',
    ];

    private array $virtualRelationalAttributes = [];

    protected $fillable = [
        'company_id',
        'company_user_id',
        'billing_address_id',
        'pickup_address_id',
        'pickup_inbound_source',
        'pickup_inbound_count',
        'pickup_total_weight_lbs',
        'pickup_photos_json',
        'lead_images_json',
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
        'estimate_value' => 'float',
        'pickup_inbound_count' => 'integer',
        'pickup_total_weight_lbs' => 'float',
        'pickup_cost' => 'float',
        'status' => SafeErpOrderStatusCast::class,
        'start_date' => 'date:Y-m-d',
        'pickup_date' => 'date:Y-m-d',
        'serialization_pending_at' => 'datetime',
        'picked_up_at' => 'datetime',
        'marketplace_pushed_at' => 'datetime',
    ];

    public function setAttribute($key, $value)
    {
        if (in_array($key, self::VIRTUAL_RELATIONAL_ATTRIBUTES, true)) {
            $this->virtualRelationalAttributes[$key] = $value;
            $this->attributes[$key] = $value;

            return $this;
        }

        return parent::setAttribute($key, $value);
    }

    public function getAttribute($key)
    {
        if (is_string($key) && in_array($key, self::VIRTUAL_RELATIONAL_ATTRIBUTES, true)) {
            return $this->virtualRelationalAttributes[$key] ?? $this->relationalAttributeValue($key);
        }

        return parent::getAttribute($key);
    }

    public function hasVirtualRelationalAttribute(string $key): bool
    {
        return array_key_exists($key, $this->virtualRelationalAttributes);
    }

    public function save(array $options = [])
    {
        $hasVirtualChanges = $this->virtualRelationalAttributes !== [];
        $hasRealChanges = collect($this->getDirty())
            ->except(self::VIRTUAL_RELATIONAL_ATTRIBUTES)
            ->isNotEmpty();
        $virtualAttributeBackup = [];
        foreach (self::VIRTUAL_RELATIONAL_ATTRIBUTES as $key) {
            if (array_key_exists($key, $this->attributes)) {
                $virtualAttributeBackup[$key] = $this->attributes[$key];
                unset($this->attributes[$key]);
            }
        }

        $saved = parent::save($options);

        foreach ($virtualAttributeBackup as $key => $value) {
            $this->attributes[$key] = $value;
        }

        if ($saved && $hasVirtualChanges) {
            OrderRelationalSyncService::syncFromOrder($this);
        }

        return $saved;
    }

    private function relationalAttributeValue(string $key): mixed
    {
        if (! $this->exists || ! Schema::hasTable('erp_order_flat_payloads')) {
            return parent::getAttribute($key);
        }

        return match ($key) {
            'crm_payload_json' => OrderRelationalPayloadService::payloadForOrder($this),
            'pickup_photos_json' => $this->orderMediaRows('pickup_photo'),
            'lead_images_json' => $this->orderMediaRows('lead_image'),
            'attachments_json' => $this->orderMediaRows('attachment'),
            'current_statuses' => $this->currentStatusRows(),
            'statuses' => array_values(array_filter(array_unique($this->currentStatusRows()))),
            default => parent::getAttribute($key),
        };
    }

    private function orderMediaRows(string $type): array
    {
        if (! Schema::hasTable('erp_order_media')) {
            return [];
        }

        return DB::table('erp_order_media')
            ->where('erp_order_id', $this->id)
            ->where('media_type', $type)
            ->orderBy('position')
            ->get()
            ->map(fn ($row) => [
                'name' => $row->name,
                'path' => $row->path,
                'url' => $row->url,
            ])
            ->values()
            ->all();
    }

    private function currentStatusRows(): array
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        return DB::table('erp_order_status_tracks')
            ->where('erp_order_id', $this->id)
            ->pluck('status', 'track')
            ->filter(fn ($status) => $status !== null && $status !== '')
            ->all();
    }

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

    public function scopeForCompany(Builder $query, int $companyId): Builder
    {
        return $query->where($this->qualifyColumn('company_id'), $companyId);
    }
}
