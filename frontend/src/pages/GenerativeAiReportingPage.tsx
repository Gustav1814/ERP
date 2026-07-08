import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  Bot,
  Check,
  Copy,
  Database,
  Download,
  History,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Card, Empty, PageHeader, PageLoader, PaginationBar, StatusNotice, TableShell, Td, Th } from '@/src/components/ui';
import {
  askAiReportConversation,
  createAiReportConversation,
  deleteAiReportConversation,
  fetchAiReportMessageResults,
  fetchAllAiReportMessageResults,
  getAiReportConversationMessages,
  listAiReportConversations,
  type AiReportConversation,
  type AiReportMessage,
} from '@/src/lib/aiReportingApi';
import { normalizePageSize, type PageSizeOption } from '@/src/lib/pagination';

function formatTimestamp(value: string | null | undefined): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleString();
}

function previewConversationTitle(conv: AiReportConversation): string {
  const title = String(conv.title ?? '').trim();
  return title || `Chat ${conv.id}`;
}

const SUGGESTED_PROMPTS = [
  'Count laptops picked up in June 2026',
  'Show orders by company for this month',
  'List rough summary totals by device type',
] as const;

const COLUMN_LABELS: Record<string, string> = {
  id: 'ID',
  company_id: 'Company ID',
  company_name: 'Company',
  name: 'Name',
  erp_order_id: 'Order ID',
  source_order_id: 'Source Order',
  order_id: 'Order ID',
  order_number: 'Order Number',
  pickup_date: 'Pickup Date',
  status: 'Status',
  device_type: 'Device Type',
  inventory_type: 'Inventory Type',
  inventory_number: 'Inventory Number',
  serial_number: 'Serial Number',
  model_type: 'Model',
  processor: 'Processor',
  gpu: 'GPU',
  ram: 'RAM',
  storage: 'Storage',
  notes: 'Notes',
  next_step: 'Next Step',
  count: 'Count',
  weight_lbs: 'Weight (lbs)',
  weight_mode: 'Weight Mode',
  line_index: 'Line',
  row_index: 'Row',
  primary_contact_name: 'Primary Contact',
  primary_email: 'Email',
  primary_phone: 'Phone',
  marketplace_listing_status: 'Listing Status',
  marketplace_processed_at: 'Processed At',
  marketplace_pushed_at: 'Pushed At',
  pulled: 'Pulled',
  returned: 'Returned',
  lost: 'Lost',
  deleted_at: 'Deleted At',
  created_at: 'Created',
  updated_at: 'Updated',
  total: 'Total',
  total_count: 'Total Count',
  laptop_count: 'Laptop Count',
};

const AGGREGATE_LABELS: Record<string, string> = {
  sum: 'Total',
  count: 'Count',
  avg: 'Average',
  min: 'Minimum',
  max: 'Maximum',
};

