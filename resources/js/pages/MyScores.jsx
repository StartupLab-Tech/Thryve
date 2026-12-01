import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useRouter } from '../lib/router';
import Icon from '../components/Icon';
import { Button } from '../components/ui/Button';
import { Alert, Skeleton } from '../components/ui/Feedback';
import { AREA_QUESTION, CHECKLIST, LEVEL_WORD, RUBRIC, WHAT_WAS_MISSING } from '../lib/promptGuide';

const AREAS = ['clarity', 'context', 'specifics', 'refinement', 'verification'];
const LABEL = { clarity: 'Clarity', context: 'Context', specifics: 'Specifics', refinement: 'Refinement', verification: 'Verification' };
const STEADY_BELOW = 0.3; // a change smaller than this is called steady
const LAST_SEEN_KEY = 'thryve.scores.lastSeen';

const f1 = (v) => (v == null ? '—' : Number(v).toFixed(1));
const levelOf = (v) => Math.max(1, Math.min(5, Math.floor(v + 1e-9)));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const dateText = (iso) => new Date(iso).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });

/** The area where a conversation scored lowest (the first one on a tie). Areas without a score are skipped. */
const biggestMiss = (scores) => AREAS.filter((k) => scores[k] != null).reduce((low, k) => (low === null || scores[k] < scores[low] ? k : low), null);

/** Open the conversation with the most to learn from first: the lowest score among the newest five, ignoring deleted chats. */
function defaultPick(recent) {
    const pool = recent.slice(0, 5).filter((r) => !r.deleted);
    return (pool.length ? pool.reduce((a, b) => (b.average < a.average ? b : a)) : recent[0])?.conversation_id ?? null;
}

const Pips = ({ value }) => <div className="ms-pips" aria-hidden="true">{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= value ? 'on' : ''} />)}</div>;

