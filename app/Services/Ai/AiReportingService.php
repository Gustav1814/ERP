<?php

namespace App\Services\Ai;

use App\Services\Gemini\GeminiClient;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class AiReportingService
{
    private const MAX_EXPLAIN_ROWS = 50;

    private const DEFAULT_PER_PAGE = 10;

    private const MAX_PER_PAGE = 100;

    public function __construct(
        private readonly GeminiClient $gemini,
        private readonly SqlGuard $guard,
    ) {}

    /**
     * @param  list<array{role: string, content: string}>  $history
     * @return array{
     *   answer: string,
     *   sql: string,
     *   columns: list<string>,
     *   rows: list<array<string, mixed>>,
     *   pagination: array{current_page: int, last_page: int, per_page: int, total: int}
     * }
     */
    public function ask(string $question, array $history = []): array
    {
        $question = trim($question);
        if ($question === '') {
            throw new RuntimeException('Question is required.');
        }

        $generated = $this->gemini->generateText([
            ['text' => $this->sqlPrompt($question, $history)],
        ]);
        $sql = $this->extractSqlFromModel($generated);
        $baseSql = $this->guard->validateSelect($sql);
        $pageResult = $this->fetchPage($baseSql, 1, self::DEFAULT_PER_PAGE);

        $answer = $this->gemini->generateText([
            ['text' => $this->explanationPrompt(
                $question,
                $baseSql,
                $pageResult['columns'],
                $pageResult['rows'],
                $pageResult['pagination']['total'],
            )],
        ]);

        return [
            'answer' => trim($answer),
            'sql' => $baseSql,
            'columns' => $pageResult['columns'],
            'rows' => $pageResult['rows'],
            'pagination' => $pageResult['pagination'],
        ];
    }

    /**
     * @return array{
     *   columns: list<string>,
     *   rows: list<array<string, mixed>>,
     *   pagination: array{current_page: int, last_page: int, per_page: int, total: int}
     * }
     */
    public function fetchPage(string $baseSql, int $page, int $perPage): array
    {
        $baseSql = $this->guard->validateSelect($baseSql);
        $perPage = max(1, min($perPage, self::MAX_PER_PAGE));
        $page = max(1, $page);
        $total = $this->executeCount($baseSql);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);
        $paginatedSql = $this->guard->paginate($baseSql, $page, $perPage);
        $rows = $this->executeReadOnly($paginatedSql);
        $columns = $this->extractColumns($rows);

        return [
            'columns' => $columns,
            'rows' => $rows,
            'pagination' => [
                'current_page' => $page,
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'total' => $total,
            ],
        ];
    }

    private function executeCount(string $baseSql): int
    {
        $countSql = $this->guard->countSubquery($baseSql);
        $connection = DB::connection('mysql_ai_readonly');
        $connection->beginTransaction();

        try {
            /** @var list<object> $result */
            $result = $connection->select($countSql);
            $connection->rollBack();
            $total = (int) ($result[0]->total ?? 0);

            return max(0, $total);
        } catch (\Throwable $e) {
            if ($connection->transactionLevel() > 0) {
                $connection->rollBack();
            }
            throw $e;
        }
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function executeReadOnly(string $sql): array
    {
        $connection = DB::connection('mysql_ai_readonly');
        $connection->beginTransaction();

        try {
            /** @var list<object> $result */
            $result = $connection->select($sql);
            $rows = array_map(static fn (object $row): array => (array) $row, $result);
            $connection->rollBack();

            return $rows;
        } catch (\Throwable $e) {
            if ($connection->transactionLevel() > 0) {
                $connection->rollBack();
            }
            throw $e;
        }
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return list<string>
     */
    private function extractColumns(array $rows): array
    {
        if ($rows === []) {
            return [];
        }

        return array_values(array_map('strval', array_keys($rows[0])));
    }

    /**
     * @param  list<array{role: string, content: string}>  $history
     */
    private function sqlPrompt(string $question, array $history): string
    {
        $historyText = '';
        foreach (array_slice($history, -10) as $msg) {
            $role = strtolower(trim((string) ($msg['role'] ?? 'user')));
            $content = trim((string) ($msg['content'] ?? ''));
            if ($content === '' || ($role !== 'user' && $role !== 'assistant')) {
                continue;
            }
            $historyText .= strtoupper($role).': '.$content."\n";
        }

        return <<<PROMPT
You generate SQL for MySQL.
Return JSON only with this shape: {"sql":"SELECT ..."}

Rules:
- SELECT-only query.
- Single statement only.
- Allowed tables only:
  1) erp_orders
  2) companies
  3) erp_order_inventory_summary_rows
  4) erp_order_rough_summary_lines
  5) erp_order_simple_summary_rows
  6) erp_order_status_tracks
