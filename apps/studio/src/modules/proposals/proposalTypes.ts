// Response shapes of the proposals and agreements API (server/routes/proposals.ts, proposals-agreements.ts).
import type {
  AcceptMethod,
  AgreementDoc,
  AgreementStatus,
  AgreementTerms,
  CarePlan,
  ProposalContent,
  ProposalInput,
  ProposalPrice,
  ProposalStatus
} from '../../../shared/proposals.ts';

export interface ProposalListRow {
  id: number;
  number: string;
  client_id: number;
  client_name: string;
  quote_id: number | null;
  quote_number: string | null;
  status: ProposalStatus;
  current_version: number;
  title: string;
  total: number;
  accepted_on: string | null;
  created_at: string;
  updated_at: string;
  agreement_id: number | null;
  agreement_number: string | null;
  agreement_status: AgreementStatus | null;
}

export interface ProposalDetail {
  proposal: {
    id: number;
    number: string;
    client_id: number;
    quote_id: number | null;
    status: ProposalStatus;
    current_version: number;
    sent_at: string | null;
    accepted_on: string | null;
    accepted_version: number | null;
    accepted_at: string | null;
    declined_at: string | null;
    created_at: string;
    title: string;
    total: number;
    agreement: { id: number; number: string; status: AgreementStatus } | null;
  };
  version: { version: number; sent_at: string | null; created_at: string; updated_at: string; current: boolean };
  content: ProposalContent;
  input: ProposalInput;
  versions: Array<{ version: number; sent_at: string | null; created_at: string; updated_at: string; total: number }>;
  client: { id: number; business_name: string; contact_name: string; phone: string; state: string };
  quote: { id: number; number: string; status: string; total: number; changed: boolean } | null;
  carePlans: CarePlan[];
  acceptLink: { url: string; text: string } | null;
  transitions: ProposalStatus[];
  saveMakesNewVersion: boolean;
}

export interface ProposalDefaults {
  input: ProposalInput;
  price: ProposalPrice | null;
  client: { id: number; business_name: string; contact_name: string };
  quote: { id: number; number: string; status: string; total: number } | null;
  carePlans: CarePlan[];
  depositPercent: number;
}

export interface ProposalPrint {
  proposal: { id: number; number: string; status: ProposalStatus; accepted_on: string | null; accepted_version: number | null };
  version: number;
  content: ProposalContent;
  seller: { brandName: string; tagline: string; tradeName: string; legalName: string; udyamNumber: string; address: string; city: string; region: string; email: string; phone: string; website: string };
  client: { business_name: string; contact_name: string; phone: string; email: string; city: string; state: string; gstin: string };
  acceptLink: { url: string; text: string } | null;
  acceptQr: string | null;
}

export interface AgreementView {
  agreement: {
    id: number;
    number: string;
    proposal_id: number;
    client_id: number;
    status: AgreementStatus;
    sent_at: string | null;
    accepted_at: string | null;
    accepted_on: string | null;
    accepted_name: string | null;
    accepted_method: AcceptMethod | null;
    snapshot_sha256: string | null;
    created_at: string;
    updated_at: string;
  };
  terms: AgreementTerms;
  doc: AgreementDoc;
  acceptance: { name: string; on: string; at: string; method: AcceptMethod; agreed: true } | null;
  proposal: { id: number; number: string; status: ProposalStatus; current_version: number; accepted_version: number | null };
  client: { id: number; business_name: string };
  locked: boolean;
}
