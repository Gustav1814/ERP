<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Crm\IngestOrderRequest;
use App\Models\Crm\ErpOrder;
use App\Models\Crm\ErpOrderDetail;
use App\Services\Crm\CrmOrderIngestService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OrderIngestController extends Controller
{
    public function __construct(private readonly CrmOrderIngestService $ingestService)
    {
    }

    public function store(IngestOrderRequest $request)
    {
        $idempotencyKey = (string) $request->header('X-Idempotency-Key', '');
        $result = $this->ingestService->ingest($request->validated(), $idempotencyKey ?: null);

        if (($result['duplicated'] ?? false) === true) {
            return response()->json($result, 409);
        }

        return response()->json($result, 201);
    }

    public function show(ErpOrder $order)
    {
        return response()->json([
            'status' => 'ok',
            'data' => $order->load(['company', 'detailRows']),
        ]);
    }

    public function update(Request $request, ErpOrder $order)
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:200'],
            'type_of_equipment' => ['nullable', 'string'],
            'quantity' => ['nullable', 'string', 'max:50'],
            'estimate_value' => ['nullable', 'numeric'],
            'pickup_cost' => ['nullable', 'numeric'],
            'pickup_cost_status' => ['nullable', 'string', 'max:50'],
            'status' => ['nullable', 'string', 'max:50'],
            'qualify_status' => ['nullable', 'string', 'max:50'],
            'pickup_date' => ['nullable', 'date'],
            'start_date' => ['nullable', 'date'],
            'summary' => ['nullable', 'string'],
            'notes' => ['nullable', 'string'],
            'services' => ['nullable', 'array'],
            'services.*' => ['string', 'max:100'],
            'devices' => ['nullable', 'array'],
            'devices.*.order_seq' => ['nullable', 'string', 'max:100'],
            'devices.*.category' => ['nullable', 'string', 'max:100'],
            'devices.*.device_name' => ['nullable', 'string', 'max:200'],
            'devices.*.serial_number' => ['nullable', 'string', 'max:150'],
            'devices.*.count' => ['nullable', 'integer', 'min:1'],
            'devices.*.notes' => ['nullable', 'string'],
        ]);

        DB::transaction(function () use ($order, $data) {
            $services = collect((array) ($data['services'] ?? []))
                ->map(fn ($s) => trim((string) $s))
                ->filter()
                ->values()
                ->all();

            $summary = (string) ($data['summary'] ?? '');
            $notes = (string) ($data['notes'] ?? '');
            $combinedMessage = trim($summary.($summary !== '' && $notes !== '' ? "\n\n" : '').$notes);

            $order->update([
                'title' => $data['title'] ?? $order->title,
                'type_of_equipment' => $data['type_of_equipment'] ?? $order->type_of_equipment,
                'quantity' => $data['quantity'] ?? $order->quantity,
                'estimate_value' => $data['estimate_value'] ?? $order->estimate_value,
                'pickup_cost' => $data['pickup_cost'] ?? $order->pickup_cost,
                'pickup_cost_status' => $data['pickup_cost_status'] ?? $order->pickup_cost_status,
                'status' => $data['status'] ?? $order->status,
                'qualify_status' => $data['qualify_status'] ?? $order->qualify_status,
                'pickup_date' => $data['pickup_date'] ?? $order->pickup_date,
                'start_date' => $data['start_date'] ?? $order->start_date,
                'message' => $combinedMessage !== '' ? $combinedMessage : $order->message,
                'crm_payload_json' => array_merge((array) ($order->crm_payload_json ?? []), [
                    'manual' => [
                        'summary' => $summary,
                        'notes' => $notes,
                        'services' => $services,
                    ],
                ]),
            ]);

            if (array_key_exists('devices', $data)) {
                ErpOrderDetail::query()->where('erp_order_id', $order->id)->delete();
                foreach ((array) $data['devices'] as $idx => $device) {
                    $name = trim((string) ($device['device_name'] ?? ''));
                    $category = trim((string) ($device['category'] ?? ''));
                    $serial = trim((string) ($device['serial_number'] ?? ''));
                    $count = (int) ($device['count'] ?? 1);
                    if ($name === '' && $category === '' && $serial === '') {
                        continue;
                    }
                    ErpOrderDetail::query()->create([
                        'erp_order_id' => $order->id,
                        'order_seq' => (string) (($device['order_seq'] ?? '') ?: ('ITEM-'.($idx + 1))),
                        'pk_status' => $order->status,
                        'make_model' => $name,
                        'model_type' => $category,
                        'serial_number' => $serial,
                        'condition' => $count > 1 ? "x{$count}" : '1',
                        'next_steps' => '',
                        'market' => '',
                        'notes' => $device['notes'] ?? null,
                    ]);
                }
            }
        });

        return response()->json([
            'status' => 'ok',
            'data' => $order->fresh(['company', 'detailRows']),
        ]);
    }
}
