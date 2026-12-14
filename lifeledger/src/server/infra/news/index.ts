// News adapter (shared Insights Engine). NEWS_MODE=live calls NewsData.io's "latest" endpoint for
// Bangladeshi business news; anything else (mock) returns the built-in sample articles below (offline, no key).
// This file only fetches — saving to the NewsArticle table happens in engine/insights/service.ts.

export type RawArticle = { articleId: string; title: string; description: string | null; link: string; source: string; imageUrl: string | null; publishedAt: Date };

export const newsMode = () => (process.env.NEWS_MODE === "live" && process.env.NEWSDATA_API_KEY ? "live" : "mock");

/** Sample articles for mock mode and the seed (clearly marked as samples, dated around SIM_TIME). */
export const MOCK_NEWS: RawArticle[] = [
  { articleId: "mock_1", title: "Bangladesh Bank keeps policy rate unchanged, loan interest stays high", description: "Borrowers with variable-rate loans should expect current instalments to continue for now.", link: "https://example.com/news/policy-rate", source: "Sample feed", imageUrl: null, publishedAt: new Date("2026-11-09T02:00:00Z") },
  { articleId: "mock_2", title: "Remittance inflow rises as the dollar rate settles near ৳122", description: "Migrant workers sent more money home through formal channels, helped by the 2.5% government incentive.", link: "https://example.com/news/remittance", source: "Sample feed", imageUrl: null, publishedAt: new Date("2026-11-08T09:30:00Z") },
  { articleId: "mock_3", title: "LPG and electricity prices set to rise from next month", description: "Households may see higher utility bills; budget the difference before it arrives.", link: "https://example.com/news/utility-prices", source: "Sample feed", imageUrl: null, publishedAt: new Date("2026-11-08T04:15:00Z") },
  { articleId: "mock_4", title: "NBR reminds individual taxpayers of the 30 November return deadline", description: "Investments in savings certificates and DPS can still reduce this year's tax.", link: "https://example.com/news/tax-deadline", source: "Sample feed", imageUrl: null, publishedAt: new Date("2026-11-07T06:00:00Z") },
  { articleId: "mock_5", title: "Sanchayapatra profit rates revised for new buyers", description: "The new rates apply to certificates bought from this month; existing ones are unchanged.", link: "https://example.com/news/sanchayapatra", source: "Sample feed", imageUrl: null, publishedAt: new Date("2026-11-06T08:00:00Z") },
  { articleId: "mock_6", title: "bKash and Nagad lower cash-out charges for small amounts", description: "Mobile financial services cut fees on withdrawals under ৳1,000 at agents.", link: "https://example.com/news/mfs-fees", source: "Sample feed", imageUrl: null, publishedAt: new Date("2026-11-05T10:00:00Z") },
];

type NewsDataResponse = {
  status: string;
  results?: { article_id: string; title: string; description: string | null; link: string; source_name?: string; source_id?: string; image_url: string | null; pubDate: string; duplicate?: boolean }[];
  results_message?: string;
};

/** Today's Bangladeshi business news in English (one API call = up to 10 articles on the free plan). */
export async function fetchLatestNews(): Promise<RawArticle[]> {
  if (newsMode() === "mock") return MOCK_NEWS;
  const params = new URLSearchParams({ apikey: process.env.NEWSDATA_API_KEY ?? "", country: "bd", category: "business", language: "en" });
  const res = await fetch(`https://newsdata.io/api/1/latest?${params}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const body = (await res.json()) as NewsDataResponse;
  if (!res.ok || body.status !== "success" || !body.results) throw new Error(`NewsData.io ${res.status}: ${body.results_message ?? "request failed"}`);
  return body.results
    .filter((a) => !a.duplicate && a.title && a.link)
    .map((a) => ({
      articleId: a.article_id,
      title: a.title,
      description: a.description,
      link: a.link,
      source: a.source_name ?? a.source_id ?? "NewsData.io",
      imageUrl: a.image_url,
      publishedAt: new Date(`${a.pubDate.replace(" ", "T")}Z`), // pubDate is "2026-12-07 05:12:00" in UTC
    }));
}
