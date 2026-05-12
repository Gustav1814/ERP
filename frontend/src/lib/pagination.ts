import { useEffect, useMemo, useState } from 'react';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_PAGE_SIZE: PageSizeOption = 10;

export function shouldShowPagination(totalItems: number): boolean {
  return totalItems > DEFAULT_PAGE_SIZE;
}

export type PaginationMeta = {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

export function parsePaginationMeta(raw: unknown): PaginationMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const meta = raw as Record<string, unknown>;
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