function titleCase(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function friendlyColumnName(rawColumn: string): string {
  const normalized = rawColumn.toLowerCase();
  if (COLUMN_LABELS[normalized]) {
    return COLUMN_LABELS[normalized];
  }
  return titleCase(rawColumn);
}

function formatColumnLabel(column: string): string {
  const key = String(column ?? '').trim();
  if (!key) return 'Column';

  const normalized = key.toLowerCase();
  if (COLUMN_LABELS[normalized]) {
    return COLUMN_LABELS[normalized];
  }

  // Turn SQL expressions like SUM(CAST(t2.count AS UNSIGNED)) into readable labels.
  if (/[()]/.test(key)) {
    const aggregateMatch = key.match(/^(sum|count|avg|min|max)\s*\(/i);
    const innerColumn = key.match(/(?:[`"]?[a-z0-9_]+[`"]?\.)?[`"]?([a-z_][a-z0-9_]*)[`"]?\s*(?:\)|as\b)/i);
    const aggregateLabel = aggregateMatch ? AGGREGATE_LABELS[aggregateMatch[1].toLowerCase()] : '';
    const innerName = innerColumn ? friendlyColumnName(innerColumn[1]) : '';

    if (aggregateLabel && innerName) {
      return `${aggregateLabel} ${innerName}`;
    }
    if (aggregateLabel) {
      return aggregateLabel;
    }
    if (innerName) {
      return innerName;
    }
    return 'Value';
  }

  return titleCase(key);
}

function escapeCsvValue(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildCsv(columns: string[], rows: Array<Record<string, unknown>>): string {
  const header = columns.map(escapeCsvValue).join(',');
  const body = rows
    .map((row) => columns.map((col) => escapeCsvValue(row[col])).join(','))
    .join('\r\n');
  return body ? `${header}\r\n${body}` : header;
}

function downloadCsv(filename: string, columns: string[], rows: Array<Record<string, unknown>>): void {
  const csv = buildCsv(columns, rows);
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function MessageActionButton({
  label,
  copied,
  onClick,
  tone,
  children,
}: {
  label: string;
  copied: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  tone: 'user' | 'assistant';
  children: ReactNode;
}) {
  const toneClass =
    tone === 'user'
      ? 'text-white/80 hover:bg-white/15 hover:text-white'
      : 'text-muted hover:bg-subtle hover:text-fg';

  return (
    <button
      type="button"
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${toneClass}`}
      onClick={onClick}
      title={copied ? 'Copied' : label}
      aria-label={label}
    >
      {children}
    </button>
  );
}

type AiReportPagination = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

function AiReportResultTable({
  conversationId,
  message,
  onError,
}: {
  conversationId: number;
  message: AiReportMessage;
  onError?: (message: string) => void;
}) {
  const canPaginateServer = Boolean(String(message.generated_sql ?? '').trim());
  const initialPagination = message.result_json?.pagination;
  const [columns, setColumns] = useState<string[]>(message.result_json?.columns ?? []);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>(
    (message.result_json?.rows ?? []) as Array<Record<string, unknown>>,
  );
  const [pagination, setPagination] = useState<AiReportPagination>(
    initialPagination ?? {
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: message.result_json?.rows?.length ?? 0,
    },
  );
  const [page, setPage] = useState(initialPagination?.current_page ?? 1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(
    normalizePageSize(initialPagination?.per_page ?? 100),
  );
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const skipInitialFetchRef = useRef(true);

  useEffect(() => {
    const nextPagination = message.result_json?.pagination ?? {
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: message.result_json?.rows?.length ?? 0,
    };
    setColumns(message.result_json?.columns ?? []);
    setRows((message.result_json?.rows ?? []) as Array<Record<string, unknown>>);
    setPagination(nextPagination);
    setPage(nextPagination.current_page);
    setPageSize(normalizePageSize(nextPagination.per_page));
    skipInitialFetchRef.current = true;
  }, [message.id, message.result_json]);

  const loadPage = useCallback(
    async (targetPage: number, targetPageSize: PageSizeOption) => {
      if (!canPaginateServer) return;
      setLoading(true);
      try {
        const data = await fetchAiReportMessageResults(
          conversationId,
          message.id,
          targetPage,
          targetPageSize,
        );
        setColumns(data.columns ?? []);
        setRows(data.rows ?? []);
        setPagination(data.pagination);
        setPage(data.pagination.current_page);
      } catch (err) {
        onError?.(err instanceof Error ? err.message : 'Unable to load results page.');
      } finally {
        setLoading(false);
      }
    },
    [canPaginateServer, conversationId, message.id, onError],
  );

  useEffect(() => {
    if (!canPaginateServer) return;
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      if (!message.result_json?.pagination) {
        void loadPage(page, pageSize);
      }
      return;
    }
    void loadPage(page, pageSize);
  }, [canPaginateServer, loadPage, message.id, message.result_json?.pagination, page, pageSize]);

  const visibleRows = useMemo(() => {
    if (canPaginateServer) {
      return rows;
    }
    const start = (page - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [canPaginateServer, page, pageSize, rows]);

  // Hide columns whose values are all empty or zero across the loaded rows ("if zero, don't show").
  const displayColumns = useMemo(() => {
    if (columns.length === 0 || rows.length === 0) {
      return columns;
    }
    return columns.filter((col) =>
      rows.some((row) => {
        const value = row[col];
        if (value === null || value === undefined) return false;
        const text = String(value).trim();
        if (text === '') return false;
        if (/^-?0(\.0+)?$/.test(text)) return false;
        return true;
      }),
    );
  }, [columns, rows]);

  const totalItems = canPaginateServer ? pagination.total : rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      if (canPaginateServer) {
        const data = await fetchAllAiReportMessageResults(conversationId, message.id);
        downloadCsv(`ai-report-${message.id}.csv`, data.columns, data.rows);
      } else {
        downloadCsv(`ai-report-${message.id}.csv`, columns, rows);
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Unable to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  if (columns.length === 0 && rows.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-divider bg-card/85 shadow-[0_10px_26px_color-mix(in_srgb,var(--card-shadow)_30%,transparent)]">
      <div className="flex flex-col gap-3 border-b border-divider bg-subtle/60 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
            <Database size={14} className="text-accent" aria-hidden />
            Your report data
          </p>
          <p className="mt-1 text-xs text-muted">
            {totalItems.toLocaleString()} matching record{totalItems === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-60"
          disabled={exporting}
          onClick={() => void handleExportCsv()}
        >
          <Download size={13} aria-hidden />
          {exporting ? 'Exporting…' : 'CSV'}
        </button>
      </div>
      <TableShell>
        <table className="w-full min-w-[620px] border-collapse">
          <thead className="bg-subtle/60">
            <tr>
              {displayColumns.map((col) => (
                <Th key={col} className="normal-case tracking-normal whitespace-nowrap text-xs text-fg">
                  {formatColumnLabel(col)}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={Math.max(displayColumns.length, 1)}
                  className="border-t border-divider px-3 py-8 text-center text-sm text-muted"
                >
                  Loading results…
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr key={`${message.id}-${idx}`} className="border-t border-divider">
                  {displayColumns.map((col) => (
                    <Td key={`${idx}-${col}`} className="align-top">
                      <span className="break-words">{String(row[col] ?? '') || '—'}</span>
                    </Td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </TableShell>
      <PaginationBar
        page={page}
        pageSize={pageSize}
        totalItems={totalItems}
        disabled={loading}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
      />
    </div>
  );
}

export default function GenerativeAiReportingPage() {
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [conversations, setConversations] = useState<AiReportConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiReportMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const activeConversation = useMemo(
    () => conversations.find((item) => item.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  const loadConversations = useCallback(async () => {
    setError('');
    try {
      const list = await listAiReportConversations();
      setConversations(list);
      if (list.length > 0) {
        setActiveConversationId((prev) => prev ?? list[0].id);
      } else {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI conversations.');
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: number) => {
    setLoadingMessages(true);
    setError('');
    try {
      const data = await getAiReportConversationMessages(conversationId);
      setMessages(data.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI messages.');
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      await loadConversations();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!activeConversationId) return;
    void loadMessages(activeConversationId);
  }, [activeConversationId, loadMessages]);

  const handleCreateConversation = async () => {
    setError('');
    try {
      const created = await createAiReportConversation('New chat');
      setConversations((prev) => [created, ...prev]);
      setActiveConversationId(created.id);
      setMessages([]);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create conversation.');
    }
  };

  const handleDeleteConversation = async (conversationId: number) => {
    setError('');
    try {
      await deleteAiReportConversation(conversationId);
      setConversations((prev) => prev.filter((item) => item.id !== conversationId));
      if (activeConversationId === conversationId) {
        const remaining = conversations.filter((item) => item.id !== conversationId);
        setActiveConversationId(remaining[0]?.id ?? null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete conversation.');
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    const value = String(text ?? '').trim();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      setError('Unable to copy to clipboard.');
    }
  };

  const handleEditMessage = (content: string) => {
    setPrompt(content);
    promptRef.current?.focus();
  };

  const handleSend = async () => {
    const text = prompt.trim();
    if (!text || sending) return;

    setError('');
    setSending(true);
    try {
      let conversationId = activeConversationId;
      if (!conversationId) {
        const created = await createAiReportConversation(text.slice(0, 120));
        setConversations((prev) => [created, ...prev]);
        setActiveConversationId(created.id);
        conversationId = created.id;
      }
      const result = await askAiReportConversation(conversationId, text);
      setPrompt('');
      setMessages((prev) => [...prev, result.user_message, result.assistant_message]);
      setConversations((prev) => [
        { ...result.conversation },
        ...prev.filter((item) => item.id !== result.conversation.id),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send prompt.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <PageLoader label="Loading Generative AI Reporting…" layout="screen" />;
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        eyebrow="AI Reporting"
        title="Generative AI Reporting"
        description="Ask questions about ERP data. Gemini generates read-only SQL from approved tables and explains the results."
      />

      {error ? (
        <StatusNotice tone="error" title="AI reporting error">
          {error}
        </StatusNotice>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px,minmax(0,1fr)]">
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-divider bg-subtle/40 px-4 py-3">
            <div>
              <p className="label-mono inline-flex items-center gap-2">
                <History size={12} aria-hidden />
                Chats
              </p>
              <p className="mt-0.5 text-xs text-muted">{conversations.length} saved conversation{conversations.length === 1 ? '' : 's'}</p>
            </div>
            <button
              type="button"
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
              onClick={() => void handleCreateConversation()}
            >
              <Plus size={14} aria-hidden />
              New
            </button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto p-3">
            {conversations.length === 0 ? (
              <Empty label="No conversations yet." />
            ) : (
              <div className="space-y-2">
                {conversations.map((conv) => {
                  const active = conv.id === activeConversationId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`group w-full rounded-2xl border px-3.5 py-3 text-left transition-all ${
                        active
                          ? 'border-accent/50 bg-accent/10 shadow-[inset_3px_0_0_var(--accent)]'
                          : 'border-divider bg-card/70 hover:-translate-y-0.5 hover:border-accent/30 hover:bg-subtle'
                      }`}
                      onClick={() => setActiveConversationId(conv.id)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-fg">{previewConversationTitle(conv)}</p>
                          <p className="mt-0.5 text-xs text-muted">{formatTimestamp(conv.updated_at)}</p>
                        </div>
                        <span
                          role="button"
                          tabIndex={0}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-rose/10 hover:text-rose"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDeleteConversation(conv.id);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              event.stopPropagation();
                              void handleDeleteConversation(conv.id);
                            }
                          }}
                        >
                          <Trash2 size={13} aria-hidden />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <Card className="flex min-h-[70vh] flex-col overflow-hidden p-0">
          <div className="flex flex-col gap-3 border-b border-divider bg-subtle/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="label-mono inline-flex items-center gap-2">
                <Sparkles size={12} />
                {activeConversation ? previewConversationTitle(activeConversation) : 'New chat'}
              </p>
              <p className="mt-1 text-xs text-muted">Natural language reporting with safe SQL, pagination, and CSV export.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/30 bg-emerald/10 px-2.5 py-1 text-xs font-semibold text-emerald">
                <ShieldCheck size={12} aria-hidden />
                Read-only
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-divider bg-card px-2.5 py-1 text-xs font-semibold text-muted">
                <Database size={12} aria-hidden />
                ERP data
              </span>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-[radial-gradient(circle_at_top_left,color-mix(in_srgb,var(--accent)_10%,transparent),transparent_34%)] px-5 py-5">
            {loadingMessages ? (
              <PageLoader label="Loading messages…" />
            ) : messages.length === 0 ? (
              <div className="flex h-full min-h-[360px] items-center justify-center">
                <div className="mx-auto max-w-2xl text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/10 text-accent shadow-[inset_0_1px_0_var(--card-shine)]">
                    <Bot size={28} aria-hidden />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-fg">Start with a reporting question</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Ask for counts, grouped summaries, joined company/order data, or exports from the approved ERP tables.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGGESTED_PROMPTS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="rounded-full border border-divider bg-card px-3 py-2 text-xs font-semibold text-muted transition-colors hover:border-accent/40 hover:text-fg"
                        onClick={() => {
                          setPrompt(suggestion);
                          promptRef.current?.focus();
                        }}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const hasResults =
                  (msg.result_json?.rows?.length ?? 0) > 0 || (msg.result_json?.pagination?.total ?? 0) > 0;

                const copyKey = `message:${msg.id}`;

                return (
                  <div key={msg.id} className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                    {!isUser ? (
                      <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                        <Bot size={17} aria-hidden />
                      </div>
                    ) : null}
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm shadow-[0_12px_30px_color-mix(in_srgb,var(--card-shadow)_35%,transparent)] ${
                        isUser
                          ? 'rounded-tr-md bg-accent text-white'
                          : 'rounded-tl-md border border-divider bg-card/95 text-fg'
                      }`}
                    >
                      <div className={`mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] ${isUser ? 'text-white/75' : 'text-muted'}`}>
                        {isUser ? 'You' : 'Gemini report'}
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 whitespace-pre-wrap">{msg.content}</div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {isUser ? (
                            <MessageActionButton
                              label="Edit message"
                              copied={false}
                              tone="user"
                              onClick={() => handleEditMessage(msg.content)}
                            >
                              <Pencil size={13} aria-hidden />
                            </MessageActionButton>
                          ) : (
                            <MessageActionButton
                              label="Copy answer"
                              copied={copiedKey === copyKey}
                              tone="assistant"
                              onClick={(event) => {
                                event.stopPropagation();
                                void handleCopyText(msg.content, copyKey);
                              }}
                            >
                              {copiedKey === copyKey ? (
                                <Check size={13} className="text-emerald" aria-hidden />
                              ) : (
                                <Copy size={13} aria-hidden />
                              )}
                            </MessageActionButton>
                          )}
                        </div>
                      </div>
                      {!isUser && msg.error ? (
                        <p className="mt-2 text-xs text-rose">{msg.error}</p>
                      ) : null}
                      {!isUser && activeConversationId && hasResults ? (
                        <AiReportResultTable
                          conversationId={activeConversationId}
                          message={msg}
                          onError={setError}
                        />
                      ) : null}
                      <p className={`mt-2 text-[11px] ${isUser ? 'text-white/80' : 'text-muted'}`}>
                        {formatTimestamp(msg.created_at)}
                      </p>
                    </div>
                    {isUser ? (
                      <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
                        <UserRound size={17} aria-hidden />
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-divider bg-card/70 px-5 py-4">
            <div className="rounded-2xl border border-divider bg-subtle/40 p-2 shadow-[inset_0_1px_0_var(--card-shine)]">
              <textarea
                ref={promptRef}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Ask anything from ERP orders, companies, summary, rough summary, and simple summary tables…"
                rows={3}
                className="min-h-[84px] w-full resize-y border-0 bg-transparent px-3 py-2 text-sm text-fg outline-none placeholder:text-muted"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void handleSend();
                  }
                }}
              />
              <div className="flex flex-col gap-3 border-t border-divider/70 px-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <ShieldCheck size={13} className="text-emerald" aria-hidden />
                  Read-only mode: approved tables only. Press Enter to send, Shift+Enter for a new line.
                </p>
                <button
                  type="button"
                  className="btn-primary inline-flex h-10 items-center justify-center gap-1.5 px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={sending || !prompt.trim()}
                  onClick={() => void handleSend()}
                >
                  <Send size={14} aria-hidden />
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

