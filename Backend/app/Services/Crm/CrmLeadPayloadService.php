<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\DB;
use RuntimeException;

class CrmLeadPayloadService
{
    public function buildByLeadId(int $leadId): array
    {
        $lead = DB::connection('crm')
            ->table('hb_leads')
            ->leftJoin('users as assigned_user', 'assigned_user.id', '=', 'hb_leads.assigned_user_id')
            ->where('hb_leads.id', $leadId)
            ->select('hb_leads.*', 'assigned_user.name as assigned_user_name')
            ->first();
        if (! $lead) {
            throw new RuntimeException("CRM lead {$leadId} not found.");
        }

        $attachments = array_values(array_filter(array_map(
            static fn ($value) => trim((string) $value),
            explode(',', (string) ($lead->attach_file ?? ''))
        )));

        $primaryEmail = (string) ($lead->email_address ?? '');
        $companyName = trim((string) ($lead->company_name ?? ''));
        if ($companyName === '') {
            $companyName = $this->deriveCompanyNameFromEmail($primaryEmail);
        }

        return [
            'source' => [
                'system' => 'hb-leads-crm',
                'lead_id' => (int) $lead->id,
                'order_id' => (string) ($lead->order_id ?? ''),
                'pushed_by_user_id' => null,
                'pushed_at' => now()->toISOString(),
            ],
            'company_binding' => [
                'mode' => 'existing',
                'existing_company_id' => null,
            ],
            'company' => [
                'name' => $companyName,
                'primary_contact_name' => (string) ($lead->name ?? ''),
                'project_manager' => (string) ($lead->assigned_user_name ?? ''),
                'primary_email' => $primaryEmail,
                'primary_phone' => (string) ($lead->phone_number ?? ''),
                'customer_type' => (string) ($lead->customer_type ?? ''),
                'hear_about_us' => (string) ($lead->hear_about_us ?? ''),
                'lead_channel' => (string) ($lead->lead_channel ?? ''),
            ],
            'addresses' => [
                'billing' => null,
                'pickup' => [
                    'line1' => (string) ($lead->address1 ?? ''),
                    'line2' => (string) ($lead->address2 ?? ''),
                    'city' => (string) ($lead->city ?? ''),
                    'state' => (string) ($lead->state ?? ''),
                    'zip' => (string) ($lead->zip_code ?? ''),
                    'country' => 'US',
                ],
            ],
            'order' => [
                'title' => (string) ($lead->lead_title ?? ''),
                'type_of_equipment' => (string) ($lead->type_of_equipment ?? ''),
                'quantity' => (string) ($lead->quantity ?? ''),
                'estimate_value' => $lead->estimate_value !== null ? (string) $lead->estimate_value : null,
                'pickup_cost' => $lead->pickup_cost !== null ? (string) $lead->pickup_cost : null,
                'pickup_cost_status' => (string) ($lead->pickup_cost_status ?? 'pending'),
                'status' => (string) ($lead->status ?? 'new'),
                'qualify_status' => (string) ($lead->qualify_status ?? 'pending'),
                'data_destruction_type' => (string) ($lead->data_destruction_type ?? ''),
                'message' => (string) ($lead->message ?? ''),
                'attachments' => $attachments,
            ],
            'schedule' => [
                'start_date' => $lead->start_date ? (string) $lead->start_date : null,
                'pickup_date' => $lead->pickup_date ? (string) $lead->pickup_date : null,
            ],
        ];
    }

    private function deriveCompanyNameFromEmail(string $email): string
    {
        if (! str_contains($email, '@')) {
            return '';
        }
        [, $domain] = explode('@', strtolower(trim($email)), 2);
        if ($domain === '') {
            return '';
        }

        $parts = explode('.', $domain);
        if (count($parts) >= 2) {
            $base = $parts[count($parts) - 2];
        } else {
            $base = $domain;
        }

        $base = preg_replace('/[^a-z0-9]+/i', ' ', $base ?? '');
        $base = trim((string) $base);
        if ($base === '') {
            return '';
        }

        return ucwords($base);
    }
}
