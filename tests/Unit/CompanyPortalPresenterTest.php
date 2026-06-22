<?php

namespace Tests\Unit;

use App\Models\Crm\Company;
use App\Models\Crm\CompanyAddress;
use App\Models\Crm\ErpOrder;
use App\Services\CompanyPortal\CompanyPortalPresenter;
use Illuminate\Support\Collection;
use Tests\TestCase;

class CompanyPortalPresenterTest extends TestCase
{
    public function test_it_reads_inventory_and_certificates_from_the_normalized_erp_payload_shape(): void
    {
        $order = new ErpOrder;
        $order->setAttribute('crm_payload_json', [
            'manual' => [
                'services' => ['Data Destruction', 'Recycling', 'Data Destruction'],
                'serialization_services' => ['Serial Number Capture'],
            ],
            'inventory_detail' => [
                'devices' => [
                    [
                        'inventory_type' => 'Computers',
                        'inventory_number' => 'INV-1',
                        'summary' => [
                            'device_type' => 'Laptop',
                            'serial_number' => 'ABC-123',
                            'model_type' => 'Latitude 7420',
                            'processor' => 'Intel i7',
                            'ram' => '16 GB',
                            'storage' => '512 GB SSD',
                            'os' => 'Windows 11',
                        ],
                    ],
                    ['summary' => ['device_type' => 'Monitor', 'serial_number' => '']],
                ],
                'rough_summary' => [
                    'lines' => [
                        ['device_type' => 'Laptop', 'count' => '2', 'weight_lbs' => '12.5'],
                    ],
                ],
                'certificates' => [
                    ['name' => 'Certificate A', 'url' => 'https://example.test/cert-a'],
                    ['name' => 'Certificate B', 'path' => 'orders/1/cert-b.pdf', 'url' => null],
                ],
            ],
        ]);
        $order->setAttribute('pickup_photos_json', [
            ['name' => 'Pickup', 'url' => 'https://example.test/pickup'],
        ]);
        $order->setAttribute('attachments_json', [
            ['name' => 'Missing file', 'url' => null],
        ]);

        $this->assertSame([
            [
                'inventory_type' => 'Computers',
                'inventory_number' => 'INV-1',
                'device_type' => 'Laptop',
                'serial_number' => 'ABC-123',
                'model_type' => 'Latitude 7420',
                'processor' => 'Intel i7',
                'ram' => '16 GB',
                'storage' => '512 GB SSD',
                'os' => 'Windows 11',
            ],
            ['device_type' => 'Monitor'],
        ], CompanyPortalPresenter::inventoryRows($order));
        $this->assertSame([
            ['index' => 0, 'name' => 'Certificate A', 'url' => 'https://example.test/cert-a'],
            ['index' => 1, 'name' => 'Certificate B', 'url' => null],
        ], CompanyPortalPresenter::certificates($order));
        $this->assertSame(3, CompanyPortalPresenter::documentCount($order));
        $this->assertSame(12.5, CompanyPortalPresenter::recordedWeightLbs($order));
        $this->assertSame(
            ['Data Destruction', 'Recycling'],
            CompanyPortalPresenter::selectedServices($order),
        );
        $this->assertSame(
            ['Serial Number Capture'],
            CompanyPortalPresenter::selectedSerializationServices($order),
        );
    }

    public function test_it_uses_real_aggregate_inventory_rows_without_inventing_device_types(): void
    {
        $order = new ErpOrder;
        $order->setAttribute('crm_payload_json', [
            'inventory_detail' => [
                'devices' => [],
                'simple_summary' => [
                    ['device_type' => 'Desktop', 'count' => '4', 'weight_lbs' => '80'],
                    ['device_type' => null, 'count' => null],
                ],
            ],
        ]);

        $this->assertSame([
            ['device_type' => 'Desktop', 'quantity' => '4', 'weight_lbs' => '80'],
        ], CompanyPortalPresenter::inventoryRows($order));
        $this->assertSame(80.0, CompanyPortalPresenter::recordedWeightLbs($order));
    }

    public function test_company_postal_code_is_mapped_from_the_erp_zip_column(): void
    {
        $company = new Company(['name' => 'Example Client']);
        $company->id = 10;

        $address = new CompanyAddress([
            'kind' => 'pickup',
            'line1' => '1 Main Street',
            'city' => 'Austin',
            'state' => 'TX',
            'zip' => '78701',
            'country' => 'US',
        ]);
        $address->id = 20;

        $company->setRelation('addresses', new Collection([$address]));
        $company->setRelation('users', new Collection);

        $data = CompanyPortalPresenter::company($company);

        $this->assertSame('78701', $data['addresses'][0]['postal_code']);
    }
}
