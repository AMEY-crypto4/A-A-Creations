// Invoice list: drafts first, then issued invoices by number. Filters for unpaid and overdue.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, PageHeader, SelectField, TableWrap } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { dueLabel, formatDate, formatPaise } from '../../format.ts';
import { INVOICE_KIND_LABEL, INVOICE_STATUSES, INVOICE_STATUS_LABEL } from '../../../shared/constants.ts';
import type { InvoiceKind, InvoiceStatus } from '../../../shared/constants.ts';
import type { PageProps } from '../types.ts';
import { invoiceTone } from '../quotes/QuotesPage.tsx';

interface InvoiceRow {
  id: number;
  number: string | null;
  kind: InvoiceKind;
  status: InvoiceStatus;
  issue_date: string | null;
  due_date: string | null;
  total: number;
  amount_paid: number;
  client_id: number;
  client_name: string;
}

export function InvoicesPage({ query }: PageProps) {
  const [status, setStatus] = useState(query.get('status') ?? '');
  const { data, error, loading } = useApi<{ invoices: InvoiceRow[]; today: string }>(`/api/invoices${status ? `?status=${status}` : ''}`);
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Money"
        title="Invoices"
        subtitle="Drafts get their AA-INV number when issued, so the series never has gaps. Issued invoices are locked."
        actions={
          <Link to="/invoices/new" className="btn primary">
            <Icon name="plus" /> New invoice
          </Link>
        }
      />
      <div className="toolbar">
        <SelectField
          label="Show"
          value={status}
          onChange={setStatus}
          placeholder="All invoices"
          options={[{ value: 'unpaid', label: 'Waiting for payment' }, { value: 'overdue', label: 'Overdue' }, ...INVOICE_STATUSES.map((s) => ({ value: s, label: INVOICE_STATUS_LABEL[s] }))]}
        />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.invoices.length ? (
        <Empty title={status ? 'Nothing here' : 'No invoices yet'}>Deposit and balance invoices are made from an accepted quote in one click.</Empty>
      ) : null}
      {data && data.invoices.length ? (
        <TableWrap label="Invoices">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Client</th>
                <th scope="col">Kind</th>
                <th scope="col">Status</th>
                <th scope="col">Issued</th>
                <th scope="col">Due</th>
                <th scope="col" className="num">
                  Total
                </th>
                <th scope="col" className="num">
                  Balance
                </th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((i) => {
                const open = i.status === 'issued' || i.status === 'part_paid';
                const due = open ? dueLabel(i.due_date, data.today) : { text: formatDate(i.due_date), tone: 'muted' as const };
                return (
                  <tr key={i.id}>
                    <td className="mono">
                      <Link to={`/invoices/${i.id}`}>{i.number ?? 'Draft'}</Link>
                    </td>
                    <td>
                      <Link to={`/clients/${i.client_id}`}>{i.client_name}</Link>
                    </td>
                    <td>{INVOICE_KIND_LABEL[i.kind]}</td>
                    <td>
                      <Badge tone={invoiceTone(i.status)}>{INVOICE_STATUS_LABEL[i.status]}</Badge>
                    </td>
                    <td className="nowrap">{formatDate(i.issue_date)}</td>
                    <td className="nowrap">{due.tone === 'red' || due.tone === 'amber' ? <Badge tone={due.tone}>{due.text}</Badge> : due.text}</td>
                    <td className="num">{formatPaise(i.total)}</td>
                    <td className="num">{i.status === 'void' ? '-' : formatPaise(i.total - i.amount_paid)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}
