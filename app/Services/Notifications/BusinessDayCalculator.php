<?php

namespace App\Services\Notifications;

use Carbon\CarbonInterface;

class BusinessDayCalculator
{
    public function businessDaysBetween(CarbonInterface $start, CarbonInterface $end): int
    {
        $from = $start->copy()->startOfDay();
        $to = $end->copy()->startOfDay();
        if ($to->lessThan($from)) {
            return 0;
        }

        $days = 0;
        $cursor = $from->copy();
        while ($cursor->lessThanOrEqualTo($to)) {
            if (! $cursor->isWeekend()) {
                $days++;
            }
            $cursor->addDay();
        }

        return max(0, $days - 1);
    }

    public function hasReachedBusinessDays(CarbonInterface $startedAt, int $threshold, ?CarbonInterface $now = null): bool
    {
        if ($threshold <= 0) {
            return false;
        }

        $now ??= now();

        return $this->businessDaysBetween($startedAt, $now) >= $threshold;
    }
}
