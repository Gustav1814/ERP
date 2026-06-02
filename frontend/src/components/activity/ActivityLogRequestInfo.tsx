import { useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import { summarizeUserAgent } from '@/src/lib/activityLogDisplay';
import { cn } from '@/src/lib/utils';

export function ActivityLogRequestInfo({
  ip,
  userAgent,
}: {
  ip: string | null;
  userAgent: string | null;
}) {
  const [uaExpanded, setUaExpanded] = useState(false);
  const [copied, setCopied] = useState<'ip' | 'ua' | null>(null);

  if (!ip && !userAgent) return null;

  const uaSummary = userAgent ? summarizeUserAgent(userAgent) : null;

  const copyValue = async (value: string, kind: 'ip' | 'ua') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="space-y-3">
      <h4 className="font-display text-base font-semibold text-fg flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-accent" />
        Request information
      </h4>
      <div className="rounded-2xl border border-divider bg-card p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {ip ? (
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted text-xs">IP address</span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:text-accent/80"
                  onClick={() => void copyValue(ip, 'ip')}
                >
                  {copied === 'ip' ? <Check size={12} /> : <Copy size={12} />}
                  {copied === 'ip' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1 font-mono text-sm font-semibold text-fg break-all">{ip}</p>
            </div>
          ) : null}

          {uaSummary ? (
            <div className={cn('min-w-0', !ip && 'sm:col-span-2')}>
              <span className="text-muted text-xs">Client</span>
              <p className="mt-1 text-sm font-semibold text-fg">{uaSummary.browser}</p>
              <p className="mt-0.5 text-xs text-muted">
                {uaSummary.os} · {uaSummary.device}
              </p>
            </div>
          ) : null}
        </div>

        {userAgent ? (
          <div className="mt-4 border-t border-divider/60 pt-4">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-accent hover:text-accent/80"
              onClick={() => setUaExpanded((open) => !open)}
              aria-expanded={uaExpanded}
            >
              <span>{uaExpanded ? 'Hide' : 'Show'} full user agent</span>
              {uaExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {uaExpanded ? (
              <div className="mt-2 space-y-2">
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:text-accent/80"
                    onClick={() => void copyValue(userAgent, 'ua')}
                  >
                    {copied === 'ua' ? <Check size={12} /> : <Copy size={12} />}
                    {copied === 'ua' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="rounded-xl border border-divider bg-subtle/40 px-3 py-2.5 text-[11px] leading-relaxed text-fg break-words">
                  {userAgent}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
