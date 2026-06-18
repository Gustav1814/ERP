<?php

namespace Tests\Feature;

use Tests\TestCase;

class CompanyPortalWebRouteTest extends TestCase
{
    public function test_portal_spa_is_served_at_public_path(): void
    {
        $this->get('/portal/login')
            ->assertOk()
            ->assertHeader('content-type', 'text/html; charset=UTF-8');

        $this->get('/portal')
            ->assertOk();
    }
}
