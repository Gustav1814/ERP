<?php

namespace App\Services\Ai;

use Illuminate\Support\Str;
use RuntimeException;

class SqlGuard
{
    /** @var list<string> */
    private const ALLOWED_TABLES = [
        'erp_orders',
        'companies',
        'erp_order_inventory_summary_rows',
        'erp_order_rough_summary_lines',
        'erp_order_simple_summary_rows',
        'erp_order_status_tracks',
    ];

    public function validateSelect(string $sql): string
    {
        $sql = trim($sql);
        if ($sql === '') {
            throw new RuntimeException('Query is empty.');
        }

        $sql = preg_replace('/\s+/', ' ', $sql) ?? $sql;
        $sql = trim($sql);

        // Allow a trailing semicolon (models often add one); reject only true multi-statements.
        $sql = rtrim($sql, "; \t\n\r\0\x0B");

        if (Str::contains($sql, ';')) {
            throw new RuntimeException('Only a single SQL statement is allowed.');
        }

        if (! preg_match('/^\s*(with\b[\s\S]+?\)\s*)?select\b/i', $sql)) {
            throw new RuntimeException('Only SELECT queries are allowed.');
        }

        if (preg_match('/\b(insert|update|delete|drop|alter|truncate|create|replace|grant|revoke|into\s+outfile|load_file)\b/i', $sql)) {
            throw new RuntimeException('Write or DDL operations are not allowed.');
        }

        $this->assertOnlyAllowedTables($sql);

        return $sql;
    }

    public function stripLimit(string $sql): string
    {
        $sql = trim($sql);
        $sql = preg_replace('/\s+LIMIT\s+\d+(\s*,\s*\d+|\s+OFFSET\s+\d+)?\s*$/i', '', $sql) ?? $sql;

        return trim($sql);
    }

    public function paginate(string $sql, int $page, int $perPage): string
    {
        $sql = $this->stripLimit($this->validateSelect($sql));
        $page = max(1, $page);
        $perPage = max(1, $perPage);
        $offset = ($page - 1) * $perPage;

        return sprintf('%s LIMIT %d, %d', $sql, $offset, $perPage);
    }

    public function countSubquery(string $sql): string
    {
        $sql = $this->stripLimit($this->validateSelect($sql));

        return sprintf('SELECT COUNT(*) AS total FROM (%s) AS ai_report_count', $sql);
    }

    private function assertOnlyAllowedTables(string $sql): void
    {
        $normalized = strtolower($sql);
        preg_match_all('/\b(?:from|join)\s+([`a-z0-9_\.]+)/i', $normalized, $matches);
        $tables = $matches[1] ?? [];

        foreach ($tables as $tableRef) {
            $tableRef = trim((string) $tableRef, '` ');
            if ($tableRef === '') {
                continue;
            }
            $table = Str::afterLast($tableRef, '.');
            if (! in_array($table, self::ALLOWED_TABLES, true)) {
                throw new RuntimeException(sprintf('Table "%s" is not allowed.', $table));
            }
        }
    }
}