- Never reference any other table.
- JOINs between the allowed tables are allowed and encouraged when the question spans multiple tables.
- Prefer filtering out deleted orders with erp_orders.deleted_at IS NULL.
- If aggregating count/weight in rough/simple tables, note their count and weight_lbs are text; cast safely.
- Do not end the query with a semicolon.
- Do not add LIMIT unless the user explicitly asks for a small sample.
- Always give every selected column a clear, human-friendly alias using AS (e.g. SUM(CAST(count AS UNSIGNED)) AS total_count, companies.name AS company_name). Use snake_case aliases with plain words, never raw expressions as column names.

Join keys:
- erp_orders.company_id = companies.id
- erp_order_inventory_summary_rows.erp_order_id = erp_orders.id (also has company_id = companies.id)
- erp_order_rough_summary_lines.erp_order_id = erp_orders.id
- erp_order_simple_summary_rows.erp_order_id = erp_orders.id
- erp_order_status_tracks.erp_order_id = erp_orders.id

Schema quick reference:
- erp_orders(id, company_id, source_order_id, pickup_date, status, marketplace_pushed_at, deleted_at, created_at, updated_at)
- companies(id, name, primary_contact_name, primary_email, primary_phone, deleted_at, created_at, updated_at)
- erp_order_inventory_summary_rows(id, erp_order_id, company_id, source_kind, inventory_type, inventory_number, order_id, device_type, serial_number, model_type, processor, gpu, ram, storage, notes, next_step, marketplace_listing_status, marketplace_processed_at, marketplace_pushed_at, pulled, returned, lost, created_at, updated_at)
- erp_order_rough_summary_lines(id, erp_order_id, line_index, device_type, count, weight_lbs, weight_mode, created_at, updated_at)
- erp_order_simple_summary_rows(id, erp_order_id, row_index, order_number, device_type, count, weight_lbs, created_at, updated_at)
- erp_order_status_tracks(id, erp_order_id, track, status, updated_at_from_payload, updated_by_id, updated_by_name, updated_by_email, created_at, updated_at)

Order status tracking (erp_order_status_tracks):
- Each order can have multiple rows, one per "track" (a processing stage). "track" values include: 'serialization', 'itad_serialization', 'data_wipe', 'buyback', 'physical_destruction', 'scheduled'.
- "status" values are lowercase snake_case, usually "{track}_{state}", e.g. 'serialization_in_progress', 'serialization_completed', 'serialization_pending', 'itad_serialization_scheduled', 'itad_serialization_in_progress', 'itad_serialization_completed', 'data_wipe_scheduled', 'data_wipe_in_progress', 'data_wipe_completed', 'buyback_scheduled', 'buyback_completed', 'physical_destruction_scheduled', 'physical_destruction_completed', 'scheduled'. status can be NULL/empty.
- Match statuses case-insensitively on the snake_case value. The user's natural wording maps to these, e.g. "Serialization In Progress" -> status IN ('serialization_in_progress','itad_serialization_in_progress'); "Serialization Completed" -> status IN ('serialization_completed','itad_serialization_completed'); "Data Wipe Completed" -> status = 'data_wipe_completed'.
- To find orders currently in a status, filter erp_order_status_tracks by that status and join back to erp_orders on erp_order_id. To count devices for those orders, join the status-filtered order ids to the device summary sources described below.

CRITICAL - the three summary tables are ALTERNATIVE ways an order records its devices. A given order usually populates only ONE of them, so you must NOT assume the data is in a single table:
- erp_order_inventory_summary_rows: itemized, ONE row per physical device. Device quantity = COUNT(*) of rows. (This is the largest/most common source.)
- erp_order_rough_summary_lines: bulk lines with a text "count" column. Device quantity = SUM(CAST(count AS UNSIGNED)).
- erp_order_simple_summary_rows: simple lines with a text "count" column. Device quantity = SUM(CAST(count AS UNSIGNED)). (Rarely used; often empty.)
- To count devices reliably across all orders, combine all three sources with UNION ALL (per erp_order_id) and then aggregate, instead of picking just one table. Only query a single summary table if the user explicitly names it.
- When counting devices, ALWAYS expose the per-source counts as SEPARATE columns (inventory_count, rough_count, simple_count) in addition to a total_count, so the user can see where the numbers come from. Compute each source with conditional aggregation, e.g. SUM(CASE WHEN x.source='inventory' THEN x.qty ELSE 0 END) AS inventory_count. Keep total_count as the sum of all sources.
- This per-source breakdown is REQUIRED even when the user only asks for a single total number (e.g. "count of total laptops"). Never return just one combined count column - always return inventory_count, rough_count, simple_count, and total_count. Empty sources are hidden automatically, so include all of them.

Device type matching:
- device_type values are stored in Title Case with variants, e.g. 'Laptop', 'Macbook', 'Surface Book', 'Chromebook', 'Desktop', 'Desktop (Tiny)', 'Desktop (SFF)', 'Desktop (Tower PC)', 'Server', 'iMac', 'AIO'.
- Match case-insensitively (e.g. LOWER(device_type) = 'laptop' or LOWER(device_type) LIKE '%laptop%').
- "laptops (all kinds)" = device_type IN ('Laptop','Macbook','Surface Book','Chromebook') (match case-insensitively). Do NOT include "Drive Removed From Laptop".
- "desktops (all kinds)" = any device_type starting with 'Desktop' plus 'AIO','Workstation','Rack Mounted PC' as appropriate (match case-insensitively).

