<?php

namespace App\Support;

use Carbon\Carbon;

/** U.S. business-hour math for dock SLA alerts (weekends + federal holidays excluded). */
final class UsBusinessHours
{
    public const STALLED_THRESHOLD_HOURS = 24;

    private const TIME_ZONE = 'America/New_York';

    private const HOUR_SECONDS = 3600;

    /** @var array<int, array<string, true>> */
    private static array $holidayCache = [];

    public static function between(
        string|\DateTimeInterface|null $start,
        string|\DateTimeInterface|null $end = null,
        int $capHours = 240,
    ): float {
        $startMs = self::toMs($start);
        $endMs = self::toMs($end ?? now());
        if ($startMs === null || $endMs === null || $endMs <= $startMs) {
            return 0.0;
        }

        $cursor = $startMs;
        $businessMs = 0;
        $capMs = max(1, $capHours) * self::HOUR_SECONDS * 1000;

        while ($cursor < $endMs && $businessMs < $capMs) {
            $next = min($cursor + (self::HOUR_SECONDS * 1000), $endMs);
            $midpoint = (int) floor($cursor + (($next - $cursor) / 2));
            if (self::isBusinessInstant($midpoint)) {
                $businessMs += $next - $cursor;
            }
            $cursor = $next;
        }

        return $businessMs / (self::HOUR_SECONDS * 1000);
    }

    private static function toMs(string|\DateTimeInterface|null $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            $ms = Carbon::parse($value)->getTimestampMs();
        } catch (\Throwable) {
            return null;
        }

        return is_int($ms) ? $ms : null;
    }

    private static function isBusinessInstant(int $epochMs): bool
    {
        $date = Carbon::createFromTimestampMs($epochMs, self::TIME_ZONE);
        $weekday = (int) $date->dayOfWeek;
        if ($weekday === Carbon::SATURDAY || $weekday === Carbon::SUNDAY) {
            return false;
        }

        $key = $date->format('Y-m-d');
        foreach ([(int) $date->year - 1, (int) $date->year, (int) $date->year + 1] as $year) {
            if (isset(self::holidayKeys($year)[$key])) {
                return false;
            }
        }

        return true;
    }

    /** @return array<string, true> */
    private static function holidayKeys(int $year): array
    {
        if (isset(self::$holidayCache[$year])) {
            return self::$holidayCache[$year];
        }

        $keys = [];
        foreach ([
            self::observedFixedHoliday($year, 1, 1),
            self::nthWeekdayOfMonth($year, 1, Carbon::MONDAY, 3),
            self::nthWeekdayOfMonth($year, 2, Carbon::MONDAY, 3),
            self::lastWeekdayOfMonth($year, 5, Carbon::MONDAY),
            self::observedFixedHoliday($year, 6, 19),
            self::observedFixedHoliday($year, 7, 4),
            self::nthWeekdayOfMonth($year, 9, Carbon::MONDAY, 1),
            self::nthWeekdayOfMonth($year, 10, Carbon::MONDAY, 2),
            self::observedFixedHoliday($year, 11, 11),
            self::nthWeekdayOfMonth($year, 11, Carbon::THURSDAY, 4),
            self::observedFixedHoliday($year, 12, 25),
        ] as $holidayKey) {
            $keys[$holidayKey] = true;
        }

        self::$holidayCache[$year] = $keys;

        return $keys;
    }

    private static function observedFixedHoliday(int $year, int $month, int $day): string
    {
        $date = Carbon::create($year, $month, $day, 0, 0, 0, self::TIME_ZONE);
        if ($date->isSaturday()) {
            $date->subDay();
        } elseif ($date->isSunday()) {
            $date->addDay();
        }

        return $date->format('Y-m-d');
    }

    private static function nthWeekdayOfMonth(int $year, int $month, int $weekday, int $occurrence): string
    {
        $date = Carbon::create($year, $month, 1, 0, 0, 0, self::TIME_ZONE);
        $offset = ($weekday - (int) $date->dayOfWeek + 7) % 7;
        $date->addDays($offset + (($occurrence - 1) * 7));

        return $date->format('Y-m-d');
    }

    private static function lastWeekdayOfMonth(int $year, int $month, int $weekday): string
    {
        $date = Carbon::create($year, $month, 1, 0, 0, 0, self::TIME_ZONE)->endOfMonth();
        $offset = ((int) $date->dayOfWeek - $weekday + 7) % 7;
        $date->subDays($offset);

        return $date->format('Y-m-d');
    }
}
