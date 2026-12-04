// @aa/sitegen public API. Studio imports these; see packages/sitegen/README.md.
export type { GenerateOptions, GeneratedFile } from './types.ts';
export type { ValidationResult } from './validate.ts';
export type { GenerateReport } from './generate.ts';
export { validateSpec } from './validate.ts';
export { generateSite, generateSiteWithReport } from './generate.ts';
export { writeSite, zipSite } from './output.ts';
export { parseCatalogueCsv, catalogueCsvTemplate, catalogueToCsv } from './csv.ts';
export { defaultSpec } from './defaults.ts';
export { buildPalette, contrast } from './theme.ts';
export { CSP_HEADER } from './render.ts';
