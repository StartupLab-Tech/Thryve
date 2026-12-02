import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fieldError, get, send, upload } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatManilaDateTime } from '../lib/util';
import { Button } from '../components/ui/Button';
import Icon from '../components/Icon';
import { Field, SelectField, TextareaField, TextField } from '../components/ui/Form';
import { Card, Table } from '../components/ui/Layout';
import { Alert, EmptyState, ErrorState, Pill, Skeleton, useToast } from '../components/ui/Feedback';

const EMPTY = { title: '', location: '', description: '', expected_result: '', error_message: '', severity: 'medium' };
const dateTime = formatManilaDateTime;
const tone = (status) => ['completed', 'closed'].includes(status) ? 'success' : ['awaiting_information', 'reopened'].includes(status) ? 'warning' : ['in_progress', 'under_review', 'ready_for_retest'].includes(status) ? 'info' : 'muted';
const severityTone = (severity) => severity === 'high' ? 'danger' : severity === 'medium' ? 'warning' : 'muted';
const fileSize = (size) => size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;

export default function BugTracking() {
    const { user } = useAuth();
    const superadmin = user.role === 'super_admin';
    const toast = useToast();
    const [result, setResult] = useState(null);
    const [listError, setListError] = useState(null);
    const [page, setPage] = useState(1);
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState(EMPTY);
    const [files, setFiles] = useState([]);
    const [formError, setFormError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [detail, setDetail] = useState(null);
    const [detailError, setDetailError] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [status, setStatus] = useState('');
    const [message, setMessage] = useState('');
    const [statusError, setStatusError] = useState(null);
    const detailRequest = useRef(0);
    const listRequest = useRef(0);
    const fileInput = useRef(null);
    const viewHeading = useRef(null);
    const returnFocus = useRef(null);
    const restoringFocus = useRef(false);

    const load = useCallback(() => {
        const request = ++listRequest.current;
        setListError(null);
        return api(`/bug-reports?page=${page}`).then((response) => {
            if (request === listRequest.current) setResult(response);
        }).catch((error) => {
            if (request === listRequest.current) setListError(error);
        });
    }, [page]);
    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (creating || detail) {
            viewHeading.current?.focus();
            viewHeading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
        } else if (!loadingDetail && !detailError && restoringFocus.current) {
            const selector = returnFocus.current ? `[data-bug-report="${returnFocus.current}"]` : '[data-new-bug-report]';
            const target = [...document.querySelectorAll(selector)].find((element) => element.getClientRects().length > 0);
            target?.focus();
            restoringFocus.current = false;
        }
    }, [creating, detail?.id, loadingDetail, detailError]);

    const openReport = async (id) => {
        returnFocus.current = id;
        const request = ++detailRequest.current;
        setCreating(false);
        setLoadingDetail(true);
        setDetailError(null);
        setStatusError(null);
        setDetail(null);
        try {
            const report = await get(`/bug-reports/${id}`);
            if (request !== detailRequest.current) return;
            setDetail(report);
            setStatus(report.status);
            setMessage('');
        } catch (error) {
            if (request === detailRequest.current) setDetailError(error);
        } finally {
            if (request === detailRequest.current) setLoadingDetail(false);
        }
    };

    const submit = async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setFormError(null);
        const data = new FormData();
        Object.entries(form).forEach(([key, value]) => data.append(key, value));
        files.forEach((file) => data.append('screenshots[]', file));
        try {
            const report = await upload('/bug-reports', data);
            setForm(EMPTY);
            setFiles([]);
            setCreating(false);
            setDetail(report);
            setStatus(report.status);
            setMessage('');
            toast(`Report #${report.id} submitted.`);
            if (page === 1) await load(); else setPage(1);
        } catch (error) {
            setFormError(error);
        } finally {
            setBusy(false);
        }
    };

    const updateStatus = async (event) => {
        event.preventDefault();
        if (busy || status === detail.status) return;
        setBusy(true);
        setStatusError(null);
        try {
            const report = await send('PATCH', `/bug-reports/${detail.id}/status`, { status, expected_status: detail.status, message });
            setDetail(report);
            setStatus(report.status);
            setMessage('');
            toast('Status updated.');
            await load();
        } catch (error) {
            setStatusError(error);
        } finally {
            setBusy(false);
        }
    };

    const meta = result?.meta;
    const statusLabel = (value) => meta?.statuses?.[value] ?? value;
    const field = (key) => ({ value: form[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }), error: fieldError(formError, key) });

    const viewing = Boolean(detail || loadingDetail || detailError);
    const backToReports = () => {
        restoringFocus.current = true;
        ++detailRequest.current;
        setCreating(false);
        setDetail(null);
        setDetailError(null);
        setLoadingDetail(false);
    };
    const startReport = () => {
        returnFocus.current = null;
        ++detailRequest.current;
        setLoadingDetail(false);
        setCreating(true);
        setDetail(null);
        setDetailError(null);
        setFormError(null);
    };
    const screenshotError = fieldError(formError, 'screenshots') ?? files.map((_, index) => fieldError(formError, `screenshots.${index}`)).find(Boolean);

    return (
        <div className="bt-workspace">
            <div className="bt-toolbar">
                {creating || viewing ? <div className="bt-view-heading">
                    <Button className="bt-back" variant="ghost" size="sm" icon="arrow" disabled={busy} onClick={backToReports}>Back to reports</Button>
                    <span className="bt-eyebrow">{creating ? 'New report' : detail ? `Report #${detail.id}` : 'Report details'}</span>
                </div> : <>
                    <div className="bt-intro">
                        <span className="sl-icon fill"><Icon name="alert" /></span>
                        <div><h2>{superadmin ? 'Keep every issue moving.' : 'Something not working?'}</h2>
                            <p>{superadmin ? 'Review reports, update their status, and keep people informed.' : 'Report a problem and follow its progress here.'}</p>
                        </div>
                    </div>
                    <Button data-new-bug-report variant="primary" icon="plus" disabled={busy || !meta || Boolean(user.viewing_as_by)} onClick={startReport}>Report an issue</Button>
                </>}
            </div>

            {creating && <form onSubmit={submit} className="bt-form" aria-busy={busy}>
                <div className="bt-view-title"><h2 className="bt-focus-target" ref={viewHeading} tabIndex={-1}>Tell us what went wrong</h2><p>A few clear details help us understand and fix the issue. Fields marked * are required.</p></div>
                {formError && <Alert tone="danger" title="Report was not submitted">{formError.code === 'validation_failed' ? 'Check the highlighted fields and screenshot limits.' : formError.message}</Alert>}
                <div className="bt-columns">
                    <Card className="bt-section">
                        <div className="bt-section-heading"><h3>Issue details</h3><p>Describe the problem and what you were trying to do.</p></div>
                        <fieldset className="bt-fields" disabled={busy}>
                            <TextField label="Issue title *" placeholder="A short summary of the problem" required maxLength={200} {...field('title')} />
                            <TextField label="Where did it happen? *" placeholder="For example, Chat or Scores" help="Include the page or feature where you noticed the issue." required maxLength={255} {...field('location')} />
                            <TextareaField label="What happened? *" placeholder="What were you doing, and what went wrong?" required maxLength={10000} rows={5} {...field('description')} />
                            <TextareaField label="What did you expect? *" placeholder="Describe what should have happened instead." required maxLength={10000} rows={4} {...field('expected_result')} />
                            <TextareaField label="Error message (optional)" placeholder="Copy the exact error message, if there was one." maxLength={10000} rows={3} {...field('error_message')} />
                        </fieldset>
                    </Card>
                    <div className="bt-aside">
                        <Card className="bt-section">
                            <div className="bt-section-heading"><h3>Impact</h3><p>How much is this affecting your work?</p></div>
                            <SelectField label="Severity *" required disabled={busy} help="Choose the level that best describes the impact." {...field('severity')}>
                                {Object.entries(meta?.severities ?? {}).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </SelectField>
                            <dl className="bt-severity-guide"><div><dt>Low</dt><dd>A small issue; you can keep working.</dd></div><div><dt>Medium</dt><dd>Work is harder, but there is a way around it.</dd></div><div><dt>High</dt><dd>You cannot complete an important task.</dd></div></dl>
                        </Card>
                        <Card className="bt-section">
                            <div className="bt-section-heading"><h3>Screenshots</h3><p>Show us what you saw. This is optional.</p></div>
                            <Field label="Attach screenshots" help="PNG or JPEG · up to 3 files · 4 MB each" error={screenshotError}>
                                {(a11y) => <div className={`bt-upload ${screenshotError ? 'invalid' : ''}`}>
                                    <span className="bt-upload-icon"><Icon name="clip" /></span>
                                    <span className="bt-upload-title">Add a little more context</span>
                                    <input {...a11y} className="bt-file-input" ref={fileInput} type="file" multiple accept="image/png,image/jpeg" disabled={busy} onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
                                </div>}
                            </Field>
                            {files.length > 0 && <div className="bt-selected-files">
                                <ul>{files.map((file, index) => <li key={`${file.name}-${index}`}><Icon name="file" /><span>{file.name}<small>{fileSize(file.size)}</small></span></li>)}</ul>
                                <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setFiles([]); if (fileInput.current) fileInput.current.value = ''; }}>Remove screenshots</Button>
                            </div>}
                        </Card>
                        <div className="bt-privacy"><Icon name="info" /><p>{superadmin ? 'Reports are visible to their reporter and Super Admin.' : 'Only you and Super Admin can view your report and screenshots.'}</p></div>
                    </div>
                </div>
                <div className="bt-form-footer"><p>Your report starts as Submitted. You can follow updates in Bug Tracking.</p><div className="bt-actions"><Button disabled={busy} onClick={backToReports}>Cancel</Button><Button type="submit" variant="primary" icon="arrow" disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</Button></div></div>
            </form>}

            {loadingDetail && <Card><Skeleton lines={6} /></Card>}
            {detailError && <Card><ErrorState>{detailError.message}</ErrorState></Card>}
            {detail && <>
                <div className="bt-report-heading"><div className="bt-badges"><Pill tone={tone(detail.status)}>{statusLabel(detail.status)}</Pill><Pill tone={severityTone(detail.severity)}>{meta?.severities?.[detail.severity] ?? detail.severity} severity</Pill></div><h2 className="bt-focus-target" ref={viewHeading} tabIndex={-1}>{detail.title}</h2><p>Reported by {detail.reporter.name} · {dateTime(detail.created_at)}</p></div>
                <div className="bt-columns bt-detail-columns">
                    <div className="bt-main-column">
                        <Card className="bt-section">
                            <div className="bt-section-heading"><h3>About this issue</h3></div>
                            <dl className="bt-description">
                                <div><dt>Where it happened</dt><dd>{detail.location}</dd></div>
                                <div><dt>What happened</dt><dd>{detail.description}</dd></div>
                                <div><dt>Expected result</dt><dd>{detail.expected_result}</dd></div>
                                <div><dt>Error message</dt><dd className={detail.error_message ? 'bt-error-message' : 'bt-muted'}>{detail.error_message || 'No error message provided.'}</dd></div>
                            </dl>
                        </Card>
                        <Card className="bt-section">
                            <div className="bt-panel-heading"><div className="bt-section-heading"><h3>Screenshots</h3><p>Files attached when this report was submitted.</p></div><span className="bt-count">{detail.attachments.length}</span></div>
                            {detail.attachments.length ? <ul className="bt-attachments">{detail.attachments.map((file) => <li key={file.id}><a href={`/api/bug-reports/${detail.id}/attachments/${file.id}`}><span className="bt-file-icon"><Icon name="file" /></span><span className="bt-file-name">{file.name}<small>{fileSize(file.size)} · Download screenshot</small></span><Icon name="download" /></a></li>)}</ul> : <p className="bt-inline-empty"><Icon name="clip" />No screenshots attached.</p>}
                        </Card>
                        <Card className="bt-section bt-history">
                            <div className="bt-section-heading"><h3>Status history</h3><p>Every status change and message, in one place.</p></div>
                            <ol className="bt-timeline">
                                <li><span className="bt-timeline-dot"><Icon name="plus" /></span><div><strong>Report submitted</strong><span className="bt-history-meta">{detail.reporter.name} · {dateTime(detail.created_at)}</span></div></li>
                                {detail.updates.map((update) => <li key={update.id}><span className={`bt-timeline-dot ${tone(update.to_status)}`}><Icon name={['completed', 'closed'].includes(update.to_status) ? 'check' : 'refresh'} /></span><div><strong>{statusLabel(update.from_status)} <span className="bt-history-arrow">→</span> {statusLabel(update.to_status)}</strong><span className="bt-history-meta">{update.actor.name} · {dateTime(update.created_at)}</span>{update.message && <p className="bt-history-message">{update.message}</p>}</div></li>)}
                            </ol>
                        </Card>
                    </div>
                    <div className="bt-aside">
                        <Card className="bt-section">
                            <div className="bt-section-heading"><h3>Report summary</h3></div>
                            <dl className="bt-summary"><div><dt>Report</dt><dd>#{detail.id}</dd></div><div><dt>Reported by</dt><dd>{detail.reporter.name}</dd></div><div><dt>Submitted</dt><dd>{dateTime(detail.created_at)}</dd></div><div><dt>Last updated</dt><dd>{dateTime(detail.updated_at)}</dd></div></dl>
                        </Card>
                        {superadmin ? <Card className="bt-section">
                            <div className="bt-section-heading"><h3>Update status</h3><p>Keep the reporter informed of your progress.</p></div>
                            <form onSubmit={updateStatus} className="bt-fields" aria-busy={busy}>
                                <SelectField label="Status" value={status} disabled={busy} onChange={(event) => setStatus(event.target.value)} error={fieldError(statusError, 'status')}>
                                    {Object.entries(meta?.statuses ?? {}).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </SelectField>
                                <TextareaField label="Message to reporter (optional)" placeholder="Share an update or explain the next step…" help="Saved with the status change and visible to the reporter." value={message} disabled={busy} onChange={(event) => setMessage(event.target.value)} maxLength={5000} rows={4} error={fieldError(statusError, 'message')} />
                                {statusError && <Alert tone="danger">{statusError.message}{statusError.status === 409 && <Button size="sm" disabled={busy} onClick={() => openReport(detail.id)}>Reload report</Button>}</Alert>}
                                <Button type="submit" variant="primary" disabled={busy || status === detail.status}>{busy ? 'Saving…' : 'Save status update'}</Button>
                            </form>
                        </Card> : <div className="bt-privacy"><Icon name="info" /><p>Super Admin will update the status here as your report is reviewed.</p></div>}
                    </div>
                </div>
            </>}

            {!creating && !viewing && <Card className="bt-reports">
                <div className="bt-panel-heading"><div className="bt-list-heading"><h2>{superadmin ? 'All bug reports' : 'My bug reports'}</h2>{meta && <span className="bt-count">{meta.total}</span>}</div><Button size="sm" icon="refresh" disabled={busy} onClick={load}>Refresh</Button></div>
                <p className="bt-list-description">{superadmin ? 'Open a report to review the details and update its status.' : 'Your reports and their latest status. Open one to see updates.'}</p>
                {listError ? <ErrorState onRetry={load}>{listError.message}</ErrorState> : !result ? <Skeleton lines={4} /> : !result.data.length ? <EmptyState icon="check" title="No bug reports yet">{superadmin ? 'Reports from your team will appear here.' : 'When you report an issue, you can follow its progress here.'}</EmptyState> : <>
                    <div className="bt-desktop-list"><Table caption={superadmin ? 'All bug reports' : 'My bug reports'} columns={[
                        { key: 'issue', label: 'Issue' }, ...(superadmin ? [{ key: 'reporter', label: 'Reported by' }] : []),
                        { key: 'severity', label: 'Severity' }, { key: 'status', label: 'Status' }, { key: 'date', label: 'Submitted' },
                    ]} rows={result.data.map((report) => ({
                        issue: <div className="bt-issue-cell"><span className="bt-report-id">#{report.id}</span><button data-bug-report={report.id} className="bt-issue-link" disabled={busy} onClick={() => openReport(report.id)}>{report.title}</button><small>{report.location}</small></div>,
                        reporter: <span className="bt-reporter-name">{report.reporter.name}</span>, severity: <Pill tone={severityTone(report.severity)}>{meta.severities[report.severity]}</Pill>,
                        status: <Pill tone={tone(report.status)}>{statusLabel(report.status)}</Pill>, date: <span className="bt-date">{dateTime(report.created_at)}</span>,
                    }))} /></div>
                    <div className="bt-mobile-list">{result.data.map((report) => <button key={report.id} data-bug-report={report.id} className="bt-mobile-report" disabled={busy} onClick={() => openReport(report.id)}>
                        <span className="bt-mobile-top"><span className="bt-report-id">#{report.id}</span><Pill tone={tone(report.status)}>{statusLabel(report.status)}</Pill></span>
                        <strong>{report.title}</strong><span className="bt-mobile-location">{report.location}</span>
                        <span className="bt-mobile-bottom"><Pill tone={severityTone(report.severity)}>{meta.severities[report.severity]} severity</Pill><span>{superadmin ? report.reporter.name : dateTime(report.created_at)}</span></span>
                        {superadmin && <span className="bt-date">{dateTime(report.created_at)}</span>}
                    </button>)}</div>
                    <div className="bt-pagination"><span>{meta.total} {meta.total === 1 ? 'report' : 'reports'} · Page {meta.current_page} of {meta.last_page}</span><div className="bt-actions"><Button size="sm" disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" disabled={busy || page >= meta.last_page} onClick={() => setPage(page + 1)}>Next</Button></div></div>
                </>}
            </Card>}
        </div>
    );
}
