// Quote list with a status filter.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, Empty, ErrorNotice, Link, Loading, PageHeader, SelectField, TableWrap } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatPaise } from '../../format.ts';
import { QUOTE_STATUSES, QUOTE_STATUS_LABEL } from '../../../shared/constants.ts';
import type { InvoiceStatus, QuoteStatus } from '../../../shared/constants.ts';
import type { PageProps } from '../types.ts';

export function quoteTone(s: QuoteStatus): 'blue' | 'green' | 'red' | 'amber' | 'plain' {
  return s === 'accepted' ? 'green' : s === 'sent' ? 'blue' : s === 'declined' ? 'red' : s === 'expired' ? 'amber' : 'plain';
}

export function invoiceTone(s: InvoiceStatus): 'blue' | 'green' | 'red' | 'amber' | 'plain' {
  return s === 'paid' ? 'green' : s === 'issued' ? 'blue' : s === 'part_paid' ? 'amber' : s === 'void' ? 'red' : 'plain';
}

interface QuoteRow {
  id: number;
  number: string;
  status: QuoteStatus;
  title: string;
  issue_date: string;
  valid_until: string;
  total: number;
  client_id: number;
  client_name: string;
}

export function QuotesPage({ query }: PageProps) {
  const [status, setStatus] = useState(query.get('status') ?? '');
  const { data, error, loading } = useApi<{ quotes: QuoteRow[] }>(`/api/quotes${status ? `?status=${status}` : ''}`);
  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Money"
        title="Quotes"
        subtitle="Quotes are numbered AA-Q-0001 onwards and stay valid for 30 days once sent."
        actions={
          <Link to="/quotes/new" className="btn primary">
            <Icon name="plus" /> New quote
          </Link>
        }
      />
      <div className="toolbar">
        <SelectField label="Status" value={status} onChange={setStatus} placeholder="All statuses" options={QUOTE_STATUSES.map((s) => ({ value: s, label: QUOTE_STATUS_LABEL[s] }))} />
      </div>
      <ErrorNotice error={error} />
      {loading && !data ? <Loading /> : null}
      {data && !data.quotes.length ? (
        <Empty
          title={status ? 'No quotes with this status' : 'No quotes yet'}
          actions={
            <Link to="/quotes/new" className="btn primary">
              Write a quote
            </Link>
          }
        >
          Pick a package and add-ons from the price list; the totals and GST are worked out for you.
        </Empty>
      ) : null}
      {data && data.quotes.length ? (
        <TableWrap label="Quotes">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Client</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Date</th>
                <th scope="col">Valid until</th>
                <th scope="col" className="num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {data.quotes.map((q) => (
                <tr key={q.id}>
                  <td className="mono">
                    <Link to={`/quotes/${q.id}`}>{q.number}</Link>
                  </td>
                  <td>
                    <Link to={`/clients/${q.client_id}`}>{q.client_name}</Link>
                  </td>
                  <td>{q.title}</td>
                  <td>
                    <Badge tone={quoteTone(q.status)}>{QUOTE_STATUS_LABEL[q.status]}</Badge>
                  </td>
                  <td className="nowrap">{formatDate(q.issue_date)}</td>
                  <td className="nowrap">{formatDate(q.valid_until)}</td>
                  <td className="num">{formatPaise(q.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </div>
  );
}
