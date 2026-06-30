<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class MarketplaceProcessedRowsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if (
            ! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_processed_at')
        ) {
            return response()->json([
                'data' => [],
                'meta' => $this->emptyMeta(),
            ]);
        }

        $stage = $request->input('stage', 'processed');
        $search = mb_strtolower(trim((string) $request->input('search', '')));
        $listedType = trim((string) $request->input('listed_type', ''));
        $perPage = max(1, min((int) $request->input('per_page', 50), 200));

        $baseQuery = $this->baseQuery();
        $this->applyStageFilter($baseQuery, $stage);
        $this->applySearchFilter($baseQuery, $search);

        $countQuery = clone $baseQuery;
        $stageTotal = (int) $countQuery->count();
        $uniqueOrders = (int) (clone $baseQuery)->distinct()->count('rows.erp_order_id');

        $tabCounts = null;
        if ($stage === 'listed' || $stage === 'sold') {
            $tabCounts = $this->computeTabCounts(clone $baseQuery);
        }

        $listQuery = clone $baseQuery;
        if (($stage === 'listed' || $stage === 'sold') && $listedType !== '' && $listedType !== 'all') {
            $listQuery->where('rows.marketplace_listed_type', $listedType);
        }

        $paginated = (clone $listQuery)
            ->select([
                'rows.id',
                'rows.erp_order_id',
                'rows.company_id',
                'rows.source_order_id',
                'rows.inventory_type',
                'rows.inventory_number',
                'rows.order_id',
                'rows.device_type',
                'rows.serial_number',
                'rows.model_type',
                'rows.part_number',
                'rows.location',
                'rows.processor',
                'rows.gpu',
                'rows.ram',
                'rows.storage',
                'rows.os',
                'rows.battery_health',
                'rows.display',
                'rows.touch',
                'rows.cosmetic_condition_grade',
                'rows.notes',
                'rows.data_wipe_enabled',
                'rows.data_wipe_calendar',
                'rows.erasure_method_1',
                'rows.erasure_result_1',
                'rows.hdd_model',
                'rows.hdd_serial_number',
                'rows.secondary_hdd_model',
                'rows.secondary_hdd_serial_number',
                'rows.next_step',
                'rows.returns_next_step',
                'rows.returns_notes',
                'rows.pk_status',
                'rows.pk_date',
                'rows.asin',
                'rows.pk_team_notes',
                'rows.marketplace_pushed_at',
                'rows.marketplace_pushed_by',
                'rows.marketplace_processed_at',
                'rows.marketplace_processed_by',
                'rows.marketplace_shipment_id',
                'rows.marketplace_shipment_date',
                'rows.marketplace_listing_status',
                'rows.marketplace_listed_type',
                'rows.marketplace_listed_at',
                'rows.returned',
                'rows.returned_date',
                'rows.return_count',
                'rows.pulled',
                'rows.lost',
                'orders.source_order_id as order_source_order_id',
                'orders.title as order_title',
                'companies.name as company_name',
            ])
            ->orderByDesc('rows.marketplace_processed_at')
            ->orderByDesc('rows.id')
            ->paginate($perPage);

        $items = collect($paginated->items())->map(fn ($row) => $this->mapRow($row))->all();

        $meta = [
            'current_page' => $paginated->currentPage(),
            'per_page' => $paginated->perPage(),
            'total' => $paginated->total(),
            'last_page' => $paginated->lastPage(),
            'stage_total' => $stageTotal,
            'unique_orders' => $uniqueOrders,
        ];
        if ($tabCounts !== null) {
            $meta['tab_counts'] = $tabCounts;
        }

        return response()->json([
            'data' => $items,
            'meta' => $meta,
        ]);
    }

    private function baseQuery(): Builder
    {
        return DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies as companies', 'companies.id', '=', 'rows.company_id')
            ->whereNotNull('rows.marketplace_processed_at')
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary'])
            ->whereNull('orders.deleted_at');
    }

    private function applyStageFilter(Builder $query, string $stage): void
    {
        if ($stage === 'processed') {
            $this->excludeLostRows($query);
            $query->where(function ($q): void {
                $q->whereNull('rows.marketplace_listing_status')
                    ->orWhere('rows.marketplace_listing_status', '')
                    ->orWhereRaw("LOWER(TRIM(rows.marketplace_listing_status)) NOT IN ('active listing', 'sold')");
            });

            return;
        }

        if ($stage === 'listed') {
            $query->whereRaw("LOWER(TRIM(rows.marketplace_listing_status)) = 'active listing'");
            $this->excludeActiveReturns($query);

            return;
        }

        if ($stage === 'sold') {
            $query->whereRaw("LOWER(TRIM(rows.marketplace_listing_status)) = 'sold'");
        }

        if ($stage === 'lost') {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'lost')) {
                $query->where('rows.lost', 1);
            } else {
                $query->whereRaw('1 = 0');
            }
        }
    }

    private function excludeLostRows(Builder $query): void
    {
        if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'lost')) {
            return;
        }

        $query->where(function ($builder): void {
            $builder->where('rows.lost', 0)->orWhereNull('rows.lost');
        });
    }

    private function excludeActiveReturns(Builder $query): void
    {
        if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')) {
            return;
        }

        $query->where(function ($builder): void {
            $builder->where('rows.returned', 0)->orWhereNull('rows.returned');
        });
    }

    private function applySearchFilter(Builder $query, string $search): void
    {
        if ($search === '') {
            return;
        }

        $term = '%'.$search.'%';
        $query->where(function ($builder) use ($term): void {
            $builder
                ->where('rows.order_id', 'like', $term)
                ->orWhere('rows.source_order_id', 'like', $term)
                ->orWhere('rows.serial_number', 'like', $term)
                ->orWhere('rows.model_type', 'like', $term)
                ->orWhere('rows.device_type', 'like', $term)
                ->orWhere('rows.part_number', 'like', $term)
                ->orWhere('rows.location', 'like', $term)
                ->orWhere('rows.pk_status', 'like', $term)
                ->orWhere('rows.asin', 'like', $term)
                ->orWhere('rows.marketplace_shipment_id', 'like', $term)
                ->orWhere('rows.marketplace_listing_status', 'like', $term)
                ->orWhere('rows.marketplace_listed_type', 'like', $term)
                ->orWhere('orders.source_order_id', 'like', $term)
                ->orWhere('orders.title', 'like', $term)
                ->orWhere('companies.name', 'like', $term);
        });
    }

    /**
     * @return array{all: int, by_type: array<string, int>}
     */
    private function computeTabCounts(Builder $query): array
    {
        $rows = $query
            ->select(['rows.marketplace_listed_type'])
            ->get();

        $byType = [];
        $all = 0;
        foreach ($rows as $row) {
            $all++;
            $type = $this->normalizeListedType((string) ($row->marketplace_listed_type ?? ''));
            if ($type !== '') {
                $byType[$type] = ($byType[$type] ?? 0) + 1;
            }
        }

        return ['all' => $all, 'by_type' => $byType];
    }

    private function normalizeListedType(string $value): string
    {
        $trimmed = trim($value);
        if ($trimmed === '' || $trimmed === '—') {
            return '';
        }
        $lower = mb_strtolower($trimmed);
        if ($lower === 'fba') {
            return 'FBA';
        }
        if ($lower === 'fbm') {
            return 'FBM';
        }
        if (in_array($lower, ['ebay/others', 'ebay others', 'ebay'], true)) {
            return 'eBay/Others';
        }

        return $trimmed;
    }

    private function mapRow(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'erp_order_id' => (int) $row->erp_order_id,
            'company_id' => $row->company_id !== null ? (int) $row->company_id : null,
            'company_name' => $row->company_name ?? '',
            'order_source_order_id' => $row->order_source_order_id ?? '',
            'order_title' => $row->order_title ?? '',
            'summary' => [
                'order_id' => $row->order_id ?? '',
                'device_type' => $row->device_type ?? '',
                'serial_number' => $row->serial_number ?? '',
                'location' => $row->location ?? '',
                'part_number' => $row->part_number ?? '',
                'model_type' => $row->model_type ?? '',
                'processor' => $row->processor ?? '',
                'gpu' => $row->gpu ?? '',
                'ram' => $row->ram ?? '',
                'storage' => $row->storage ?? '',
                'os' => $row->os ?? '',
                'battery_health' => $row->battery_health ?? '',
                'display' => $row->display ?? '',
                'touch' => $row->touch ?? '',
                'cosmetic_condition_grade' => $row->cosmetic_condition_grade ?? '',
                'notes' => $row->notes ?? '',
                'data_wipe_enabled' => (bool) ($row->data_wipe_enabled ?? false),
                'data_wipe_calendar' => $row->data_wipe_calendar ?? '',
                'erasure_method_1' => $row->erasure_method_1 ?? '',
                'erasure_result_1' => $row->erasure_result_1 ?? '',
                'hdd_model' => $row->hdd_model ?? '',
                'hdd_serial_number' => $row->hdd_serial_number ?? '',
                'secondary_hdd_model' => $row->secondary_hdd_model ?? '',
                'secondary_hdd_serial_number' => $row->secondary_hdd_serial_number ?? '',
                'next_step' => $row->next_step ?? '',
                'returns_next_step' => $row->returns_next_step ?? '',
                'returns_notes' => $row->returns_notes ?? '',
                'pk_status' => $row->pk_status ?? '',
                'pk_date' => $row->pk_date ?? '',
                'asin' => $row->asin ?? '',
                'pk_team_notes' => $row->pk_team_notes ?? '',
                'marketplace_pushed_at' => $row->marketplace_pushed_at ?? '',
                'marketplace_pushed_by' => $row->marketplace_pushed_by ?? '',
                'marketplace_processed_at' => $row->marketplace_processed_at ?? '',
                'marketplace_processed_by' => $row->marketplace_processed_by ?? '',
                'marketplace_shipment_id' => $row->marketplace_shipment_id ?? '',
                'marketplace_shipment_date' => $row->marketplace_shipment_date ?? '',
                'marketplace_listing_status' => $row->marketplace_listing_status ?? '',
                'marketplace_listed_type' => $row->marketplace_listed_type ?? '',
                'marketplace_listed_at' => $row->marketplace_listed_at ?? '',
                'returned' => (int) ($row->returned ?? 0),
                'returned_date' => $row->returned_date ?? '',
                'return_count' => (int) ($row->return_count ?? 0),
                'pulled' => (int) ($row->pulled ?? 0),
                'lost' => (int) ($row->lost ?? 0),
            ],
            'inventory_type' => $row->inventory_type ?? '',
            'inventory_number' => $row->inventory_number ?? '',
        ];
    }

    private function emptyMeta(): array
    {
        return [
            'current_page' => 1,
            'per_page' => 50,
            'total' => 0,
            'last_page' => 1,
            'stage_total' => 0,
            'unique_orders' => 0,
        ];
    }
}
