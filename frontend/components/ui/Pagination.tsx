"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

/**
 * Pure helper to compute page tokens (`1`, `2`, ..., `'...'`, `N`) without cluttering JSX.
 */
function getPageTokens(current: number, totalPages: number): (number | "ellipsis")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: (number | "ellipsis")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) tokens.push("ellipsis");
  for (let p = start; p <= end; p++) tokens.push(p);
  if (end < totalPages - 1) tokens.push("ellipsis");
  tokens.push(totalPages);
  return tokens;
}

export function paginateItems<T>(items: T[], page: number, pageSize: number): T[] {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export default function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0 || totalPages <= 1) return null;

  const safeCurrent = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safeCurrent - 1) * pageSize + 1;
  const endIdx = Math.min(safeCurrent * pageSize, totalItems);
  const tokens = getPageTokens(safeCurrent, totalPages);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-t border-slate-200/80 bg-white">
      <p className="text-xs text-slate-500 tabular-nums">
        Showing <span className="font-semibold text-slate-700">{startIdx}</span>–
        <span className="font-semibold text-slate-700">{endIdx}</span> of{" "}
        <span className="font-semibold text-slate-700">{totalItems.toLocaleString()}</span>
      </p>

      <nav className="inline-flex items-center gap-1" aria-label="Pagination">
        <button
          onClick={() => onPageChange(safeCurrent - 1)}
          disabled={safeCurrent <= 1}
          aria-label="Previous page"
          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {tokens.map((token, idx) =>
          token === "ellipsis" ? (
            <span key={`e-${idx}`} className="px-2 text-xs text-slate-400 select-none">
              …
            </span>
          ) : (
            <button
              key={token}
              onClick={() => onPageChange(token)}
              aria-current={token === safeCurrent ? "page" : undefined}
              className={`min-w-[32px] h-8 px-2 text-xs font-medium rounded-lg border transition-colors tabular-nums ${
                token === safeCurrent
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {token}
            </button>
          )
        )}

        <button
          onClick={() => onPageChange(safeCurrent + 1)}
          disabled={safeCurrent >= totalPages}
          aria-label="Next page"
          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </nav>
    </div>
  );
}
