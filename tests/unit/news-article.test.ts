import { describe, expect, it, vi } from "vitest";
import { newsArticleHref, newsArticleId } from "@/lib/development-news";
import { decodeHtmlEntities, extractArticleParagraphs, fetchNewsArticleContent, isSafeArticleUrl, resolveGoogleNewsUrl } from "@/server/news/article";

const long = (label: string) => `${label} يتناول هذا التقرير تفاصيل تنفيذ المشروعات العقارية الجديدة ومواعيد تسليم الوحدات في السوق المصري خلال الفترة المقبلة، مع توضيح خطط السداد التي أعلنتها الشركات المطورة وأسعار الوحدات المتاحة للعملاء والمستثمرين في مختلف المناطق.`;
const htmlResponse = (html: string, status = 200, contentType = "text/html; charset=utf-8") => new Response(html, { status, headers: { "content-type": contentType } });
const mockFetch = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>) =>
  vi.fn((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(String(input), init))) as unknown as typeof fetch;

const googleUrl = "https://news.google.com/rss/articles/CBMi-example?oc=5";
const landing = `<html><body><c-wiz><div data-n-a-sg="sig-123" data-n-a-ts="1798184496"></div></c-wiz></body></html>`;

function googleBatchexecute(parts: string[]): string {
  const inner = JSON.stringify(["garturlres", "https://bloom-gate.com/article/ok", 1]);
  const row = JSON.stringify([["wrb.fr", "Fbv4je", inner, null, null, null, "generic"]]);
  return [...parts, row].join("\n");
}

describe("news article ids", () => {
  it("derives a stable URL-safe id shared by server and client", () => {
    const url = "https://dailynewsegypt.com/2026/12/21/park-st-developments-adds-serviced-offices/";
    expect(newsArticleId(url)).toMatch(/^[a-z0-9]+$/);
    expect(newsArticleId(url)).toBe(newsArticleId(url));
    expect(newsArticleId(url)).not.toBe(newsArticleId(`${url}?x=1`));
    expect(newsArticleHref(url)).toBe(`/news/${newsArticleId(url)}`);
  });
});

describe("news article extraction", () => {
  it("decodes named and numeric HTML entities", () => {
    expect(decodeHtmlEntities("a &amp; b &nbsp; &#1575;&#1604;&#1593;&#1602;&#1575;&#1585; &quot;x&quot; &#x645;&#x635;&#x631;")).toBe("a & b   العقار \"x\" مصر");
  });

  it("extracts JSON-LD articleBody text", () => {
    const body = `${long("أولًا")} <p>${long("ثانيًا")}</p>`;
    const html = `<html><script type="application/ld+json">${JSON.stringify({ "@type": "NewsArticle", articleBody: body })}</script></html>`;
    const paragraphs = extractArticleParagraphs(html);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toContain("أولًا");
    expect(paragraphs[1]).toContain("ثانيًا");
  });

  it("prefers the longest article block and drops boilerplate paragraphs", () => {
    const html = `<html><body>
      <article><p>${long("قصير")}</p></article>
      <article>
        <p>${long("أول")}</p>
        <p>اقرأ أيضا: خبر آخر لا يخص نص المقال</p>
        <p>${long("ثاني")}</p>
        <p>تابعونا على فيسبوك وتويتر</p>
        <p>${long("ثالث")}</p>
      </article>
      <aside><p>${long("جانبي")}</p></aside>
    </body></html>`;
    const paragraphs = extractArticleParagraphs(html);
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs.join(" ")).not.toContain("اقرأ أيضا");
    expect(paragraphs.join(" ")).not.toContain("تابعونا");
  });

  it("falls back to common article-content containers", () => {
    const html = `<html><body>
      <div class="article-content"><p>${long("محتوى")}</p><p>${long("تفاصيل")}</p></div>
      <div class="article-social-share"><p>${long("شارك")}</p></div>
    </body></html>`;
    const paragraphs = extractArticleParagraphs(html);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toContain("محتوى");
    expect(paragraphs.join(" ")).not.toContain("شارك");
  });

  it("returns an empty list for pages without article content", () => {
    expect(extractArticleParagraphs("<html><body><nav><a href='/'>Home</a></nav></body></html>")).toEqual([]);
  });
});

