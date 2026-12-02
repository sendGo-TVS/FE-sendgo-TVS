import { useEffect, useState } from 'react';
import { api, ApiCallError } from '../api/client';
import type { Dashboard } from '../api/types';
import { fetchTemplates } from '../api/templateCache';
import { useConnections } from '../storage';
import { useAuth } from '../auth';

const RANGES = [7, 30, 90];

// Home = dashboard: top-line stats, a daily messages chart, template usage and
// recent campaigns. Also prefetches templates for the first connection.
export default function Home() {
  const { session } = useAuth();
  const { items: connections } = useConnections();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api
      .get<Dashboard>(`/v1/dashboard?days=${days}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiCallError ? e.message : String(e)));
  }, [days]);

  // Prefetch templates for the first connection so other pages have data.
  useEffect(() => {
    const first = connections[0];
    if (first?.id != null) fetchTemplates(Number(first.id)).catch(() => {});
  }, [connections]);

  return (
    <div className="page">
      <header className="page-head dash-head">
        <div>
          <h1>Welcome{session ? `, ${session.username}` : ''}</h1>
          <p className="muted">Overview of the last {data?.range_days ?? days} days.</p>
        </div>
        <div className="range-tabs">
          {RANGES.map((r) => (
            <button key={r} className={`range-tab${days === r ? ' active' : ''}`} onClick={() => setDays(r)}>
              {r}d
            </button>
          ))}
        </div>
      </header>

      {error && <p className="note note-bad">{error}</p>}
      {!data && !error && <p className="muted">Loading dashboard…</p>}

      {data && (
        <>
          {/* Stat cards */}
          <div className="stat-grid">
            <Stat label="Users" value={data.summary.users} />
            <Stat label="Connections" value={data.summary.connections} />
            <Stat label="Campaigns" value={data.summary.campaigns} />
            <Stat label="Recipients" value={data.summary.recipients_total} />
            <Stat label="Sent" value={data.summary.sent_total} tone="good" />
            <Stat label="Failed" value={data.summary.failed_total} tone="bad" />
            {!!data.summary.blocked_total && <Stat label="Blocked" value={data.summary.blocked_total} />}
            <Stat label="Pending" value={data.summary.pending_total} tone="warn" />
          </div>

          {/* Daily messages chart */}
          <div className="card">
            <div className="card-head">
              <h2>Messages per day</h2>
              <span className="legend">
                <span className="legend-dot dot-sent" /> Sent
                <span className="legend-dot dot-failed" /> Failed
              </span>
            </div>
            <DailyChart days={data.daily_messages} />
          </div>

          <div className="grid">
            {/* Template usage */}
            <div className="card">
              <h2>Template usage</h2>
              {data.templates.length === 0 ? (
                <p className="muted">No campaigns sent yet.</p>
              ) : (
                <ul className="list">
                  {data.templates.slice(0, 8).map((t) => (
                    <li key={`${t.template}-${t.language}`} className="list-row">
                      <div>
                        <strong>{t.template}</strong> <span className="tag">{t.language}</span>
                        <div className="muted small">{t.campaigns} campaign{t.campaigns === 1 ? '' : 's'}</div>
                      </div>
                      <div className="usage-counts">
                        <span className="badge badge-approved">{t.sent}</span>
                        {t.failed > 0 && <span className="badge badge-rejected">{t.failed}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Recent campaigns */}
            <div className="card">
              <h2>Recent campaigns</h2>
              {data.recent_campaigns.length === 0 ? (
                <p className="muted">No campaigns yet.</p>
              ) : (
                <ul className="list">
                  {data.recent_campaigns.map((c) => (
                    <li key={c.id} className="list-row">
                      <div>
                        <strong>{c.name}</strong> <span className="tag">{c.template}</span>
                        <div className="muted small">{c.sent}/{c.total} sent{c.failed ? ` · ${c.failed} failed` : ''}</div>
                      </div>
                      <span className={`badge badge-${c.status === 'completed' ? 'approved' : c.status === 'failed' ? 'rejected' : 'pending'}`}>
                        {c.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="stat-card">
      <div className={`stat-value${tone ? ` stat-${tone}` : ''}`}>{value.toLocaleString()}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function DailyChart({ days }: { days: Dashboard['daily_messages'] }) {
  if (days.length === 0) return <p className="muted">No messages in this range.</p>;
  const max = Math.max(1, ...days.map((d) => d.total));
  const H = 160;

  return (
    <div className="chart" role="img" aria-label="Messages per day">
      {days.map((d) => (
        <div className="chart-col" key={d.day} title={`${d.day}\n${d.sent} sent · ${d.failed} failed`}>
          <div className="chart-bars">
            {d.failed > 0 && <div className="bar bar-failed" style={{ height: `${(d.failed / max) * H}px` }} />}
            {d.sent > 0 && <div className="bar bar-sent" style={{ height: `${(d.sent / max) * H}px` }} />}
          </div>
          <span className="chart-x">{d.day.slice(8)}</span>
        </div>
      ))}
    </div>
  );
}
