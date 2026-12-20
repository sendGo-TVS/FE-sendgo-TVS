import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { api, ApiCallError } from '../api/client';
import { fetchTemplates, getCachedTemplates } from '../api/templateCache';
import type { Campaign, CampaignCreateResponse, CampaignDetail, CampaignRecipient, Tag, WhatsAppTemplate } from '../api/types';
import { useConnections } from '../storage';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import { isLkNumber, normalizeLk } from '../lib/phone';
import { getMaxCampaignRecipients, parseManualRecipients, parseRecipientCsv } from '../lib/recipients';
import TagPicker from '../components/tags/TagPicker';
import { recipientBadge } from '../lib/status';

// Recipient limit from env
const MAX_RECIPIENTS = getMaxCampaignRecipients();

// Delivery tracking: poll campaign status, giving up after repeated errors or
// when no recipient has been processed for a while (e.g. the dispatch died).
const POLL_MS = 2000;
const MAX_POLL_ERRORS = 5;
const STALL_MS = 60_000;

const DRAG_REJECT_TEXT = 'Only a single .csv file is supported';

// Opt-out line added under each message; {link} becomes the recipient's own link.
const DEFAULT_OPTOUT_TEXT = "Don't want these messages? Tap here to stop: {link}";

// 'interrupted' = the backend stopped mid-send (server restart or DB error).
const isFinished = (status: string) => ['completed', 'failed', 'interrupted'].includes(status);