describe("safe article URLs", () => {
  it("accepts public pages and rejects local or private targets", () => {
    expect(isSafeArticleUrl("https://bloom-gate.com/article/ok")).toBe(true);
    expect(isSafeArticleUrl("http://example.com/news")).toBe(true);
    expect(isSafeArticleUrl("http://localhost:3000/news")).toBe(false);
    expect(isSafeArticleUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafeArticleUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeArticleUrl("http://10.0.0.5/")).toBe(false);
    expect(isSafeArticleUrl("http://192.168.1.10/")).toBe(false);
    expect(isSafeArticleUrl("http://[::1]/")).toBe(false);
    expect(isSafeArticleUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeArticleUrl("https://user:pass@example.com/")).toBe(false);
  });
});

describe("Google News resolution", () => {
  it("resolves the real publisher URL through batchexecute", async () => {
    const calls: string[] = [];
    const impl = mockFetch((url) => {
      calls.push(url);
      return url.includes("batchexecute") ? htmlResponse(googleBatchexecute([])) : htmlResponse(landing);
    });
    await expect(resolveGoogleNewsUrl(googleUrl, impl)).resolves.toBe("https://bloom-gate.com/article/ok");
    expect(calls[0]).toContain("/rss/articles/CBMi-example");
    expect(calls[1]).toContain("/_/DotsSplashUi/data/batchexecute");
  });

  it("returns undefined when Google News does not expose a destination", async () => {
    const impl = mockFetch(() => htmlResponse("<html><body>no tokens</body></html>"));
    await expect(resolveGoogleNewsUrl(googleUrl, impl)).resolves.toBeUndefined();
  });
});

describe("fetching in-app article content", () => {
  it("extracts direct publisher pages", async () => {
    const body = [long("أول"), long("ثاني"), long("ثالث"), long("رابع")].map((text) => `<p>${text}</p>`).join("");
    const impl = mockFetch(() => htmlResponse(`<html><body><article>${body}</article></body></html>`));
    const content = await fetchNewsArticleContent("https://dailynewsegypt.com/2026/12/21/story/", impl);
    expect(content.state).toBe("full");
    expect(content.resolvedUrl).toBe("https://dailynewsegypt.com/2026/12/21/story/");
    expect(content.paragraphs).toHaveLength(4);
  });

  it("resolves Google News links and extracts the publisher article", async () => {
    const body = [long("أول"), long("ثاني"), long("ثالث"), long("رابع")].map((text) => `<p>${text}</p>`).join("");
    const impl = mockFetch((url) => {
      if (url.includes("/rss/articles/")) return htmlResponse(landing);
      if (url.includes("batchexecute")) return htmlResponse(googleBatchexecute([]));
      return htmlResponse(`<html><body><article>${body}</article></body></html>`);
    });
    const content = await fetchNewsArticleContent(googleUrl, impl);
    expect(content.state).toBe("full");
    expect(content.resolvedUrl).toBe("https://bloom-gate.com/article/ok");
    expect(content.paragraphs).toHaveLength(4);
  });

  it("reports blocked publishers with the resolved URL for the external fallback", async () => {
    const impl = mockFetch((url) => {
      if (url.includes("/rss/articles/")) return htmlResponse(landing);
      if (url.includes("batchexecute")) return htmlResponse(googleBatchexecute([]));
      return htmlResponse("Forbidden", 403, "text/html");
    });
    const content = await fetchNewsArticleContent(googleUrl, impl);
    expect(content.state).toBe("unavailable");
    expect(content.reason).toBe("blocked");
    expect(content.resolvedUrl).toBe("https://bloom-gate.com/article/ok");
    expect(content.paragraphs).toEqual([]);
  });

  it("does not follow redirects to private or local addresses", async () => {
    const impl = mockFetch(() => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin" } }));
    const content = await fetchNewsArticleContent("https://example.com/story", impl);
    expect(content.state).toBe("unavailable");
    expect(content.reason).toBe("network");
    expect(impl).toHaveBeenCalledTimes(1);
  });

  it("skips non-HTML responses and unsafe stored URLs without fetching", async () => {
    const file = mockFetch(() => htmlResponse("{}", 200, "application/json"));
    await expect(fetchNewsArticleContent("https://example.com/story", file)).resolves.toMatchObject({ state: "unavailable", reason: "unsupported" });
    const never = mockFetch(() => htmlResponse(""));
    await expect(fetchNewsArticleContent("http://127.0.0.1/story", never)).resolves.toMatchObject({ state: "unavailable", reason: "unsupported" });
    expect(never).not.toHaveBeenCalled();
  });
});
