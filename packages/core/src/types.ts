// Shared types for A&A Creations. The JSON files in /content follow these shapes.
// Node runs these .ts files directly (type stripping), so only erasable syntax is allowed:
// no enums, no namespaces, no parameter properties.

export type PackageId = 'starter' | 'growth' | 'custom';
export type Unit = 'one-time' | 'per month' | 'per page' | 'per round' | 'per language';
export type AddonGroup = 'website' | 'onboarding' | 'growth' | 'monthly';

export interface Business {
  brand: { name: string; shortName: string; tagline: string; description: string };
  owner: { displayName: string; fullName: string; role: string };
  contact: {
    email: string;
    phoneE164: string;
    phoneDisplay: string;
    whatsapp: string;
    whatsappDefaultMessage: string;
    hours: string;
    replyPromise: string;
  };
  location: {
    city: string;
    region: string;
    country: string;
    areaServed: string;
    publishStreetAddress: boolean;
  };
  site: { url: string };
  legal: {
    tradeName: string;
    legalName: string;
    entityType: string;
    udyamNumber: string;
    gstRegistered: boolean;
    gstin: string;
    jurisdictionCity: string;
  };
  grievance: {
    officerName: string;
    officerRole: string;
    email: string;
    acknowledgeWithinDays: number;
    resolveWithinDays: number;
  };
  social: { instagram: string; facebook: string; linkedin: string; googleBusinessProfile: string };
  notices: { privacyNoticeVersion: string; termsVersion: string; cookiePolicyVersion: string };
}

export interface PricePackage {
  id: PackageId;
  name: string;
  tagline: string;
  summary: string;
  price: number;
  priceFrom: boolean;
  unit: Unit;
  deliveryText: string;
  estHours: number;
  pages: string;
  revisionRounds: number;
  supportDays: number;
  badge: string;
  cta: string;
  includes: string[];
}

export interface Addon {
  id: string;
  group: AddonGroup;
  name: string;
  description: string;
  price: number;
  priceFrom?: boolean;
  unit: Unit;
  estHours: number;
  /** Package ids this add-on can be stacked on, plus 'standalone' for no-website services. */
  availableFor: Array<PackageId | 'standalone'>;
  popular: boolean;
}

export interface Bundle {
  id: string;
  industry: string;
  name: string;
  summary: string;
  basePackage: PackageId;
  addons: string[];
  price: number;
  deliveryText: string;
}

export type ComparisonCell = string | boolean;
export interface ComparisonRow {
  feature: string;
  starter: ComparisonCell;
  growth: ComparisonCell;
  custom: ComparisonCell;
}

export interface Pricing {
  currency: 'INR';
  usd: { inrPerUsd: number; note: string };
  gstNote: string;
  internal: { costRatePerHour: number; marginFloor: number };
  packages: PricePackage[];
  comparison: ComparisonRow[];
  addons: Addon[];
  bundles: Bundle[];
  terms: { depositPercent: number; quoteValidDays: number; invoiceDueDays: number; notIncluded: string[] };
}

export type PriceMode = 'shown' | 'on-request' | 'optional';

export interface Industry {
  id: string;
  name: string;
  singular: string;
  focus: boolean;
  headline: string;
  intro: string;
  pains: string[];
  features: string[];
  bundle: string;
  catalogue: { itemLabel: string; categories: string[]; attributes: string[]; priceMode: PriceMode };
  platforms: string[];
}

// ---------------------------------------------------------------------------
// Client site generator contract (implemented by @aa/sitegen, edited in Studio)
// ---------------------------------------------------------------------------

export interface CatalogueItem {
  /** Short unique code shown to customers and sent in WhatsApp enquiries, e.g. "RG-104". */
  code: string;
  name: string;
  category: string;
  /** Price in whole rupees. Omit for "price on request". */
  price?: number;
  /** Optional crossed-out price, only if the client confirms it is a real former price. */
  mrp?: number;
  /** Path relative to the client's assets folder (e.g. "images/rg-104.jpg"), or empty for a generated placeholder. */
  image?: string;
  imageAlt?: string;
  description?: string;
  /** Free-form attributes, e.g. { metal: "Gold", purity: "22K", weight: "4.2 g" }. */
  attrs?: Record<string, string>;
  badge?: string;
  inStock?: boolean;
}

export interface ClientSiteSpec {
  version: 1;
  /** Folder-safe id: lowercase letters, digits and hyphens. */
  slug: string;
  /** Demo sites show a "Demo: fictional business" banner and are noindex. */
  demo?: boolean;
  /** One of content/industries.json ids. Sets default copy, catalogue labels and layout. */
  industry: string;
  business: {
    name: string;
    tagline?: string;
    about?: string;
    phoneE164?: string;
    phoneDisplay?: string;
    /** Digits only with country code, e.g. "919800000000". */
    whatsapp?: string;
    email?: string;
    address?: string;
    city?: string;
    mapsUrl?: string;
    hours?: Array<{ days: string; time: string }>;
    /** Only facts the client has confirmed, e.g. "BIS hallmarked jewellery". Never defaults. */
    trustPoints?: string[];
    /** The client's logo, a path in the assets folder (e.g. "images/logo.svg"). Shown in the header instead of the monogram. */
    logo?: string;
  };
  theme: {
    /** Hex colours, e.g. "#7a1f3d". Validated and adjusted for contrast by the generator. */
    primary: string;
    accent: string;
    /** Visual preset. */
    style?: 'classic' | 'modern' | 'warm';
  };
  sections?: {
    services?: Array<{ title: string; description: string }>;
    team?: Array<{ name: string; role: string; bio?: string; image?: string }>;
    gallery?: Array<{ image: string; alt: string }>;
    /** Real, client-provided reviews only. Omitted when empty. */
    testimonials?: Array<{ quote: string; author: string; source?: string }>;
    faq?: Array<{ q: string; a: string }>;
  };
  catalogue?: {
    enabled: boolean;
    itemLabel?: string;
    priceMode?: PriceMode;
    categories?: string[];
    items: CatalogueItem[];
    /** Label of the per-item WhatsApp button, e.g. "Ask on WhatsApp". Defaults to the industry wording. */
    askLabel?: string;
  };
  seo?: {
    /** Final public URL, e.g. "https://www.sharmajewellers.in". Required for a production build. */
    siteUrl?: string;
    description?: string;
    /** Home page title. Defaults to "<name> · <Industry> in <city>". */
    title?: string;
    /** Local search phrases, e.g. "gold jewellery Borivali" (meta keywords and JSON-LD). */
    keywords?: string[];
  };
  /** The client is the Data Fiduciary for their visitors' data; A&A is the processor. */
  privacy?: {
    fiduciaryName?: string;
    contactEmail?: string;
    grievanceOfficer?: string;
  };
}
