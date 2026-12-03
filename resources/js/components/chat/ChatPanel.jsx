import { useMemo, useRef, useState } from 'react';
import Icon from '../Icon';
import { Skeleton } from '../ui/Feedback';
import { Menu } from '../ui/Overlay';
import { ago, hue, useNow } from './chatUtil';
import AgentAvatar from './AgentAvatar';

// The left panel: New chat, the assistants this person may use, then their recent chats.
// Choosing an assistant filters the chats and sets who the next new chat is with; the chip clears the filter.
export default function ChatPanel({ agents, picked, filter, onPick, onClearFilter, list, query, onQuery, archived, onArchived, currentId, onOpen, onNew, onRename, onArchive, onDelete }) {
    useNow(30000); // keeps the "5 min" labels moving
    const searchBox = useRef(null);
    const several = (agents?.length ?? 0) > 1; // a person with one assistant has nothing to choose, so the section is hidden
    const pickedAgent = agents?.find((a) => a.id === picked);

    // With many assistants the list would push the chats out of view, so it can be folded down to the chosen one.
    // The choice is remembered per browser; a long list starts folded.
    const [open, setOpen] = useState(() => {
        try {
            const saved = localStorage.getItem('chat.assistants.open');
            if (saved !== null) return saved === '1';
        } catch { /* storage blocked: fall back to the default */ }
        return (agents?.length ?? 0) <= 4;
    });
    const toggleAgents = () => setOpen((v) => {
        try { localStorage.setItem('chat.assistants.open', v ? '0' : '1'); } catch { /* ignore */ }
        return !v;
    });
    const shownAgents = open || !pickedAgent ? (agents ?? []) : [pickedAgent];

    // Counts show how many chats each assistant has; only meaningful for the plain, unfiltered list.
    const counts = useMemo(() => {
        if (!list || query || archived) return null;
        return list.reduce((m, c) => { if (c.agent) m[c.agent.id] = (m[c.agent.id] ?? 0) + 1; return m; }, {});
    }, [list, query, archived]);

    const rows = (list ?? []).filter((c) => !filter || c.agent?.id === filter);
    const filterAgent = agents?.find((a) => a.id === filter);

    // The search box is always shown. Clearing it (button or Esc) keeps the cursor in the box so the next search can start at once.
    const clearSearch = () => { onQuery(''); searchBox.current?.focus(); };
    const searchLabel = archived ? 'Search archived chats' : 'Search chats';

    return (
        <div className="pin">
            <div className="cw-sec cw-top">
                {several ? (
                    <button type="button" className="cw-fold" aria-expanded={open} aria-controls="cw-agents" onClick={toggleAgents}>
                        <span>Assistants</span><span className="n">{agents.length}</span>
                        <Icon name="chev-down" className={open ? '' : 'rot'} />
                    </button>
                ) : <span>Chats</span>}
                <button type="button" className="sl-btn primary cw-new" title={several && pickedAgent ? `New chat with ${pickedAgent.name}` : undefined} onClick={() => onNew()}>
                    <Icon name="plus" />
                    <span>New chat</span>
                </button>
            </div>

            {several && (
                <>
                    <div id="cw-agents" className={`cw-agents ${open ? 'open' : 'folded'}`} role="group" aria-label="Assistants">
                        {shownAgents.map((a) => (
                            <button key={a.id} type="button" className={`cw-ag ${picked === a.id ? 'on' : ''}`} aria-pressed={picked === a.id} title={a.description || undefined} onClick={() => onPick(a.id)}>
                                <AgentAvatar agent={a} agents={agents} />
                                <span className="t"><b>{a.name}</b>{a.description && <small>{a.description}</small>}</span>
                                {counts && <span className="n" aria-label={`${counts[a.id] ?? 0} chats`}>{counts[a.id] ?? 0}</span>}
                            </button>
                        ))}
                    </div>
                </>
            )}

            <div className="cw-sec">
                <span>{archived ? 'Archived chats' : 'Recent chats'}</span>
                <span className="acts">
                    <button type="button" onClick={() => onArchived(!archived)}>{archived ? 'Back to chats' : 'Archived'}</button>
                </span>
            </div>

            <label className="cw-search">
                <Icon name="search" /><span className="sr-only">{searchLabel}</span>
                <input ref={searchBox} type="search" placeholder={searchLabel} value={query} onChange={(e) => onQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); clearSearch(); } }} />
                {query && <button type="button" className="cw-clear" aria-label="Clear search" onClick={clearSearch}><Icon name="x" /></button>}
            </label>

            {filterAgent && (
                <div className="cw-filter">
                    <button type="button" className="cw-chip" onClick={onClearFilter} aria-label={`Showing ${filterAgent.name} chats only. Show all assistants`}>
                        <i className={`dot ${hue(agents, filterAgent.id)}`} />{filterAgent.name}<Icon name="x" />
                    </button>
                </div>
            )}

            <nav className="cw-chats" aria-label="Chats">
                {list === null && <div className="p-2"><Skeleton lines={4} /></div>}
                {list && rows.length === 0 && (
                    <p className="cw-none">
                        {query ? 'No chats match your search.' : archived ? 'Nothing archived.' : filterAgent ? `No chats with ${filterAgent.name} yet.` : 'No chats yet. Start one above.'}
                    </p>
                )}
                {rows.map((c) => (
                    <div key={c.id} className={`cv ${currentId === c.id ? 'on' : ''}`}>
                        <button type="button" className="cv-main" aria-current={currentId === c.id ? 'page' : undefined} onClick={() => onOpen(c.id)}>
                            <span className="t">{c.title}</span>
                            <small><i className={`dot ${hue(agents, c.agent?.id)}`} />{c.agent?.name ?? 'Assistant'}<span className="when">{ago(c.last_message_at)}</span></small>
                        </button>
                        <div className="cv-menu">
                            <Menu label={`Actions for ${c.title}`} triggerClass="cw-rowbtn" items={[
                                { label: 'Rename', icon: 'edit', onSelect: () => onRename(c) },
                                { label: c.archived ? 'Unarchive' : 'Archive', icon: 'layers', onSelect: () => onArchive(c) },
                                { label: 'Delete', icon: 'trash', onSelect: () => onDelete(c) },
                            ]} />
                        </div>
                    </div>
                ))}
            </nav>
        </div>
    );
}
