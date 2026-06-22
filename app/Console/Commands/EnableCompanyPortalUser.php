<?php

namespace App\Console\Commands;

use App\Models\Crm\CompanyUser;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class EnableCompanyPortalUser extends Command
{
    protected $signature = 'erp:enable-company-portal
        {email : Company user email}
        {--password= : Portal password (generated when omitted)}
        {--disable : Disable portal access instead of enabling}';

    protected $description = 'Enable company portal login for an existing company_users contact';

    public function handle(): int
    {
        $email = strtolower((string) $this->argument('email'));
        $user = CompanyUser::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user) {
            $this->error("No company user found for {$email}.");

            return self::FAILURE;
        }

        if ($this->option('disable')) {
            $user->forceFill(['portal_enabled' => false])->save();
            $this->info("Portal access disabled for {$email}.");

            return self::SUCCESS;
        }

        $password = (string) ($this->option('password') ?: Str::password(16));
        $user->forceFill([
            'portal_enabled' => true,
            'password' => Hash::make($password),
        ])->save();

        $this->info("Portal enabled for {$user->name} <{$email}> (company #{$user->company_id}).");
        $this->line("Password: {$password}");
        $this->line('Portal URL: /client-portal/login');

        return self::SUCCESS;
    }
}
