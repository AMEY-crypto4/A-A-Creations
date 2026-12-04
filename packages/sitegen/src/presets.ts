// Customer-facing copy and layout presets per vertical. content/industries.json holds A&A's
// sales copy (aimed at business owners); these presets are what the *client's* visitors read.
// To add a vertical: add it to content/industries.json, then add a preset here (see README).
import type { PriceMode } from '@aa/core';
import type { StyleId } from './theme.ts';
import type { PlaceholderKind } from './svg.ts';

export interface Preset {
  /** schema.org LocalBusiness subtype for JSON-LD. */
  schemaType: string;
  defaultStyle: StyleId;
  defaultPrimary: string;
  defaultAccent: string;
  defaultTagline: string;
  /** Nav label and page title for catalogue.html. */
  catalogueNav: string;
  catalogueTitle: string;
  catalogueIntro: string;
  highlightsTitle: string;
  servicesTitle: string;
  teamTitle: string;
  galleryTitle: string;
  contactTitle: string;
  heroCta: string;
  /** Enquiry basket on the catalogue page. Off where a list of picks could reveal sensitive data. */
  basket: boolean;
  basketName: string;
  addLabel: string;
  sendLabel: string;
  /** General WhatsApp greeting. {name} = business name. */
  waGreeting: string;
  /** Per-item enquiry. {name}, {item}, {code}. */
  waItem: string;
  /** Clinics: appointment request (name and preferred time only, no medical details). */
  appointment: boolean;
  placeholder: PlaceholderKind;
  placeholderRules: Array<[RegExp, PlaceholderKind]>;
  /** Optional rules tested against the item name before the category rules, for variety. */
  itemPlaceholderRules?: Array<[RegExp, PlaceholderKind]>;
  priceModeFallback: PriceMode;
}

const JEWELLERY_RULES: Array<[RegExp, PlaceholderKind]> = [
  [/ear|jhumk|stud|hoop|bali/i, 'earrings'],
  [/neck|haar|mangal|choker/i, 'necklace'],
  [/bangle|bracelet|kada|cuff/i, 'bangle'],
  [/pendant|locket/i, 'pendant'],
  [/chain/i, 'chain'],
  [/ring/i, 'ring']
];

const CLINIC_RULES: Array<[RegExp, PlaceholderKind]> = [
  [/consult|opd|visit|follow/i, 'consultation'],
  [/test|lab|blood|ecg|scan|x-?ray|sugar|diagnos/i, 'test'],
  [/package|check-?up|health check|screen/i, 'package'],
  [/vaccin|injection|immun/i, 'vaccine'],
  [/procedure|dressing|minor|care|nebul|therapy|treat/i, 'procedure']
];

const SHOP_ITEM_RULES: Array<[RegExp, PlaceholderKind]> = [
  [/\boil\b|liquid|shampoo|cleaner|lotion|bottle/i, 'bottle'],
  [/\btea\b|coffee/i, 'cup'],
  [/\brice\b|\batta\b|flour|sugar|detergent|poha/i, 'bag'],
  [/soap|toothpaste|tablet|agarbatti|biscuit/i, 'box'],
  [/cooker|kadhai|tawa|\bpans?\b/i, 'pot'],
  [/diya|wick/i, 'diya'],
  [/\bjars?\b/i, 'jar']
];

const SHOP_RULES: Array<[RegExp, PlaceholderKind]> = [
  [/staple|grocer|grain|dal|rice|atta|oil|spice|masala|food/i, 'jar'],
  [/snack|drink|beverage|biscuit|tea|coffee/i, 'basket'],
  [/clean|household|home|laundry|detergent/i, 'box'],
  [/kitchen|utensil|cook|steel/i, 'pot'],
  [/personal|care|beauty|bath|soap|hygiene/i, 'bottle'],
  [/pooja|puja|diya|agarbatti|camphor/i, 'diya'],
  [/gift|festive|hamper/i, 'gift'],
  [/offer|sale|deal/i, 'tag']
];

