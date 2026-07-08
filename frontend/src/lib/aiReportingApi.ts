import { fetchJson } from '@/src/lib/api';

export type AiReportConversation = {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
};

export type AiReportMessage = {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  generated_sql?: string | null;
  result_json?: {
    columns?: string[];
    rows?: Array<Record<string, unknown>>;
    pagination?: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
  } | null;
  error?: string | null;
  created_at: string;
};

export async function listAiReportConversations(): Promise<AiReportConversation[]> {
  const json = await fetchJson('/api/v1/crm/ai-reporting/conversations');
  return Array.isArray(json?.data) ? (json.data as AiReportConversation[]) : [];
}

export async function createAiReportConversation(title = 'New chat'): Promise<AiReportConversation> {
  const json = await fetchJson('/api/v1/crm/ai-reporting/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  return (json?.data ?? null) as AiReportConversation;
}

export async function getAiReportConversationMessages(conversationId: number): Promise<{
  conversation: AiReportConversation;
  messages: AiReportMessage[];
}> {
  const json = await fetchJson(`/api/v1/crm/ai-reporting/conversations/${conversationId}`);
  return {
    conversation: (json?.data?.conversation ?? null) as AiReportConversation,
    messages: Array.isArray(json?.data?.messages) ? (json.data.messages as AiReportMessage[]) : [],
  };
}

export async function deleteAiReportConversation(conversationId: number): Promise<void> {
  await fetchJson(`/api/v1/crm/ai-reporting/conversations/${conversationId}`, {
    method: 'DELETE',
  });
}

export async function askAiReportConversation(
  conversationId: number,
  message: string,
): Promise<{
  conversation: AiReportConversation;
  user_message: AiReportMessage;
  assistant_message: AiReportMessage;
}> {
  const json = await fetchJson(`/api/v1/crm/ai-reporting/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  return json?.data as {
    conversation: AiReportConversation;
    user_message: AiReportMessage;
    assistant_message: AiReportMessage;
  };
}

export async function fetchAiReportMessageResults(
  conversationId: number,
  messageId: number,
  page = 1,
  perPage = 100,
): Promise<{
  columns: string[];
  rows: Array<Record<string, unknown>>;
  pagination: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}> {
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  const json = await fetchJson(
    `/api/v1/crm/ai-reporting/conversations/${conversationId}/messages/${messageId}/results?${params.toString()}`,
  );
  return json?.data as {
    columns: string[];
    rows: Array<Record<string, unknown>>;
    pagination: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
  };
}

export async function fetchAllAiReportMessageResults(
  conversationId: number,
  messageId: number,
  perPage = 500,
  maxPages = 100,
): Promise<{
  columns: string[];
  rows: Array<Record<string, unknown>>;
  pagination: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}> {
  const first = await fetchAiReportMessageResults(conversationId, messageId, 1, perPage);
  const allRows = [...(first.rows ?? [])];
  const lastPage = Math.min(first.pagination?.last_page ?? 1, maxPages);

  for (let page = 2; page <= lastPage; page += 1) {
    const next = await fetchAiReportMessageResults(conversationId, messageId, page, perPage);
    allRows.push(...(next.rows ?? []));
  }

  return {
    columns: first.columns ?? [],
    rows: allRows,
    pagination: {
      ...(first.pagination ?? { current_page: 1, last_page: 1, per_page: perPage, total: allRows.length }),
      current_page: 1,
      total: first.pagination?.total ?? allRows.length,
    },
  };
}