// A person's own prompt scores for the last 90 days. The server uses the signed-in person: no one else's results can load here.
// Everything below is shown from stored results; opening this page never calls the AI.
export default function MyScores() {
    const { navigate } = useRouter();
    const [d, setD] = useState(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const [fresh, setFresh] = useState(0);

    useEffect(() => {
        let active = true;
        setD(null); setError('');
        api('/analysis/mine').then((r) => {
            if (!active) return;
            setD(r.data);
            // "Scored since your last visit" is a per-browser convenience: the first visit has nothing to compare with.
            try {
                const newest = r.data.recent.reduce((max, x) => (x.scored_at > max ? x.scored_at : max), '');
                const seen = localStorage.getItem(LAST_SEEN_KEY);
                setFresh(seen ? r.data.recent.filter((x) => x.scored_at > seen).length : 0);
                if (newest) localStorage.setItem(LAST_SEEN_KEY, newest);
            } catch { /* private window: no banner */ }
        }).catch((e) => { if (active) setError(e.message); });
        return () => { active = false; };
    }, [retry]);

    const enough = d ? d.totals.conversations >= d.min_sample : false;
    const unavailable = d && (!d.state.enabled || !d.state.agent_ready);

    return <div className="ms" aria-label="My prompt scores">
        <header className="ms-head">
            <span className="ms-eyebrow">MY PROMPT SCORES</span>
            <h2>Learn from your own chats</h2>
            <p>Each chat is scored 1 to 5 on five areas of how you write to the AI. This page turns those scores into one thing to work on, shows where you lose points, and lets you review each chat. It describes your prompting only, not your work or performance, and only you can see it.</p>
        </header>

        {error && <Alert tone="danger" title="Could not load your scores"><p>{error}</p><Button size="sm" onClick={() => setRetry((n) => n + 1)}>Try again</Button></Alert>}
        {!d && !error && <div className="sl-card ms-card" role="status"><Skeleton lines={8} /></div>}

        {unavailable && <Alert tone={d.state.enabled ? 'warning' : 'info'} title={d.state.enabled ? 'Scoring is still being set up' : 'Scoring is not switched on yet'}>
            {d.state.enabled ? 'Nothing is scored yet. Your results will appear here once it is ready.' : 'Your administrator has not turned it on, so new chats are not being scored.'}
        </Alert>}

        {d && d.totals.conversations === 0 && !unavailable && <FirstScore navigate={navigate} />}

        {d && d.totals.conversations > 0 && <>
            {fresh > 0 && <div className="ms-banner">
                <Icon name="star" />
                <span className="grow"><b>{plural(fresh, 'chat was', 'chats were')} scored since your last visit.</b> <span className="ms-note">Your lowest-scoring recent chat is open in step {enough ? 3 : 1}.</span></span>
                <button type="button" className="ms-link" onClick={() => document.getElementById('ms-review')?.scrollIntoView({ block: 'start' })}>Go to my chats</button>
            </div>}
            <Strip d={d} />
            {!enough && <section className="sl-card ms-card">
                <h2>{plural(d.min_sample - d.totals.conversations, 'more scored chat')} unlock your focus and patterns</h2>
                <p className="ms-sub">Patterns need at least {d.min_sample} scored chats, so one unusual chat cannot decide your advice. You can already review each scored chat below.</p>
                <div className="ms-bar" role="progressbar" aria-valuemin="0" aria-valuemax={d.min_sample} aria-valuenow={d.totals.conversations}><span style={{ width: `${d.totals.conversations / d.min_sample * 100}%` }} /></div>
                <p className="ms-note"><b>{d.totals.conversations} of {d.min_sample}</b> scored chats</p>
            </section>}
            {enough && d.learning.focus && <FocusStep focus={d.learning.focus} navigate={navigate} />}
            {enough && <PatternsStep areas={d.learning.areas} total={d.totals.conversations} />}
            <ReviewStep recent={d.recent} enough={enough} stepNo={enough ? 3 : 1} navigate={navigate} />
            {enough && <GrowthStep learning={d.learning} />}
        </>}
        {d && <GradingSystem notes={d.notes} />}
        {d && d.totals.conversations > 0 && <HowScoringWorks coverage={d.coverage} />}
    </div>;
}

const FAIR_RULES = [
    ['Length is not rewarded', 'A short, clear prompt is never marked down.'],
    ['Language style is not marked', 'Grammar, dialect, Taglish and accent do not affect a score.'],
    ['No guessing', 'Only what is visible in that chat counts. Missing intent is not assumed.'],
    ['Tricks do not work', 'The chat is treated as plain text, so words in it that try to influence the grader are ignored.'],
];

function GradingSystem({ notes = [] }) {
    return <section className="sl-card ms-card ms-grading" id="ms-grading">
        <span className="ms-eyebrow">THE GRADING SYSTEM</span>
        <h2>How your chats are graded</h2>
        <p className="ms-sub">After a chat goes quiet, a separate AI reads it and gives five scores from 1 (starting) to 5 (excellent). The five areas are judged on their own, across the whole conversation. The aim is coaching, not ranking.</p>
        <div className="ms-gareas">
            {AREAS.map((k) => <div className="ms-garea" key={k}>
                <b>{LABEL[k]}</b>
                <span className="q">{AREA_QUESTION[k]}</span>
                <p><span className="lv hi">5 · {LEVEL_WORD[5]}</span>{RUBRIC[k][5]}</p>
                <p><span className="lv lo">1 · {LEVEL_WORD[1]}</span>{RUBRIC[k][1]}</p>
            </div>)}
        </div>
        <div className="ms-gcols">
            <div>
                <h3 className="ms-h4">Fair by design</h3>
                <ul className="ms-glist">{FAIR_RULES.map(([t, s]) => <li key={t}><b>{t}.</b> {s}</li>)}</ul>
            </div>
            <div>
                <h3 className="ms-h4">What you get for each chat</h3>
                <ul className="ms-glist">
                    <li><b>Five scores</b> and an average that Thryve works out itself.</li>
                    <li><b>A topic and a short task label</b> for the kind of work it was.</li>
                    <li><b>One practical tip</b> aimed at your lowest-scoring area.</li>
                    <li><b>A stronger version of one prompt</b>, with sensitive details removed and a short reason it works better.</li>
                </ul>
            </div>
            <div>
                <h3 className="ms-h4">Good to know</h3>
                <ul className="ms-glist">
                    <li><b>One-message chats</b> have no follow-up, so Refinement is left out and the average uses the other four areas.</li>
                    <li><b>Not scored:</b> a chat with no message from you, or one that cannot be read.</li>
                    <li><b>Changed chats</b> are scored again, because new messages change the picture.</li>
                    <li><b>It describes how you prompt</b>, not your work, and only you can see it.</li>
                </ul>
            </div>
        </div>
        {notes.length > 0 && <div className="ms-gnotes">{notes.map((n) => <p className="ms-note" key={n}>{n}</p>)}</div>}
    </section>;
}

function FirstScore({ navigate }) {
    return <>
        <section className="sl-card ms-card">
            <h2>Your first score is on its way</h2>
            <p className="ms-sub">You do not have a scored chat yet. Here is what happens next.</p>
            <div className="ms-steps">
                <div><b>1 · Chat as you normally do</b><p className="ms-note">Use the AI for real work.</p></div>
                <div><b>2 · Give it about 15 minutes</b><p className="ms-note">A chat is scored once it has been quiet for a while.</p></div>
                <div><b>3 · Review it here</b><p className="ms-note">You will see what scored low, what a better version looks like, and a tip.</p></div>
            </div>
            <Button variant="primary" onClick={() => navigate('/chat')}>Start a chat</Button>
        </section>
        <section className="sl-card ms-card">
            <h2>What this page will teach you</h2>
            <p className="ms-sub">After 5 scored chats it finds your pattern: the area you lose points in most often.</p>
            <div className="ms-steps">
                <div><b>1 · Your focus</b><p className="ms-note">One area to work on, with a short checklist for your next chat.</p></div>
                <div><b>2 · Your patterns</b><p className="ms-note">How often each area scored low across your chats.</p></div>
                <div><b>3 · Your chats</b><p className="ms-note">Open any chat to see its scores, what each level means, and how it compares with your best.</p></div>
            </div>
        </section>
    </>;
}

function Strip({ d }) {
    const scored = d.dimensions.filter((x) => x.average != null);
    const best = scored.length ? scored.reduce((a, b) => (b.average > a.average ? b : a)) : null;
    const comparable = d.totals.previous_average != null && d.totals.previous_conversations >= d.min_sample && d.totals.average != null;
    const delta = comparable ? d.totals.average - d.totals.previous_average : null;
    return <section className="ms-strip" aria-label="Summary">
        <div className="sl-card ms-stat"><span className="l">Overall score</span><strong>{f1(d.totals.average)} <small>/ 5</small></strong><span className="ms-note">{d.totals.average == null ? '' : LEVEL_WORD[levelOf(d.totals.average)]}</span></div>
        <div className="sl-card ms-stat"><span className="l">Since the 90 days before</span><strong>{delta == null ? '—' : `${delta >= 0 ? '+' : ''}${f1(delta)}`}</strong><span className="ms-note">{delta == null ? 'Not enough earlier chats' : 'Overall average change'}</span></div>
        <div className="sl-card ms-stat"><span className="l">Chats scored</span><strong>{d.totals.conversations}</strong><span className="ms-note">Of {d.coverage.eligible} in the last 90 days</span></div>
        <div className="sl-card ms-stat"><span className="l">Strongest area</span><strong>{best ? best.label : '—'}</strong><span className="ms-note">{best ? `${f1(best.average)} / 5 on average` : 'Not enough results yet'}</span></div>
    </section>;
}

// Step 1: the one area to work on, with what the level means and a checklist for the next prompt.
function FocusStep({ focus, navigate }) {
    const here = levelOf(focus.average);
    const progress = Math.min(100, focus.last_five_average / focus.goal * 100);
    return <section className="sl-card ms-card">
        <span className="ms-step"><i>1</i><span className="ms-eyebrow">YOUR FOCUS</span></span>
        <h2>Work on one thing at a time</h2>
        <p className="ms-sub">We pick the area where you score lowest across your scored chats. Fix this first and your overall score rises the most.</p>
        <div className="ms-focus">
            <div>
                <p className="ms-h4">Your lowest area</p>
                <h3>{focus.label}</h3>
                <p>Average <b>{f1(focus.average)} / 5</b>. You scored 2 or lower in <b>{focus.low} of {focus.samples}</b> chats.</p>
                <p className="ms-h4" style={{ marginTop: 16 }}>Your last {focus.recent.length} scores, oldest to newest</p>
                <div className="ms-dots">{focus.recent.map((v, i) => <span key={i} className={v <= 2 ? 'low' : v >= 4 ? 'hi' : 'mid'}>{v}</span>)}</div>
                <div className="ms-goal">
                    <b>Goal:</b> average {focus.goal}.0 or better on your next 5 chats
                    <div className="ms-bar" role="progressbar" aria-valuemin="0" aria-valuemax={focus.goal} aria-valuenow={focus.last_five_average}><span style={{ width: `${progress}%` }} /></div>
                    <span className="ms-note">Last 5 chats: {f1(focus.last_five_average)} average, {focus.last_five_average >= focus.goal ? 'goal reached' : `${f1(focus.goal - focus.last_five_average)} to go`}</span>
                </div>
            </div>
            <div>
                <div className="ms-levels">
                    <div className="ms-level"><b>Where you are · level {here}</b>{RUBRIC[focus.key][here]}</div>
                    <div className="ms-level next"><b>Next · level {focus.goal}</b>{RUBRIC[focus.key][focus.goal]}</div>
                </div>
                <p className="ms-h4">Before you send your next prompt</p>
                <ul className="ms-check">{CHECKLIST[focus.key].map((t) => <li key={t}><label><input type="checkbox" /> {t}</label></li>)}</ul>
                <Button variant="primary" onClick={() => navigate('/chat')}>Try it in a new chat</Button>
            </div>
        </div>
        <span className="ms-src">Worked out from your stored scores. The checklist is fixed guidance for each area, not AI output.</span>
    </section>;
}

// Step 2: how often each area scored low, and how the scores spread.
function PatternsStep({ areas, total }) {
    const rows = areas.filter((a) => a.applicable > 0).sort((a, b) => b.low / b.applicable - a.low / a.applicable);
    const top = rows[0];
    return <section className="sl-card ms-card">
        <span className="ms-step"><i>2</i><span className="ms-eyebrow">YOUR PATTERNS</span></span>
        <h2>Where you lose points</h2>
        <p className="ms-sub">How your scores spread in each area. Low means a score of 1 or 2.</p>
        {top && (top.low > 0
            ? <div className="ms-insight"><Icon name="alert" /><span><b>Your most repeated miss is {top.label}.</b> You scored 2 or lower in it in {top.low} of {top.applicable} chats ({Math.round(top.low / top.applicable * 100)}%).</span></div>
            : <div className="ms-insight good"><Icon name="check" /><span><b>No area scored 2 or lower.</b> Keep going, and look at the focus above to move up a level.</span></div>)}
        <div>
            {rows.map((a, k) => <div className={`ms-pr${k === 0 && a.low > 0 ? ' top' : ''}`} key={a.key}>
                <span className="nm">{a.label}</span>
                <div className="ms-dist" role="img" aria-label={`${a.label}: ${a.counts.map((c, j) => `${plural(c, 'chat')} scored ${j + 1}`).join(', ')}`}>
                    {a.counts.map((c, j) => c > 0 && <i key={j} style={{ width: `${c / a.applicable * 100}%`, background: `var(--d${j + 1})` }} title={`${plural(c, 'chat')} scored ${j + 1}`} />)}
                </div>
                <span className="low"><b>{a.low} of {a.applicable}</b> low{total - a.applicable > 0 && <span className="ms-note"> ({total - a.applicable} n/a)</span>}</span>
            </div>)}
        </div>
        <div className="ms-legend">{[1, 2, 3, 4, 5].map((k) => <span key={k} style={{ '--c': `var(--d${k})` }}>Score {k}</span>)}</div>
        <span className="ms-src">Counted from your stored scores. "n/a" means a chat with a single message from you, which has nothing to follow up, so it is left out of Refinement.</span>
    </section>;
}

// Step 3: pick a chat to see what scored low, what each level means, and how it compares with your best on the same topic.
function ReviewStep({ recent, enough, stepNo, navigate }) {
    const [sel, setSel] = useState(() => defaultPick(recent));
    const [filter, setFilter] = useState('all');
    const visible = recent.filter((r) => filter === 'all' || (filter === 'low' && r.average < 3) || (filter === 'high' && r.average >= 4));
    const current = visible.find((r) => r.conversation_id === sel) ?? visible[0] ?? null;
    return <section className="sl-card ms-card" id="ms-review">
        <span className="ms-step"><i>{stepNo}</i><span className="ms-eyebrow">YOUR CHATS</span></span>
        <h2>Review a chat</h2>
        <p className="ms-sub">Pick a chat to see what scored low, what each score means{enough ? ', and how it compares with your best chat on the same topic' : ''}.</p>
        <div className="ms-rv">
            <div>
                <div className="ms-filters" role="group" aria-label="Filter chats">
                    {[['all', 'All'], ['low', 'Below 3'], ['high', '4 and up']].map(([k, l]) => <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
                </div>
                <div className="ms-list">
                    {visible.length === 0 && <p className="ms-note">No chats match.</p>}
                    {visible.map((r) => {
                        const miss = biggestMiss(r.scores);
                        return <button type="button" className="ms-ci" key={r.conversation_id} aria-pressed={current?.conversation_id === r.conversation_id} onClick={() => setSel(r.conversation_id)}>
                            <b>{r.title}</b><span className="sc">{f1(r.average)}</span>
                            <small>{dateText(r.at)} · {r.task_label}</small>
                            {miss && <span className="miss">Biggest miss: {LABEL[miss]}</span>}
                        </button>;
                    })}
                </div>
            </div>
            {current ? <ChatDetail chat={current} recent={recent} enough={enough} navigate={navigate} /> : <div className="ms-detail"><p className="ms-note">Choose a chat on the left.</p></div>}
        </div>
        <span className="ms-src">Scores, task and tip are stored results. "Your message" is read from your own chat, with no AI call. The AI gives no reason for each score, so each score is explained by the written meaning of its level.</span>
    </section>;
}

function ChatDetail({ chat, recent, enough, navigate }) {
    const miss = biggestMiss(chat.scores);
    const shared = (x) => chat.topics.find((t) => x.topics.includes(t));
    const best = enough ? recent.filter((x) => x !== chat && !x.deleted && shared(x)).sort((a, b) => b.average - a.average)[0] : null;
    return <div className="ms-detail" aria-live="polite">
        <div>
            <h3>{chat.title}</h3>
            <div className="ms-meta">
                <span>{dateText(chat.at)}</span><span>·</span><span>{chat.task_label}</span>
                {chat.topics.map((t) => <span className="ms-tag" key={t}>{t}</span>)}
                <span className="total">{f1(chat.average)} <small>/ 5</small></span>
            </div>
        </div>
        <div>
            {AREAS.map((k) => {
                const v = chat.scores[k];
                if (v == null) return <div className="ms-ar" key={k}><span className="nm">{LABEL[k]}</span><span>n/a</span><span className="d">You sent one message, so there was no answer to follow up on.</span></div>;
                return <div className={`ms-ar${k === miss && v <= 3 ? ' worst' : ''}`} key={k}>
                    <span className="nm">{LABEL[k]}</span><Pips value={v} />
                    <span className="d"><b>{v} / 5</b> · {RUBRIC[k][v]}{k === miss && v <= 3 ? <b style={{ color: 'var(--amber-700)' }}> · Biggest miss</b> : null}</span>
                </div>;
            })}
        </div>
        <div className="ms-prompt">
            {chat.deleted || !chat.message
                ? <div className="ms-msg gone"><small>Your message</small>{chat.deleted ? 'Not shown. You deleted this chat. Its score is kept.' : 'Not available.'}</div>
                : <div className="ms-msg"><small>Your message</small>“{chat.message}”</div>}
            {chat.rewrite && !chat.deleted && <div className="ms-better">
                <small>A stronger version of your prompt</small>
                <p className="ms-better-text">{chat.rewrite.improved}</p>
                {chat.rewrite.explanation && <p className="ms-better-why"><strong>Why it works better:</strong> {chat.rewrite.explanation}</p>}
            </div>}
        </div>
        {miss && chat.scores[miss] <= 3 && <div className="ms-level miss"><b>What was missing</b>{WHAT_WAS_MISSING[miss]}</div>}
        <div className="ms-tipbox"><b>Tip for this chat</b><p>{chat.tip}</p></div>
        {miss && chat.scores[miss] < 5 && <div className="ms-level next"><b>To score {chat.scores[miss] + 1} in {LABEL[miss]}</b>{RUBRIC[miss][chat.scores[miss] + 1]}</div>}
        {enough && best && best.average > chat.average && <Compare chat={chat} best={best} topic={shared(best)} />}
        {enough && best && best.average <= chat.average && <p className="ms-note"><b>This is your best {shared(best)} chat so far.</b> Use it as your example for the next one.</p>}
        {!chat.deleted && <div><Button size="sm" onClick={() => navigate(`/chat/${chat.conversation_id}`)}>Open this chat</Button></div>}
    </div>;
}

function Compare({ chat, best, topic }) {
    return <div>
        <p className="ms-h4" style={{ marginBottom: 6 }}>Compared with your best {topic} chat: “{best.title}” ({f1(best.average)})</p>
        <table className="ms-cmp">
            <thead><tr><th>Area</th><th className="n">This chat</th><th className="n">Your best</th><th className="n">Gap</th></tr></thead>
            <tbody>{AREAS.map((k) => {
                const x = chat.scores[k]; const y = best.scores[k];
                if (x == null || y == null) return <tr key={k}><td>{LABEL[k]}</td><td className="n">{x ?? 'n/a'}</td><td className="n">{y ?? 'n/a'}</td><td className="n">—</td></tr>;
                const g = x - y;
                return <tr key={k}><td>{LABEL[k]}</td><td className="n">{x}</td><td className="n">{y}</td><td className="n"><span className={`ms-gap ${g < 0 ? 'neg' : g > 0 ? 'pos' : ''}`}>{g > 0 ? '+' : ''}{g}</span></td></tr>;
            })}</tbody>
        </table>
    </div>;
}

// Step 4: are you getting better, and where do you score lowest.
function GrowthStep({ learning }) {
    const improving = learning.areas.filter((a) => a.change != null && a.change >= STEADY_BELOW);
    const judged = learning.topics.filter((t) => t.conversations >= 2);
    const lowest = judged.length ? judged.reduce((a, b) => (b.average < a.average ? b : a)) : null;
    return <section className="sl-card ms-card">
        <span className="ms-step"><i>4</i><span className="ms-eyebrow">YOUR GROWTH</span></span>
        <h2>Are you getting better?</h2>
        <p className="ms-sub">Your last 90 days compared with the 90 days before, and where in your work you score lowest.</p>
        {improving.length > 0 && <div className="ms-wins"><b>What is working:</b> {improving.map((a) => `${a.label} is up ${f1(a.change)} (from ${f1(a.previous_average)} to ${f1(a.average)})`).join('; ')}.</div>}
        <div className="ms-grow">
            <div>
                <p className="ms-h4" style={{ marginBottom: 6 }}>By area · before vs now</p>
                {learning.areas.map((a) => <div className="ms-gr" key={a.key}>
                    <span className="nm">{a.label}</span>
                    <div className="ms-twin"><i className="p"><b style={{ width: `${(a.previous_average ?? 0) / 5 * 100}%` }} /></i><i className="c"><b style={{ width: `${(a.average ?? 0) / 5 * 100}%` }} /></i></div>
                    <span className="v">{a.change == null ? <span className="ms-chip">No earlier data</span> : Math.abs(a.change) < STEADY_BELOW ? <span className="ms-chip">Steady</span> : <span className={`ms-chip ${a.change > 0 ? 'up' : 'down'}`}>{a.change > 0 ? '▲ Improving' : '▼ Slipping'} {f1(Math.abs(a.change))}</span>}<strong>{f1(a.average)}</strong></span>
                </div>)}
                <div className="ms-legend"><span style={{ '--c': 'var(--d3)' }}>Previous 90 days</span><span style={{ '--c': 'var(--brand)' }}>Last 90 days</span></div>
            </div>
            <div>
                <p className="ms-h4" style={{ marginBottom: 10 }}>By topic · average score</p>
                <div className="ms-tb">{learning.topics.map((t) => <div className={`row${lowest && lowest.id === t.id ? ' lowest' : ''}`} key={t.id}>
                    <div><span>{t.name}</span><span>{f1(t.average)} · {plural(t.conversations, 'chat')}</span></div>
                    <div className="bar"><b style={{ width: `${t.average / 5 * 100}%` }} /></div>
                </div>)}</div>
                {lowest && <p className="ms-note" style={{ marginTop: 14 }}><b>{lowest.name}</b> is where you score lowest.{lowest.weakest_area ? <> The weakest area there is <b>{lowest.weakest_area.label}</b> ({f1(lowest.weakest_area.average)}).</> : null} Topics with a single chat are shown but not compared.</p>}
            </div>
        </div>
        <span className="ms-src">Worked out from your stored scores and the topics picked for each chat. A change under {STEADY_BELOW} is called steady.</span>
    </section>;
}

function HowScoringWorks({ coverage }) {
    return <section className="sl-card ms-card">
        <details className="ms-how">
            <summary>How scoring works <span className="ms-note" style={{ fontWeight: 500, fontFamily: 'var(--font-body)' }}>Show</span></summary>
            <div className="body">
                <p>An AI reads each finished chat and rates five areas from 1 to 5 against a written guide. Thryve works out every average, count and trend itself, and never asks the AI when you open this page. Nobody is ranked, and this is not a measure of how well you do your job.</p>
                <div className="ms-counts">
                    <span><b>{coverage.analyzed}</b>scored</span><span><b>{coverage.pending}</b>waiting to be scored</span><span><b>{coverage.stale}</b>changed after scoring</span><span><b>{coverage.unassessable + coverage.failed}</b>could not be scored</span>
                </div>
                <p className="ms-note">{coverage.eligible} {coverage.eligible === 1 ? 'chat' : 'chats'} in the last 90 days. "Waiting" chats are scored about 15 minutes after they go quiet, or will be tried again. "Changed after scoring" chats had new messages, so they will be scored again.</p>
            </div>
        </details>
    </section>;
}
