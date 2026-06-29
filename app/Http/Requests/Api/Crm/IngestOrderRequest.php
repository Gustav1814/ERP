<?php

namespace App\Http\Requests\Api\Crm;

use App\Enums\ErpOrderStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IngestOrderRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $pickupDate = data_get($this->all(), 'schedule.pickup_date')
            ?? data_get($this->all(), 'order.pickup_date');
        $orderId = trim((string) data_get($this->all(), 'source.order_id', ''));

        $source = (array) $this->input('source', []);
        $source['order_id'] = $orderId !== '' ? $orderId : null;

        if ($pickupDate !== null && $pickupDate !== '') {
            $this->merge([
                'source' => $source,
                'schedule' => array_merge((array) $this->input('schedule', []), [
                    'pickup_date' => $pickupDate,
                ]),
            ]);
        } else {
            $this->merge([
                'source' => $source,
            ]);
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $companyMode = (string) $this->input('company_binding.mode', '');

        return [
            'source.system' => ['required', 'string', 'max:50'],
            'source.lead_id' => ['required', 'integer', 'min:1'],
            'source.order_id' => [
                'nullable',
                'string',
                'max:50',
                Rule::unique('erp_orders', 'source_order_id')->whereNull('deleted_at'),
            ],
            'company_binding.mode' => ['required', 'in:existing,new'],
            'company_binding.existing_company_id' => [
                Rule::requiredIf($companyMode === 'existing'),
                'nullable',
                'integer',
                'min:1',
            ],
            'company.name' => [
                Rule::requiredIf($companyMode === 'new'),
                'nullable',
                'string',
                'max:255',
            ],
            'company.primary_contact_name' => ['nullable', 'string', 'max:150'],
            'company.primary_email' => ['nullable', 'email', 'max:150'],
            'company.primary_phone' => ['nullable', 'string', 'max:50'],
            'order.title' => ['nullable', 'string', 'max:200'],
            'order.type_of_equipment' => ['nullable', 'string'],
            'order.quantity' => ['nullable', 'string', 'max:50'],
            'order.estimate_value' => ['nullable', 'numeric'],
            'order.pickup_cost' => ['nullable', 'numeric'],
            'order.pickup_cost_status' => ['nullable', 'string', 'max:50'],
            'order.status' => ['nullable', 'string', Rule::in(ErpOrderStatus::values())],
            'order.statuses' => ['nullable', 'array'],
            'order.statuses.*' => ['string', Rule::in(ErpOrderStatus::values())],
            'order.current_statuses' => ['nullable', 'array'],
            'order.current_statuses.*' => ['string', Rule::in(ErpOrderStatus::values())],
            'order.qualify_status' => ['nullable', 'string', 'max:50'],
            'order.data_destruction_type' => ['nullable', 'string', 'max:100'],
            'order.message' => ['nullable', 'string'],
            'order.attachments' => ['nullable', 'array'],
            'order.attachments.*' => ['string'],
            'order.gallery_images' => ['nullable', 'array'],
            'order.gallery_images.*.name' => ['nullable', 'string', 'max:255'],
            'order.gallery_images.*.url' => ['nullable', 'string', 'max:2048'],
            'addresses.billing' => ['nullable', 'array'],
            'addresses.pickup' => ['nullable', 'array'],
            'order.pickup_date' => ['nullable', 'date'],
            'schedule.start_date' => ['nullable', 'date'],
            'schedule.pickup_date' => ['required', 'date'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'schedule.pickup_date.required' => 'Pickup date is required.',
            'schedule.pickup_date.date' => 'Pickup date must be a valid date.',
            'source.order_id.unique' => 'Order ID already exists.',
            'company_binding.existing_company_id.required' => 'Please select an existing company.',
            'company.name.required' => 'Company name is required.',
        ];
    }
}
