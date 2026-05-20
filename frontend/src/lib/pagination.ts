import { useEffect, useMemo, useState } from 'react';
import { fetchJson } from '@/src/lib/api';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_PAGE_SIZE: PageSizeOption = 10;

/** Max records per API request when bulk-loading paginated lists. */
export const API_MAX_PER_PAGE = 500;

export function shouldShowPagination(totalItems: number, pageSize: number = DEFAULT_PAGE_SIZE): boolean {
  return totalItems > Math.max(1, pageSize);
}

export type PaginationMeta = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

export function parsePaginationMeta(raw: unknown): PaginationMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const meta =
    source.meta && typeof source.meta === 'object' ? (source.meta as Record<string, unknown>) : source;
  const currentPage = Number(meta.current_page);
  const lastPage = Number(meta.last_page);
  const perPage = Number(meta.per_page);
  const total = Number(meta.total);
  if (![currentPage, lastPage, perPage, total].every((value) => Number.isFinite(value) && value >= 0)) {
    return null;
  }
  return {
    current_page: Math.max(1, currentPage),
    last_page: Math.max(1, lastPage),
    per_page: Math.max(1, perPage),
    total: Math.max(0, total),
  };
}

function appendQueryParams(path: string, params: Record<string, string>): string {
  const [pathname, search = ''] = path.split('?');
  const qs = new URLSearchParams(search);
  for (const [key, value] of Object.entries(params)) {
    qs.set(key, value);
  }
  const query = qs.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * Fetches every page from a paginated API endpoint and returns the combined `data` array.
 * Supports both `{ data, meta }` envelopes and Laravel's top-level pagination fields.
 */
export async function fetchAllPaginated<T = unknown>(
  path: string,
  options?: { perPage?: number; maxPages?: number },
): Promise<T[]> {
  const perPage = Math.min(Math.max(options?.perPage ?? API_MAX_PER_PAGE, 1), API_MAX_PER_PAGE);
  const maxPages = Math.max(options?.maxPages ?? 50, 1);
  const all: T[] = [];
  let page = 1;

  while (page <= maxPages) {
    const pagePath = appendQueryParams(path, {
      page: String(page),
      per_page: String(perPage),
    });
    const json = await fetchJson(pagePath);
    const batch = Array.isArray(json?.data) ? (json.data as T[]) : [];
    if (batch.length === 0) {
      break;
    }
    all.push(...batch);
    const meta = parsePaginationMeta(json);
    if (meta != null) {
      if (page >= meta.last_page) {
        break;
      }
    } else if (batch.length < perPage) {
      break;
    }
    page += 1;
  }

  return all;
}

export function normalizePageSize(value: number): PageSizeOption {
  return PAGE_SIZE_OPTIONS.includes(value as PageSizeOption) ? (value as PageSizeOption) : DEFAULT_PAGE_SIZE;
}

export function getPageRange(page: number, pageSize: number, totalItems: number) {
  if (totalItems <= 0) {
    return { start: 0, end: 0 };
  }
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);
  return { start, end };
}

export function useClientPagination<T>(items: T[], resetDeps: unknown[] = []) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSize, ...resetDeps]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pagedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  return {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    pagedItems,
  };
}