Example - laptop count per order picked up in June 2026 (combines all sources, with per-source breakdown):
SELECT o.source_order_id AS order_id, o.pickup_date AS pickup_date,
  SUM(CASE WHEN x.source = 'inventory' THEN x.qty ELSE 0 END) AS inventory_count,
  SUM(CASE WHEN x.source = 'rough' THEN x.qty ELSE 0 END) AS rough_count,
  SUM(CASE WHEN x.source = 'simple' THEN x.qty ELSE 0 END) AS simple_count,
  SUM(x.qty) AS total_count
FROM erp_orders o
JOIN (
  SELECT erp_order_id, 'inventory' AS source, 1 AS qty FROM erp_order_inventory_summary_rows WHERE LOWER(device_type) IN ('laptop','macbook','surface book','chromebook')
  UNION ALL
  SELECT erp_order_id, 'rough' AS source, CAST(count AS UNSIGNED) FROM erp_order_rough_summary_lines WHERE LOWER(device_type) IN ('laptop','macbook','surface book','chromebook')
  UNION ALL
  SELECT erp_order_id, 'simple' AS source, CAST(count AS UNSIGNED) FROM erp_order_simple_summary_rows WHERE LOWER(device_type) IN ('laptop','macbook','surface book','chromebook')
) x ON x.erp_order_id = o.id
WHERE o.deleted_at IS NULL AND o.pickup_date BETWEEN '2026-06-01' AND '2026-06-30'
GROUP BY o.id, o.source_order_id, o.pickup_date

Example - single grand total of laptops picked up in June 2026 (still broken out per source, no GROUP BY):
SELECT
  SUM(CASE WHEN x.source = 'inventory' THEN x.qty ELSE 0 END) AS inventory_count,
  SUM(CASE WHEN x.source = 'rough' THEN x.qty ELSE 0 END) AS rough_count,
  SUM(CASE WHEN x.source = 'simple' THEN x.qty ELSE 0 END) AS simple_count,
  SUM(x.qty) AS total_count
FROM erp_orders o
JOIN (
  SELECT erp_order_id, 'inventory' AS source, 1 AS qty FROM erp_order_inventory_summary_rows WHERE LOWER(device_type) IN ('laptop','macbook','surface book','chromebook')
  UNION ALL
  SELECT erp_order_id, 'rough' AS source, CAST(count AS UNSIGNED) FROM erp_order_rough_summary_lines WHERE LOWER(device_type) IN ('laptop','macbook','surface book','chromebook')
  UNION ALL
  SELECT erp_order_id, 'simple' AS source, CAST(count AS UNSIGNED) FROM erp_order_simple_summary_rows WHERE LOWER(device_type) IN ('laptop','macbook','surface book','chromebook')
) x ON x.erp_order_id = o.id
WHERE o.deleted_at IS NULL AND o.pickup_date BETWEEN '2026-06-01' AND '2026-06-30'

Conversation context:
{$historyText}
QUESTION: {$question}
PROMPT;
    }

    /**
     * @param  list<string>  $columns
     * @param  list<array<string, mixed>>  $rows
     */
    private function explanationPrompt(
        string $question,
        string $sql,
        array $columns,
        array $rows,
        int $totalRows,
    ): string {
        $previewRows = array_slice($rows, 0, self::MAX_EXPLAIN_ROWS);
        $jsonRows = json_encode($previewRows, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $jsonColumns = json_encode($columns, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return <<<PROMPT
You are an ERP reporting assistant. Explain query results clearly and concisely.
If no rows, say no matching data was found.
Do not invent values. Use only provided result rows.
If total rows exceed the preview, mention the full total count.

Question: {$question}
SQL used: {$sql}
Columns: {$jsonColumns}
Total matching rows: {$totalRows}
Row preview (up to 200 rows): {$jsonRows}
PROMPT;
    }

    private function extractSqlFromModel(string $response): string
    {
        $raw = trim($response);
        if ($raw === '') {
            throw new RuntimeException('Model response is empty.');
        }

        // Accept plain JSON or fenced JSON.
        $raw = preg_replace('/^```(?:json)?\s*/i', '', $raw) ?? $raw;
        $raw = preg_replace('/\s*```$/', '', $raw) ?? $raw;

        $decoded = json_decode($raw, true);
        if (! is_array($decoded)) {
            throw new RuntimeException('Model response is not valid JSON.');
        }
        $sql = trim((string) ($decoded['sql'] ?? ''));
        if ($sql === '') {
            throw new RuntimeException('Model did not return SQL.');
        }

        return $sql;
    }
}
