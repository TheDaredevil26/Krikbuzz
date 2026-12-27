import React from 'react';

export default function LiveStatusBadge({ status = 'LIVE', compact = false }) {
  if (status === 'Live' || status === 'LIVE') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 font-bold tracking-wide text-red-600 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
        }`}
        role="status"
        aria-label="Live match"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
        </span>
        LIVE
      </span>
    );
  }

  if (status === 'COMPLETED') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 font-bold tracking-wide text-slate-700 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
        }`}
        role="status"
        aria-label="Completed match"
      >
        COMPLETED
      </span>
    );
  }

  if (status === 'Offline') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
        role="status"
        aria-label="Offline cached mode"
      >
        <span className="h-2 w-2 rounded-full bg-slate-500" />
        Offline
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
      role="status"
      aria-label={`Connection status: ${status}`}
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
      {status}
    </span>
  );
}
