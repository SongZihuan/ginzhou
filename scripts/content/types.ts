export type NavItem = {
  readonly label: string;
  readonly to?: string;
  readonly href?: string;
};

export type SiteConfig = {
  readonly name: string;
  readonly tagline: string;
  readonly description: string;
  readonly author: string;
  readonly url: string;
  readonly startYear: number;
  readonly language: string;
  readonly nav: readonly NavItem[];
  readonly footer: {
    readonly copyright: string;
  };
};

export type TocEntry = {
  readonly id: string;
  readonly text: string;
  readonly depth: 2 | 3;
};

export type PostSummary = {
  readonly slug: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly category?: string;
  readonly description: string;
  readonly excerpt: string;
  readonly previewParagraphs: readonly string[];
  readonly publishedAt: string;
  readonly updatedAt?: string;
  readonly cover?: string;
  readonly coverAlt?: string;
  readonly wordCount: number;
  readonly readingMinutes: number;
  readonly aliases: readonly string[];
};

export type PostNavLink = {
  readonly slug: string;
  readonly title: string;
  readonly subtitle?: string;
};

export type CompiledPost = PostSummary & {
  readonly html: string;
  readonly toc: readonly TocEntry[];
  readonly prev: PostNavLink | null;
  readonly next: PostNavLink | null;
};
