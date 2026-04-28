import { useState } from 'react';
import { Copy, Eye, EyeOff, Globe2, KeyRound, Lock, RefreshCcw, ShieldCheck } from 'lucide-react';
import { Card, Dot, PageHeader, Pill } from '../components/ui';

type EnvRow = {
  key: string;
  value: string;
  sensitive: boolean;
  note?: string;
};

const envRows: EnvRow[] = [
  { key: 'CLIENT_ID', value: 'crm-to-erp-passport-client', sensitive: false },
  { key: 'CLIENT_SECRET', value: 'sk_live_e81c3d0a9b7e4a9c8f2d1b4e5f6a7c8d', sensitive: true },
  { key: 'HANDOFF_TOKEN_SIGNING_KEY', value: 'kid=erp-2026-04 · RS256 PKCS8 PEM', sensitive: true },
  { key: 'HANDOFF_TOKEN_TTL', value: '900s', sensitive: false, note: 'Max 15m per spec' },
  { key: 'IDEMPOTENCY_TTL', value: '72h', sensitive: false },
  { key: 'ERP_BASE_URL', value: 'https://erp.internal.hb/api/v1', sensitive: false },
  { key: 'CRM_BASE_URL', value: 'https://hb-leads-crm.internal/api', sensitive: false },
];

const routes = [
  {
    method: 'GET',
    path: '/sso/new-erp/start',
    desc: 'Sortly SSO bridge — reuses existing session, signs handoff',
    tone: 'sky' as const,
  },
  {
    method: 'GET',
    path: '/auth/sortly/callback',
    desc: 'New ERP receives handoff, verifies 9 rules',
    tone: 'sky' as const,
  },
  {
    method: 'GET',
    path: '/account-management/import',
    desc: 'Existing vs New company intake UI',
    tone: 'accent' as const,
  },
  {
    method: 'POST',
    path: '/api/v1/crm/import/commit',
    desc: 'Persists chosen company binding',
    tone: 'emerald' as const,
  },
  {
    method: 'GET',
    path: '/api/v1/crm/companies/search',
    desc: 'Dropdown search for existing companies',
    tone: 'cyan' as const,
  },
  {
    method: 'POST',
    path: '/api/v1/crm/orders',
    desc: 'Ingest order — idempotent, token-bound',
    tone: 'emerald' as const,
  },
];

const checklist = [
  { label: 'New ERP import page route', done: true },
  { label: 'Sortly SSO bridge endpoint', done: true },
  { label: 'Reuse Sortly session — no new login', done: true },
  { label: 'Validate signed handoff + hydrate prefill', done: true },
  { label: 'Enforce token rules (sig, iss/aud/sub, ttl, jti)', done: true },
  { label: 'Replay-protect jti (erp_handoff_tokens)', done: true },
  { label: 'Existing vs New company intake UI', done: true },
  { label: 'Multiple billing addresses per company', done: true },
  { label: 'Bind billing_address_id on import commit', done: true },
  { label: 'POST /api/v1/crm/import/commit route', done: true },
  { label: 'Migrations: companies, addresses, orders, idempotency', done: true },
  { label: 'Models under app/Models/Crm/', done: false },
  { label: 'IngestOrderRequest FormRequest', done: false },
  { label: 'CrmOrderIngestService', done: false },
  { label: 'OrderIngestController', done: false },
  { label: 'CompanyLookupController', done: false },
  { label: 'ErpOrderCreated event (empty listener)', done: false },
  { label: 'v1/crm route group with check.passport.client', done: false },
  { label: '.env CLIENT_ID / CLIENT_SECRET', done: true },
  { label: 'Postman smoke (companies/search + orders)', done: false },
  { label: 'Idempotency replay test (409 + cached body)', done: false },
];

export default function SettingsPage() {
  const [reveal, setReveal] = useState(false);
  const done = checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Integration · Environment"
        title="Settings"
        description="The secrets, routes, and implementation checklist that back the CRM → Sortly SSO → New ERP contract."
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <div className="label-mono">Environment</div>
                <h2 className="mt-1 font-display text-xl font-semibold">.env variables</h2>
              </div>
              <div className="flex items-center gap-2">
                <Pill tone="emerald">
                  <ShieldCheck size={12} /> Vault synced
                </Pill>
                <button
                  onClick={() => setReveal((v) => !v)}
                  className="btn-secondary flex items-center gap-2 text-xs"
                >
                  {reveal ? <EyeOff size={12} /> : <Eye size={12} />}
                  {reveal ? 'Hide secrets' : 'Reveal secrets'}
                </button>
              </div>
            </div>

            <div className="mt-5 divide-y divide-divider rounded-2xl border border-divider">
              {envRows.map((row) => (
                <div
                  key={row.key}
                  className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-fg">{row.key}</span>
                      {row.sensitive ? (
                        <Lock size={11} className="text-amber" />
                      ) : (
                        <Globe2 size={11} className="text-cyan" />
                      )}
                    </div>
                    {row.note ? (
                      <div className="mt-0.5 text-[11px] text-muted">{row.note}</div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="rounded-lg border border-divider bg-subtle px-3 py-1.5 font-mono text-xs text-fg">
                      {row.sensitive && !reveal ? '•'.repeat(24) : row.value}
                    </code>
                    <button className="flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-subtle text-muted hover:text-fg">
                      <Copy size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <div>
                <div className="label-mono">Routes</div>
                <h2 className="mt-1 font-display text-xl font-semibold">API surface</h2>
              </div>
              <Pill tone="accent">
                <KeyRound size={12} /> check.passport.client
              </Pill>
            </div>
            <div className="mt-5 divide-y divide-divider rounded-2xl border border-divider">
              {routes.map((r) => (
                <div key={r.path} className="flex items-center gap-4 p-4">
                  <Pill tone={r.tone}>{r.method}</Pill>
                  <div className="flex-1">
                    <div className="font-mono text-xs text-fg">{r.path}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{r.desc}</div>
                  </div>
                  <button className="btn-ghost inline-flex items-center gap-1.5 text-xs">
                    <RefreshCcw size={11} /> Test
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card>
          <div className="flex items-center justify-between">
            <div>
              <div className="label-mono">Rollout checklist</div>
              <h2 className="mt-1 font-display text-xl font-semibold">ERP-side</h2>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-semibold text-fg">
                {done}/{checklist.length}
              </div>
              <div className="label-mono">complete</div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {checklist.map((c) => (
              <div
                key={c.label}
                className={`flex items-start gap-3 rounded-xl border px-3 py-2 ${
                  c.done ? 'border-emerald/30 bg-emerald/5' : 'border-divider bg-subtle'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-full ${
                    c.done ? 'bg-emerald/20 text-emerald' : 'bg-subtle-strong text-muted'
                  }`}
                >
                  {c.done ? '✓' : <Dot tone="neutral" />}
                </div>
                <span className={`text-xs ${c.done ? 'text-fg' : 'text-muted'}`}>{c.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
