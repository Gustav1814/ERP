<?php

namespace App\Console\Commands;

use App\Services\Notifications\NotificationSlaScanner;
use Illuminate\Console\Command;

class SendNotificationSlaAlerts extends Command
{
    protected $signature = 'erp:send-notification-sla-alerts';

    protected $description = 'Send FCM alerts for order workflow SLAs (5 business day thresholds).';

    public function handle(NotificationSlaScanner $scanner): int
    {
        $sent = $scanner->run();
        $this->info("Dispatched {$sent} SLA notification(s).");

        return self::SUCCESS;
    }
}