// Page for creating and dispatching a campaign
export default function AddCampaign() {
  const navigate = useNavigate();
  const { items: connections } = useConnections();
  const { session } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [connectionId, setConnectionId] = useState<string>(connections[0] ? String(connections[0].id) : '');

  // When the connections list loads asynchronously (after mount), auto-select
  // the first connection if none is selected yet.
  useEffect(() => {
    if (!connectionId && connections[0]) {
      setConnectionId(String(connections[0].id));
    }
  }, [connections, connectionId]);

  // Templates for the selected connection: show the cached list right away, and
  // fetch it if Home did not prefetch it. Kept in state so the dropdown updates
  // when the fetch finishes.
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  useEffect(() => {
    if (!connectionId) {
      setTemplates([]);
      return;
    }
    const id = Number(connectionId);
    const cached = getCachedTemplates(id);
    setTemplates(cached ?? []);
    if (cached) return;
    let cancelled = false;
    fetchTemplates(id)
      .then((list) => {
        if (!cancelled) setTemplates(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [connectionId]);

  const [template, setTemplate] = useState('');
  const [language, setLanguage] = useState('en_US');
  const [image, setImage] = useState('');
  const [recipientTab, setRecipientTab] = useState<'manual' | 'csv' | 'tag'>('manual');
  const [manualRecipients, setManualRecipients] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [csvRecipients, setCsvRecipients] = useState<string[]>([]);
  const [csvUploadError, setCsvUploadError] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<Tag | null>(null);
  const [tagRecipients, setTagRecipients] = useState<string[]>([]);

  // A tag belongs to one connection: drop the picked tag when the connection changes,
  // so its numbers are never sent through a different connection.
  useEffect(() => {
    setSelectedTag(null);
    setTagRecipients([]);
  }, [connectionId]);
  const [optoutOn, setOptoutOn] = useState(true);
  const [optoutText, setOptoutText] = useState(DEFAULT_OPTOUT_TEXT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{ campaign: Campaign; recipients: CampaignRecipient[] } | null>(null);
  const [pollingId, setPollingId] = useState<number | string | null>(null);


  // Checks whether the template requires an image header
  const needsImage = useMemo(() => {
    const t = templates.find((x) => x.name === template);
    return !!t?.components?.some((c) => c.type?.toUpperCase() === 'HEADER' && c.format === 'IMAGE');
  }, [templates, template]);

  // Splits manual textarea content into trimmed recipient tokens
  function parseManual(): string[] {
    return parseManualRecipients(manualRecipients);
  }

  function failCsvUpload(msg: string) {
    setCsvUploadError(msg);
  }

  function processCsvFile(file: File) {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      return failCsvUpload('Please select a .csv file.');
    }

    const reader = new FileReader();
    reader.onerror = () => failCsvUpload('Could not read the selected file.');
    reader.onload = () => {
      const text = reader.result as string;
      const { valid, invalid, duplicatesRemoved, totalParsed } = parseRecipientCsv(text);

      if (totalParsed === 0) {
        return failCsvUpload('No numbers found in the CSV file.');
      }

      if (valid.length === 0 && invalid.length > 0) {
        return failCsvUpload('No valid Sri Lankan mobile numbers found in the CSV file.');
      }

      if (valid.length > MAX_RECIPIENTS) {
        return failCsvUpload(
          `Too many recipients: The CSV contains ${valid.length} unique numbers (maximum is ${MAX_RECIPIENTS}).`,
        );
      }

      setCsvUploadError(null);
      setCsvFileName(file.name);
      setCsvRecipients(valid);

      toast.success(
        `${valid.length} recipient${valid.length === 1 ? '' : 's'} imported` +
        (duplicatesRemoved > 0 ? ` (${duplicatesRemoved} duplicate${duplicatesRemoved === 1 ? '' : 's'} removed)` : '') +
        '.'
      );

      if (invalid.length > 0) {
        toast.warning(`${invalid.length} invalid number${invalid.length === 1 ? '' : 's'} skipped.`);
      }
    };
    reader.readAsText(file);
  }

  function onCsvDropRejected(rejections: FileRejection[]) {
    const errors = rejections.flatMap((r) => r.errors);
    const hasTooMany = rejections.length > 1 || errors.some((e) => e.code === 'too-many-files');
    const hasInvalidType = errors.some((e) => e.code === 'file-invalid-type');

    const msg = hasTooMany
      ? 'Please upload only one .csv file at a time.'
      : hasInvalidType
        ? 'Invalid file type. Please select a .csv file.'
        : errors[0]?.message || 'Could not upload the selected file.';

    failCsvUpload(msg);
  }

  const {
    getRootProps,
    getInputProps,
    open,
    isDragActive,
    isDragReject,
  } = useDropzone({
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.ms-excel': ['.csv'],
    },
    multiple: false,
    noClick: csvRecipients.length > 0,
    noKeyboard: csvRecipients.length > 0,
    onDropAccepted: (files) => {
      if (files[0]) processCsvFile(files[0]);
    },
    onDropRejected: onCsvDropRejected,
  });

  function clearCsv() {
    setCsvFileName('');
    setCsvRecipients([]);
    setCsvUploadError(null);
  }


  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResults(null);

    if (!connectionId) return setError('Pick a connection.');
    if (!language.trim()) return setError('Language is required.');

    if (activeList.length === 0) {
      return setError(
        recipientTab === 'manual'
          ? 'Add at least one recipient.'
          : recipientTab === 'csv'
            ? 'Upload a CSV with valid recipients.'
            : 'Select a tag that contains valid recipients.',
      );
    }

    if (optoutOn && !optoutText.includes('{link}')) {
      return setError('The opt-out text must contain {link} where the link goes.');
    }

    if (recipientTab === 'manual' && invalidManual.length > 0) {
      return setError(`Only Sri Lankan numbers (+94… or 94…) are allowed. Invalid: ${invalidManual.slice(0, 5).join(', ')}${invalidManual.length > 5 ? '…' : ''}`);
    }

    setBusy(true);
    try {
      const res = await api.post<CampaignCreateResponse>('/v1/campaigns', {
        name,
        connection_id: Number(connectionId),
        template,
        language,
        image: needsImage && image.trim() ? image.trim() : undefined,
        created_by: session?.id ? Number(session.id) : undefined,
        optout_text: optoutOn ? optoutText.trim() : undefined,
        to: activeList.map(normalizeLk),
      });
      // Sending continues in the background: show the pending recipients and
      // poll for progress.
      setResults({ campaign: res.campaign, recipients: res.recipients });
      setPollingId(res.campaign.id);
    } catch (err) {
      setError(err instanceof ApiCallError ? err.message : String(err));
      setBusy(false);
    }
  }

  // Track delivery while the backend dispatches. setTimeout (not setInterval)
  // so a slow request never overlaps the next one.
  useEffect(() => {
    if (pollingId === null) return;
    let timer: number;
    let errors = 0;
    let lastDone = -1;
    let lastProgressAt = Date.now();

    const stop = (msg?: string) => {
      setPollingId(null);
      setBusy(false);
      if (msg) setError(msg);
    };

    const tick = async () => {
      try {
        const detail = await api.get<CampaignDetail>(`/v1/campaigns/${pollingId}`);
        errors = 0;
        setResults({ campaign: detail, recipients: detail.recipients });

        if (isFinished(detail.status)) return stop();

        const done = detail.sent + detail.failed;
        if (done !== lastDone) {
          lastDone = done;
          lastProgressAt = Date.now();
        } else if (Date.now() - lastProgressAt > STALL_MS) {
          return stop('Sending has stalled. Check this campaign on the Campaigns page.');
        }
      } catch {
        if (++errors >= MAX_POLL_ERRORS) return stop('Lost connection while tracking delivery. Check the Campaigns page.');
      }
      timer = window.setTimeout(tick, POLL_MS);
    };

    timer = window.setTimeout(tick, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [pollingId]);

  const parsedManual = parseManual();
  const dedupedManual = [...new Set(parsedManual.map(normalizeLk))];
  const invalidManual = parsedManual.filter((n) => !isLkNumber(n));

  const activeList =
    recipientTab === 'manual'
      ? dedupedManual
      : recipientTab === 'csv'
        ? csvRecipients
        : tagRecipients;
  const recipientCount = activeList.length;

  // Warn before sending which recipients are in this connection's block list.
  const activeKey = activeList.map(normalizeLk).join(',');
  const [blockedPreview, setBlockedPreview] = useState<string[]>([]);
  useEffect(() => {
    const phones = activeKey ? activeKey.split(',').filter(isLkNumber) : [];
    if (!connectionId || phones.length === 0) {
      setBlockedPreview([]);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      api
        .post<{ blocked: string[] }>('/v1/blocklist/check', { account_id: Number(connectionId), phone_numbers: phones })
        .then((r) => !cancelled && setBlockedPreview(r.blocked))
        .catch(() => !cancelled && setBlockedPreview([]));
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [connectionId, activeKey]);
  const overLimit = recipientCount > MAX_RECIPIENTS;
  const dropzoneClass = `csv-dropzone${isDragReject || csvUploadError ? ' reject' : isDragActive ? ' active' : ''}`;

  return (
    <div className="page">
      <header className="page-head">
        <button className="link" onClick={() => navigate('/campaigns')}>← Back to campaigns</button>
        <h1>New campaign</h1>
        <p className="muted">Send a template to one or many recipients and track delivery.</p>
      </header>

      <form className="card" onSubmit={onSubmit}>
        <label>
          Campaign name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="June promo" required />
        </label>

        <label>
          Connection
          <select className="select block" value={connectionId} onChange={(e) => setConnectionId(e.target.value)} required>
            <option value="">Select connection…</option>
            {connections.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.label ? `${c.label} · ${c.phone_number}` : c.phone_number}
              </option>
            ))}
          </select>
        </label>

        <label>
          Template
          {templates.length > 0 ? (
            <select
              className="select block"
              value={template}
              onChange={(e) => {
                setTemplate(e.target.value);
                const t = templates.find((x) => x.name === e.target.value);
                if (t) setLanguage(t.language);
              }}
              required
            >
              <option value="">Select template…</option>
              {templates.map((t) => (
                <option key={`${t.name}-${t.language}`} value={t.name}>
                  {t.name} ({t.language}) · {t.status}
                </option>
              ))}
            </select>
          ) : (
            <input value={template} onChange={(e) => setTemplate(e.target.value)} placeholder="hello_world" required />
          )}
        </label>

        <label>
          Language
          <input list="lang-codes" value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="en_US" required />
          <datalist id="lang-codes">
            <option value="en_US">English (US)</option>
            <option value="en">English</option>
            <option value="si_LK">Sinhala</option>
            <option value="ta_LK">Tamil</option>
          </datalist>
        </label>

        {needsImage && (
          <label>
            Header image <span className="muted">(public URL or media id)</span>
            <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…/banner.jpg" />
          </label>
        )}

        <div>
          <label className="field-label">
            Recipients <span className="muted">(Sri Lankan numbers only — +94… or 94…)</span>
            <span className="limit-pill">
              Max {MAX_RECIPIENTS} per campaign
              <span className="info-tip" role="note" tabIndex={0} aria-label="About the recipient limit">
                i
                <span className="info-tip-text">
                  This limit is set by your admin. Contact an admin if you need to send to more recipients.
                </span>
              </span>
            </span>
          </label>

          <div className="range-tabs recipient-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={recipientTab === 'manual'}
              className={`range-tab${recipientTab === 'manual' ? ' active' : ''}`}
              onClick={() => setRecipientTab('manual')}
            >
              Input Numbers
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={recipientTab === 'csv'}
              className={`range-tab${recipientTab === 'csv' ? ' active' : ''}`}
              onClick={() => setRecipientTab('csv')}
            >
              Upload CSV
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={recipientTab === 'tag'}
              className={`range-tab${recipientTab === 'tag' ? ' active' : ''}`}
              onClick={() => setRecipientTab('tag')}
            >
              Select by Tag
            </button>
          </div>

          {recipientTab === 'manual' ? (
            <div>
              <textarea
                className="add-field"
                value={manualRecipients}
                onChange={(e) => setManualRecipients(e.target.value)}
                rows={5}
                placeholder={'94771234567\n94761234567'}
                aria-label="Enter recipient phone numbers"
              />
              <div className="btn-row recipient-count-row">
                <span className="muted small">One per line or comma-separated</span>
                <span className="muted small">
                  {dedupedManual.length} / {MAX_RECIPIENTS} recipient{dedupedManual.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          ) : recipientTab === 'csv' ? (
            <div className="csv-dropzone-wrapper">
              <div {...getRootProps({ className: dropzoneClass })}>
                <input {...getInputProps()} />
                {csvRecipients.length === 0 ? (
                  <div className="csv-dropzone-prompt">
                    <strong className="csv-dropzone-title">
                      {isDragReject
                        ? DRAG_REJECT_TEXT
                        : isDragActive
                          ? 'Drop the CSV file here…'
                          : 'Drag and drop a .csv file here'}
                    </strong>
                    <span className="muted small">or</span>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        open();
                      }}
                    >
                      Browse File
                    </button>
                    <span className="muted small">Select a .csv file containing phone numbers</span>
                  </div>
                ) : (
                  <div>
                    <div className="csv-file-bar">
                      <span className="csv-file-name">
                        {csvFileName} <span className="muted small">({csvRecipients.length} recipients)</span>
                      </span>
                      <div className="csv-file-actions">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            open();
                          }}
                        >
                          Change file
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearCsv();
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <p className="muted small csv-replace-hint">
                      {isDragReject
                        ? DRAG_REJECT_TEXT
                        : isDragActive
                          ? 'Drop CSV file to replace the current selection…'
                          : 'Drag and drop a new .csv file here to replace'}
                    </p>
                    <div className="csv-numbers-list" aria-label="Loaded CSV phone numbers">
                      {csvRecipients.map((num, idx) => (
                        <span key={idx} className="badge badge-approved csv-number">
                          {num}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {csvUploadError && (
                <p className="note note-bad small" role="alert">{csvUploadError}</p>
              )}
            </div>
          ) : (
            <TagPicker
              connectionId={connectionId}
              selectedTagId={selectedTag?.id ?? null}
              onTagSelected={(tag, phones) => {
                setSelectedTag(tag);
                setTagRecipients(phones);
              }}
              disabled={busy}
            />
          )}
        </div>

        <div>
          <label className="check-row">
            <input type="checkbox" checked={optoutOn} onChange={(e) => setOptoutOn(e.target.checked)} />
            Add an opt-out link to the message
          </label>
          {optoutOn && (
            <>
              <textarea
                className="add-field"
                rows={2}
                maxLength={300}
                value={optoutText}
                onChange={(e) => setOptoutText(e.target.value)}
                aria-label="Opt-out text"
              />
              <p className={optoutText.includes('{link}') ? 'muted small' : 'note note-bad small'}>
                Added under the message. Keep <code>{'{link}'}</code>: each recipient gets their own link, and tapping
                “Yes, stop” adds their number to this connection's block list. For polls it's sent as a separate message.
              </p>
            </>
          )}
        </div>

        {recipientTab === 'manual' && invalidManual.length > 0 && (
          <p className="note note-bad small">{invalidManual.length} number{invalidManual.length === 1 ? '' : 's'} not a valid Sri Lankan number (+94… or 94…).</p>
        )}
        {blockedPreview.length > 0 && (
          <p className="note small">
            {blockedPreview.length} number{blockedPreview.length === 1 ? ' is' : 's are'} in the block list and will not be sent:{' '}
            {blockedPreview.slice(0, 5).join(', ')}{blockedPreview.length > 5 ? '…' : ''}
          </p>
        )}
        {overLimit && (
          <p className="note note-bad small">
            Too many recipients: {recipientCount} unique numbers (maximum is {MAX_RECIPIENTS}).
            Remove {recipientCount - MAX_RECIPIENTS} number{recipientCount - MAX_RECIPIENTS === 1 ? '' : 's'} to continue.
          </p>
        )}

        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={() => navigate('/campaigns')}>Cancel</button>
          <button
            className="btn"
            type="submit"
            disabled={busy || recipientCount === 0 || overLimit || (recipientTab === 'manual' && invalidManual.length > 0)}
          >
            {busy ? 'Sending…' : `Send to ${recipientCount || 0} recipient${recipientCount === 1 ? '' : 's'}`}
          </button>
        </div>
        {error && <p className="note note-bad">{error}</p>}

        {results && (
          <div className="send-results">
            <p className={results.campaign.status === 'completed' ? 'note note-ok' : 'note'}>
              Campaign #{results.campaign.id}: {results.campaign.sent} sent · {results.campaign.failed} failed
              {results.campaign.blocked ? ` · ${results.campaign.blocked} blocked (not sent)` : ''}
              {pollingId !== null ? ' (dispatching in progress…)' : ''}
            </p>
            <ul className="list">
              {results.recipients.map((r) => (
                <li key={r.id} className="list-row">
                  <span>{r.phone_number}</span>
                  <span className={recipientBadge(r.status)} title={r.error ?? ''}>
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" className="btn" onClick={() => navigate('/campaigns')}>Done — back to campaigns</button>
          </div>
        )}
      </form>
    </div>
  );
}