const BASE: Omit<Preset, 'schemaType'> = {
  defaultStyle: 'modern',
  defaultPrimary: '#1d4ed8',
  defaultAccent: '#f59f00',
  defaultTagline: 'Welcome',
  catalogueNav: 'Catalogue',
  catalogueTitle: 'Our catalogue',
  catalogueIntro: 'Browse everything we offer, then message us on WhatsApp.',
  highlightsTitle: 'Featured',
  servicesTitle: 'What we offer',
  teamTitle: 'Our team',
  galleryTitle: 'Gallery',
  contactTitle: 'Visit us',
  heroCta: 'See the catalogue',
  basket: true,
  basketName: 'Enquiry list',
  addLabel: 'Add',
  sendLabel: 'Send on WhatsApp',
  waGreeting: "Hi {name}, I'd like to know more.",
  waItem: "Hi {name}, I'm interested in {item} ({code}). Please share availability and price.",
  appointment: false,
  placeholder: 'sparkle',
  placeholderRules: [],
  priceModeFallback: 'optional'
};

export const PRESETS: Record<string, Preset> = {
  jewellers: {
    ...BASE,
    schemaType: 'JewelryStore',
    defaultStyle: 'classic',
    defaultPrimary: '#5e1a2e',
    defaultAccent: '#b8913a',
    defaultTagline: 'Jewellery for every occasion',
    catalogueNav: 'Designs',
    catalogueTitle: 'Our designs',
    catalogueIntro:
      'Browse by category and metal. Add the designs you like to your enquiry list and send it to us on WhatsApp in one tap.',
    highlightsTitle: 'Featured designs',
    servicesTitle: 'At the showroom',
    contactTitle: 'Visit the showroom',
    heroCta: 'View designs',
    basketName: 'Enquiry list',
    addLabel: 'Add to list',
    sendLabel: 'Send enquiry on WhatsApp',
    waGreeting: "Hi {name}, I'd like to know more about your jewellery.",
    waItem: "Hi {name}, I'm interested in {item} ({code}). Please share availability and price.",
    placeholder: 'ring',
    placeholderRules: JEWELLERY_RULES,
    priceModeFallback: 'on-request'
  },
  clinics: {
    ...BASE,
    schemaType: 'MedicalClinic',
    defaultStyle: 'modern',
    defaultPrimary: '#0f766e',
    defaultAccent: '#5eb8a8',
    defaultTagline: 'Caring for your family, close to home',
    catalogueNav: 'Services',
    catalogueTitle: 'Services and fees',
    catalogueIntro: 'What we offer at the clinic. Request an appointment on WhatsApp with your name and a preferred time.',
    highlightsTitle: 'Our services',
    servicesTitle: 'How we can help',
    teamTitle: 'Our doctors',
    contactTitle: 'Visit the clinic',
    heroCta: 'Request an appointment',
    basket: false,
    waGreeting: "Hi {name}, I'd like to request an appointment.\nName: \nPreferred day and time: ",
    waItem: "Hi {name}, I'd like to request an appointment for {item} ({code}).\nName: \nPreferred day and time: ",
    appointment: true,
    placeholder: 'stethoscope',
    placeholderRules: CLINIC_RULES,
    priceModeFallback: 'optional'
  },
  shops: {
    ...BASE,
    schemaType: 'Store',
    defaultStyle: 'warm',
    defaultPrimary: '#c2410c',
    defaultAccent: '#15803d',
    defaultTagline: 'Everything for your home, one message away',
    catalogueNav: 'Products',
    catalogueTitle: 'Our products',
    catalogueIntro: 'Pick what you need, set the quantity and send your list on WhatsApp. We confirm availability and delivery.',
    highlightsTitle: 'Offers and new arrivals',
    servicesTitle: 'Why shop with us',
    contactTitle: 'Visit the store',
    heroCta: 'Browse products',
    basketName: 'Basket',
    addLabel: 'Add',
    sendLabel: 'Send order on WhatsApp',
    waGreeting: "Hi {name}, I'd like to place an order.",
    waItem: "Hi {name}, I'd like to order {item} ({code}). Please confirm availability.",
    placeholder: 'bag',
    placeholderRules: SHOP_RULES,
    itemPlaceholderRules: SHOP_ITEM_RULES,
    priceModeFallback: 'shown'
  },
  restaurants: {
    ...BASE,
    schemaType: 'Restaurant',
    defaultStyle: 'warm',
    defaultPrimary: '#9c2a1a',
    defaultAccent: '#e0a83b',
    defaultTagline: 'Fresh food, made with care',
    catalogueNav: 'Menu',
    catalogueTitle: 'Our menu',
    catalogueIntro: 'Choose your dishes and send the order on WhatsApp.',
    highlightsTitle: 'Popular dishes',
    servicesTitle: 'Dine in, take away, delivery',
    heroCta: 'See the menu',
    basketName: 'Order',
    addLabel: 'Add',
    sendLabel: 'Send order on WhatsApp',
    waGreeting: "Hi {name}, I'd like to place an order.",
    placeholder: 'plate',
    placeholderRules: [[/drink|beverage|tea|coffee|juice|shake/i, 'cup']],
    priceModeFallback: 'shown'
  },
  salons: {
    ...BASE,
    schemaType: 'BeautySalon',
    defaultStyle: 'classic',
    defaultPrimary: '#6d2f5a',
    defaultAccent: '#d4a373',
    defaultTagline: 'Look and feel your best',
    catalogueNav: 'Services',
    catalogueTitle: 'Services and prices',
    catalogueIntro: 'Pick your services and send a booking request on WhatsApp.',
    highlightsTitle: 'Popular services',
    heroCta: 'See services',
    basketName: 'Booking list',
    addLabel: 'Add',
    sendLabel: 'Request booking on WhatsApp',
    waGreeting: "Hi {name}, I'd like to book an appointment.",
    placeholder: 'scissors',
    placeholderRules: [],
    priceModeFallback: 'shown'
  },
  'home-services': {
    ...BASE,
    schemaType: 'HomeAndConstructionBusiness',
    defaultStyle: 'modern',
    defaultPrimary: '#1d4ed8',
    defaultAccent: '#f59f00',
    defaultTagline: 'Reliable help at home, when you need it',
    catalogueNav: 'Services',
    catalogueTitle: 'Our services',
    catalogueIntro: 'Choose the jobs you need and send them to us on WhatsApp for a quote.',
    highlightsTitle: 'Popular services',
    heroCta: 'See services',
    basketName: 'Job list',
    sendLabel: 'Ask for a quote on WhatsApp',
    waGreeting: "Hi {name}, I need help with a job at home.",
    placeholder: 'tools',
    placeholderRules: [],
    priceModeFallback: 'optional'
  },
  'professional-services': {
    ...BASE,
    schemaType: 'ProfessionalService',
    defaultStyle: 'classic',
    defaultPrimary: '#1e3a5f',
    defaultAccent: '#b08d57',
    defaultTagline: 'Clear advice you can rely on',
    catalogueNav: 'Services',
    catalogueTitle: 'Our services',
    catalogueIntro: 'How we can help. Message us on WhatsApp to book a consultation.',
    highlightsTitle: 'Services',
    heroCta: 'Book a consultation',
    basket: false,
    waGreeting: "Hi {name}, I'd like to book a consultation.",
    waItem: "Hi {name}, I'd like to know more about {item} ({code}).",
    placeholder: 'briefcase',
    placeholderRules: [],
    priceModeFallback: 'optional'
  },
  education: {
    ...BASE,
    schemaType: 'EducationalOrganization',
    defaultStyle: 'modern',
    defaultPrimary: '#3b5bdb',
    defaultAccent: '#f08c00',
    defaultTagline: 'Learn with confidence',
    catalogueNav: 'Courses',
    catalogueTitle: 'Courses and batches',
    catalogueIntro: 'Our courses, batch timings and fees. Parents can enquire on WhatsApp.',
    highlightsTitle: 'Courses',
    teamTitle: 'Our faculty',
    heroCta: 'See courses',
    basket: false,
    waGreeting: "Hi {name}, I'd like to know about admissions.",
    waItem: "Hi {name}, I'd like to know more about {item} ({code}).",
    placeholder: 'book',
    placeholderRules: [],
    priceModeFallback: 'optional'
  }
};

export function getPreset(industryId: string): Preset {
  return PRESETS[industryId] ?? { ...BASE, schemaType: 'LocalBusiness' };
}

/** Picks the placeholder illustration for an item from its category (then its name). */
export function placeholderFor(preset: Preset, category: string, name = ''): PlaceholderKind {
  for (const [re, kind] of preset.itemPlaceholderRules ?? []) if (re.test(name)) return kind;
  for (const text of [category, name]) {
    for (const [re, kind] of preset.placeholderRules) if (re.test(text)) return kind;
  }
  return preset.placeholder;
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? (values[k] ?? '') : m));
}
