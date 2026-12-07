// Projects: create one for a client (optionally from an accepted quote) with a checklist template, then work
// through it: details and status, checklist tasks by section, milestones, notes and a WhatsApp status update.
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useCatalog, useSeed, useTab, useTabTitle } from '../../hooks.ts';
import { del, errorMessage, fieldErrors, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import {
  Badge,
  ErrorNotice,
  Link,
  Loading,
  Notice,
  NoteForm,
  PageHeader,
  Progress,
  SelectField,
  TextField,
  Timeline,
  WhatsAppButton,
  options,
  toast,
  useConfirm
} from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { dueLabel, formatDate, formatPaise, todayIso } from '../../format.ts';
import { projectMessage } from '../../messages.ts';
import { PROJECT_STATUSES, PROJECT_STATUS_LABEL, PROJECT_TYPES, PROJECT_TYPE_LABEL, STAGE_LABEL } from '../../../shared/constants.ts';
import type { PipelineStage, ProjectStatus, ProjectType } from '../../../shared/constants.ts';
import type { Activity, ChecklistTemplate, Client, Milestone, Project, Task } from '../../types.ts';
import type { PageProps } from '../types.ts';
import { projectTone } from './ProjectsPage.tsx';

interface QuoteOption {
  id: number;
  number: string;
  title: string;
}

function templateOptions(checklists: ChecklistTemplate[], type: ProjectType) {
  const suggested = checklists.filter((c) => c.suggestedFor.includes(type));
  const others = checklists.filter((c) => !c.suggestedFor.includes(type));
  return [
    ...suggested.map((c) => ({ value: c.id, label: `${c.title} (${c.items.length} steps, suggested)` })),
    ...others.map((c) => ({ value: c.id, label: `${c.title} (${c.items.length} steps)` }))
  ];
}

/** Guess the project type from the quote's title / lines is unreliable, so the owner picks; this is the default. */
const DEFAULT_TYPE: ProjectType = 'starter_website';

export function ProjectNewPage({ query }: PageProps) {
  const catalog = useCatalog();
  const tab = useTab();
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false });
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [quoteId, setQuoteId] = useState(query.get('quote') ?? '');
  const quotes = useApi<{ quotes: QuoteOption[] }>(clientId ? `/api/quotes?client_id=${encodeURIComponent(clientId)}&status=accepted` : null, { live: false });
  const [type, setType] = useState<ProjectType>(DEFAULT_TYPE);
  const [name, setName] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('planned');
  const [startDate, setStartDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState('');
  const [template, setTemplate] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tab.setDirty(!!name || !!dueDate);
  }, [name, dueDate, tab.setDirty]);

  const checklists = catalog?.checklists ?? [];
  // Default checklist: the first one suggested for the type, until the owner picks.
  const chosenTemplate = template ?? checklists.find((c) => c.suggestedFor.includes(type))?.id ?? '';

  if (!catalog || (clients.loading && !clients.data)) return <div className="page"><Loading /></div>;
  const list = clients.data?.clients ?? [];
  const client = list.find((c) => String(c.id) === clientId);
  const quoteList = quotes.data?.quotes ?? [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await post<{ project: Project }>('/api/projects', {
        client_id: Number(clientId) || null,
        quote_id: Number(quoteId) || null,
        template: chosenTemplate,
        name,
        type,
        status,
        start_date: startDate || null,
        due_date: dueDate || null
      });
      tab.setDirty(false);
      toast('Project created.');
      navigate(`/projects/${res.project.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const tpl = checklists.find((c) => c.id === chosenTemplate);

  return (
    <div className="page">
      <PageHeader eyebrow="Projects" title="New project" subtitle="Pick the client and a checklist. Steps are copied into the project, so you can change them there." />
      {!list.length ? (
        <Notice tone="warn" title="Add a client first">
          Projects belong to a client. <Link to="/clients/new">Add a client</Link> or convert a lead.
        </Notice>
      ) : null}
      <form className="card" onSubmit={submit} noValidate aria-label="New project">
        <div className="form-grid">
          <SelectField
            label="Client"
            value={clientId}
            onChange={(v) => {
              setClientId(v);
              setQuoteId('');
            }}
            placeholder="Choose a client…"
            options={list.map((c) => ({ value: String(c.id), label: c.city ? `${c.business_name} (${c.city})` : c.business_name }))}
            error={errors.client_id}
            required
          />
          <SelectField
            label="Accepted quote"
            value={quoteId}
            onChange={setQuoteId}
            placeholder={clientId ? (quoteList.length ? 'No quote' : 'No accepted quotes') : 'Choose a client first'}
            options={quoteList.map((q) => ({ value: String(q.id), label: q.title ? `${q.number}: ${q.title}` : q.number }))}
            error={errors.quote_id}
          />
          <SelectField label="Project type" value={type} onChange={(v) => setType(v as ProjectType)} options={options(PROJECT_TYPES, PROJECT_TYPE_LABEL)} error={errors.type} />
          <TextField
            label="Project name"
            value={name}
            onChange={setName}
            maxLength={120}
            placeholder={client ? `${PROJECT_TYPE_LABEL[type]} for ${client.business_name}` : 'Optional'}
            hint="Leave empty for the default name."
            error={errors.name}
          />
          <SelectField
            label="Status"
            value={status}
            onChange={(v) => setStatus(v as ProjectStatus)}
            options={[
              { value: 'planned', label: PROJECT_STATUS_LABEL.planned },
              { value: 'active', label: `${PROJECT_STATUS_LABEL.active} (moves the client to In progress)` }
            ]}
          />
          <SelectField
            label="Checklist"
            value={chosenTemplate}
            onChange={(v) => setTemplate(v)}
            placeholder="No checklist"
            options={templateOptions(checklists, type)}
            error={errors.template}
          />
          <TextField label="Start date" type="date" value={startDate} onChange={setStartDate} error={errors.start_date} />
          <TextField label="Due date" type="date" value={dueDate} onChange={setDueDate} error={errors.due_date} />
        </div>
        {tpl ? (
          <details className="checklist-preview">
            <summary>
              {tpl.title}: {tpl.items.length} steps
            </summary>
            <ol className="small">
              {tpl.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ol>
          </details>
        ) : null}
        <ErrorNotice error={Object.keys(errors).length ? '' : error} />
        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={busy || !clientId}>
            Create project
          </button>
          <button type="button" className="btn ghost" onClick={() => tab.close()}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

interface ProjectDetail {
  project: Project & { created_at?: string; updated_at?: string };
  client: { id: number; business_name: string; contact_name: string; phone: string; stage: PipelineStage };
  quote: { id: number; number: string; status: string; total: number } | null;
  milestones: Milestone[];
  tasks: Task[];
  activities: Activity[];
  quotes: QuoteOption[];
}

interface ProjectValues {
  name: string;
  type: ProjectType;
  status: ProjectStatus;
  start_date: string;
  due_date: string;
  quote_id: string;
}

function fromProject(p: Project): ProjectValues {
  return { name: p.name, type: p.type, status: p.status, start_date: p.start_date ?? '', due_date: p.due_date ?? '', quote_id: p.quote_id ? String(p.quote_id) : '' };
}

const EMPTY: ProjectValues = { name: '', type: DEFAULT_TYPE, status: 'planned', start_date: '', due_date: '', quote_id: '' };

/** Checkbox state that flips at once, follows the server copy, and goes back if saving fails. */
function useOptimisticDone(serverDone: boolean, save: (done: boolean) => Promise<unknown>): [boolean, boolean, (done: boolean) => Promise<void>] {
  const [done, setDone] = useState(serverDone);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDone(serverDone), [serverDone]);
  const toggle = async (next: boolean) => {
    setDone(next);
    setBusy(true);
    try {
      await save(next);
    } catch (err) {
      setDone(!next);
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return [done, busy, toggle];
}

function TaskRow({ projectId, task }: { projectId: number; task: Task }) {
  const [done, busy, toggle] = useOptimisticDone(!!task.done, (next) => put(`/api/projects/${projectId}/tasks/${task.id}`, { title: task.title, done: next }));
  const remove = async () => {
    try {
      await del(`/api/projects/${projectId}/tasks/${task.id}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const id = `task-${task.id}`;
  return (
    <li className={`task ${done ? 'done' : ''}`}>
      <input id={id} type="checkbox" checked={done} aria-busy={busy || undefined} onChange={(e) => void toggle(e.target.checked)} />
      <label htmlFor={id}>{task.title}</label>
      <button type="button" className="btn icon ghost small" onClick={() => void remove()} aria-label={`Delete step: ${task.title}`} title="Delete step">
        <Icon name="trash" />
      </button>
    </li>
  );
}

function MilestoneRow({ projectId, m, today }: { projectId: number; m: Milestone; today: string }) {
  const [done, busy, toggle] = useOptimisticDone(!!m.done, (next) => put(`/api/projects/${projectId}/milestones/${m.id}`, { title: m.title, due_date: m.due_date, done: next }));
  const remove = async () => {
    try {
      await del(`/api/projects/${projectId}/milestones/${m.id}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const due = done ? { text: '', tone: 'none' as const } : dueLabel(m.due_date, today);
  const id = `milestone-${m.id}`;
  return (
    <li className={`task ${done ? 'done' : ''}`}>
      <input id={id} type="checkbox" checked={done} aria-busy={busy || undefined} onChange={(e) => void toggle(e.target.checked)} />
      <label htmlFor={id}>{m.title}</label>
      {m.due_date ? due.tone === 'red' || due.tone === 'amber' ? <Badge tone={due.tone}>{due.text}</Badge> : <span className="small muted">{formatDate(m.due_date)}</span> : null}
      <button type="button" className="btn icon ghost small" onClick={() => void remove()} aria-label={`Delete milestone: ${m.title}`} title="Delete milestone">
        <Icon name="trash" />
      </button>
    </li>
  );
}

export function ProjectDetailPage({ params }: PageProps) {
  const id = params.id ?? '';
  const catalog = useCatalog();
  const tab = useTab();
  const { data, error, loading } = useApi<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`);
  const [values, setValues] = useState<ProjectValues>(EMPTY);
  const [seed, setSeed] = useState<ProjectValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSection, setTaskSection] = useState('');
  const [taskError, setTaskError] = useState('');
  const [addTemplate, setAddTemplate] = useState('');
  const [msTitle, setMsTitle] = useState('');
  const [msDue, setMsDue] = useState('');
  const [msError, setMsError] = useState('');
  const [confirmDialog, confirm] = useConfirm();

  useTabTitle(data?.project.name);
  useSeed(data?.project ?? null, id, (p) => {
    setValues(fromProject(p));
    setSeed(fromProject(p));
  });
  const dirty = JSON.stringify(values) !== JSON.stringify(seed);
  useEffect(() => {
    tab.setDirty(dirty);
  }, [dirty, tab.setDirty]);

  const sections = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of data?.tasks ?? []) {
      const key = t.section || 'Other steps';
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()];
  }, [data?.tasks]);

  if (loading && !data) return <div className="page"><Loading /></div>;
  if (!data) return <div className="page"><ErrorNotice error={error || 'Project not found.'} /></div>;
  const p = data.project;
  const today = todayIso();
  const done = data.tasks.filter((t) => t.done).length;
  const nextStep = data.tasks.find((t) => !t.done)?.title ?? '';

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await put<{ project: Project }>(`/api/projects/${p.id}`, {
        ...values,
        start_date: values.start_date || null,
        due_date: values.due_date || null,
        quote_id: Number(values.quote_id) || null
      });
      setValues(fromProject(res.project));
      setSeed(fromProject(res.project));
      setErrors({});
      setSaveError('');
      toast('Project saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    setTaskError('');
    try {
      await post(`/api/projects/${p.id}/tasks`, { title: taskTitle, section: taskSection });
      setTaskTitle('');
    } catch (err) {
      setTaskError(fieldErrors(err).title ?? errorMessage(err));
    }
  };

  const addChecklist = async () => {
    if (!addTemplate) return;
    try {
      const res = await post<{ added: number }>(`/api/projects/${p.id}/checklists`, { template: addTemplate });
      toast(`${res.added} steps added.`);
      setAddTemplate('');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const addMilestone = async (e: FormEvent) => {
    e.preventDefault();
    setMsError('');
    try {
      await post(`/api/projects/${p.id}/milestones`, { title: msTitle, due_date: msDue || null });
      setMsTitle('');
      setMsDue('');
    } catch (err) {
      setMsError(fieldErrors(err).title ?? errorMessage(err));
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this project?',
      body: `"${p.name}" with its steps and milestones is deleted for good. The client, quotes and invoices stay. The deletion is written to the audit log.`,
      confirmLabel: 'Delete project',
      danger: true
    });
    if (!ok) return;
    try {
      await del(`/api/projects/${p.id}`);
      toast('Project deleted.');
      tab.setDirty(false);
      tab.close();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const due = p.status === 'done' || p.status === 'cancelled' ? { text: '', tone: 'none' as const } : dueLabel(p.due_date, today);

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Project"
        title={p.name}
        badge={<Badge tone={projectTone(p.status)}>{PROJECT_STATUS_LABEL[p.status]}</Badge>}
        subtitle={
          <>
            <Link to={`/clients/${data.client.id}`}>{data.client.business_name}</Link> · {PROJECT_TYPE_LABEL[p.type]}
            {p.due_date ? ` · due ${formatDate(p.due_date)}` : ''}
            {data.quote ? (
              <>
                {' · '}
                <Link to={`/quotes/${data.quote.id}`}>
                  {data.quote.number} ({formatPaise(data.quote.total)})
                </Link>
              </>
            ) : null}
          </>
        }
        actions={
          <WhatsAppButton
            phone={data.client.phone}
            label="Send update"
            message={projectMessage(catalog, { name: data.client.contact_name || data.client.business_name, project: p.name, done, total: data.tasks.length, next: nextStep })}
          />
        }
      />
      {due.tone === 'red' ? (
        <Notice tone="warn" title="Past the due date">
          This project was due {formatDate(p.due_date)}. Update the due date or tell the client.
        </Notice>
      ) : null}
      <div className="grid-2">
        <div className="stack">
          <section className="card" aria-labelledby="h-steps">
            <div className="card-head">
              <h2 id="h-steps">Checklist</h2>
              <span className="small muted num" data-testid="project-progress">
                {done} of {data.tasks.length} done
              </span>
            </div>
            <Progress done={done} total={data.tasks.length} label="Checklist progress" />
            {sections.length ? (
              sections.map(([section, tasks]) => (
                <div key={section} className="task-section">
                  <h3>{section}</h3>
                  <ul className="task-list">
                    {tasks.map((t) => (
                      <TaskRow key={t.id} projectId={p.id} task={t} />
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              <p className="muted small">No steps yet. Add a checklist or your own steps below.</p>
            )}
            <form className="inline-form" onSubmit={addTask} aria-label="Add a step" noValidate>
              <TextField label="New step" value={taskTitle} onChange={setTaskTitle} maxLength={300} error={taskError} />
              <SelectField
                label="Section"
                value={taskSection}
                onChange={setTaskSection}
                placeholder="Other steps"
                options={sections.map(([s]) => s).filter((s) => s !== 'Other steps').map((s) => ({ value: s, label: s }))}
              />
              <button type="submit" className="btn" disabled={!taskTitle.trim()}>
                <Icon name="plus" /> Add step
              </button>
            </form>
            <div className="inline-form">
              <SelectField label="Add a checklist" value={addTemplate} onChange={setAddTemplate} placeholder="Choose…" options={templateOptions(catalog?.checklists ?? [], p.type)} />
              <button type="button" className="btn" disabled={!addTemplate} onClick={() => void addChecklist()}>
                <Icon name="list" /> Add checklist
              </button>
            </div>
          </section>
          <form className="card" onSubmit={save} noValidate aria-label="Project details">
            <div className="card-head">
              <h2>Details</h2>
              {dirty ? <Badge tone="amber">Unsaved</Badge> : null}
            </div>
            <div className="form-grid">
              <TextField label="Project name" value={values.name} onChange={(v) => setValues({ ...values, name: v })} required maxLength={120} error={errors.name} />
              <SelectField label="Project type" value={values.type} onChange={(v) => setValues({ ...values, type: v as ProjectType })} options={options(PROJECT_TYPES, PROJECT_TYPE_LABEL)} error={errors.type} />
              <SelectField
                label="Status"
                value={values.status}
                onChange={(v) => setValues({ ...values, status: v as ProjectStatus })}
                options={options(PROJECT_STATUSES, PROJECT_STATUS_LABEL)}
                error={errors.status}
                hint="Active, Client review and Done move the client along the pipeline."
              />
              <SelectField
                label="Accepted quote"
                value={values.quote_id}
                onChange={(v) => setValues({ ...values, quote_id: v })}
                placeholder="No quote"
                options={data.quotes.map((q) => ({ value: String(q.id), label: q.title ? `${q.number}: ${q.title}` : q.number }))}
                error={errors.quote_id}
              />
              <TextField label="Start date" type="date" value={values.start_date} onChange={(v) => setValues({ ...values, start_date: v })} error={errors.start_date} />
              <TextField label="Due date" type="date" value={values.due_date} onChange={(v) => setValues({ ...values, due_date: v })} error={errors.due_date} />
            </div>
            <ErrorNotice error={Object.keys(errors).length ? '' : saveError} />
            <div className="form-actions">
              <button type="submit" className="btn primary" disabled={busy || !dirty}>
                Save changes
              </button>
              {dirty ? (
                <button type="button" className="btn ghost" onClick={() => setValues(seed)}>
                  Undo changes
                </button>
              ) : null}
              <span className="spacer" />
              <button type="button" className="btn danger" onClick={() => void remove()}>
                <Icon name="trash" /> Delete project
              </button>
            </div>
          </form>
        </div>
        <div className="stack">
          <section className="card" aria-labelledby="h-milestones">
            <h2 className="section-title" id="h-milestones">
              Milestones
            </h2>
            {data.milestones.length ? (
              <ul className="task-list">
                {data.milestones.map((m) => (
                  <MilestoneRow key={m.id} projectId={p.id} m={m} today={today} />
                ))}
              </ul>
            ) : (
              <p className="muted small">Add the dates you promised the client: design review, launch, handover.</p>
            )}
            <form className="inline-form" onSubmit={addMilestone} aria-label="Add a milestone" noValidate>
              <TextField label="Milestone" value={msTitle} onChange={setMsTitle} maxLength={200} error={msError} />
              <TextField label="Due" type="date" value={msDue} onChange={setMsDue} />
              <button type="submit" className="btn" disabled={!msTitle.trim()}>
                <Icon name="plus" /> Add
              </button>
            </form>
          </section>
          <section className="card" aria-labelledby="h-client">
            <h2 className="section-title" id="h-client">
              Client
            </h2>
            <p>
              <Link to={`/clients/${data.client.id}`}>{data.client.business_name}</Link> <Badge tone="blue">{STAGE_LABEL[data.client.stage]}</Badge>
            </p>
            {data.client.contact_name ? <p className="small muted">{data.client.contact_name}</p> : null}
          </section>
          <section className="card" aria-labelledby="h-ptimeline">
            <h2 className="section-title" id="h-ptimeline">
              Notes and activity
            </h2>
            <NoteForm endpoint={`/api/projects/${p.id}/notes`} />
            <Timeline items={data.activities} />
          </section>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
