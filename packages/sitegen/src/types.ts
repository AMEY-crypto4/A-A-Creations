export interface GenerateOptions {
  /** Folder holding the client's images referenced by item.image, gallery and team (e.g. images/x.jpg). */
  assetsDir?: string;
  /** 'production' needs seo.siteUrl (https) and writes sitemap.xml + robots.txt. 'preview' is noindex. Default 'preview'. */
  mode?: 'production' | 'preview';
  /** Receives non-fatal problems (missing images, skipped sections). Optional extra. */
  onWarning?: (message: string) => void;
  /** Build date (footer year, privacy notice date, zip timestamps). Optional extra for reproducible builds. */
  now?: Date;
}

export interface GeneratedFile {
  /** Relative path with forward slashes, e.g. "assets/site.css". */
  path: string;
  content: string | Uint8Array;
}
