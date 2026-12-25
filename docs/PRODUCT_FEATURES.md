# Product features

## Inventory and conversations

Inventory filters are kept in the URL while the unit drawer is open. Internal notes use the existing conversation message records with `kind: "note"`. Existing notes remain in place. The lead profile's older `notes` field remains separate and unchanged.

## Lead labels

The lead detail and conversation sidebar request a structured model analysis when the conversation version or recorded intent changes. The configured `OPENAI_API_KEY` and `AI_MODEL` are reused. Up to twelve recent incoming messages and the recorded intent are sent to the model. When the model is unavailable or no key is configured, bilingual rules provide suggestions. The list displays current cached suggestions or the local rules until a detail is opened. Low-confidence and conflicting suggestions are withheld. Confidence values are estimates, not calibrated probabilities. Confirmations and dismissals are stored on the lead and survive refreshes. Removing a confirmation allows the label to be suggested again. The classifier is limited to real estate requests.

## Development news

Egyptian real-estate market news for the sales team. Agents get developer launches, deliveries, construction contracts, policy changes and market/offers stories in Arabic and English, with a dedicated **الأخبار** page (`/news`, sidebar → الجودة والتحكم) plus a three-story teaser on Today.

The jobs Worker runs the collection endpoint at minute zero each hour. The manual refresh button on both pages uses the same collector. Articles and refresh timestamps are stored with the application data in D1 or the local store. The collector retains previously collected articles during outages, limits retention to 30 days and stores up to 100 articles. Publication dates are required.

### Default sources (enabled in code)

Collection works with zero configuration. `lib/development-news.ts` ships a default feed registry, verified live on 2026-12-25:

| Source id | Feeds | Notes |
| --- | --- | --- |
| `daily` | [Daily News Egypt real-estate category feed](https://dailynewsegypt.com/category/business/real-estate-a-construction-/feed/) | English. Fresh, exactly on-topic: launches, deliveries, contractor contracts, developer campaigns. |
| `googlenews` | Four Arabic Google News RSS queries (general projects, launches, deliveries, real-estate law; `hl=ar&gl=EG&ceid=EG:ar`) | Aggregates اليوم السابع، الشرق، Masrawy، العربية، أهل مصر، البورصة and more. Each item keeps its real newspaper name from the `<source>` element. |

Set `DEVELOPMENT_NEWS_FEEDS` (application runtime or local env file) to a JSON object mapping source IDs to one URL or an array of URLs to **replace** a source's defaults; an empty value disables a source. Supported IDs: `daily`, `investgate`, `gazette`, `mubasher`, `amwal`, `googlenews`. Sources absent from the env keep their defaults, so a malformed env value can never blank the page.

### What the page does

- **Topic tabs**: الكل · مشروعات جديدة · تسليمات · إنشاءات · سياسات وقوانين · السوق والعروض · المحفوظات. Topic detection is keyword rules over headlines (market stories — offers, prices, instalments — get their own topic).
- **Filters** (kept in the URL so views are shareable): location and developer dropdowns plus free-text search over headline, excerpt and source. Locations and developers are extracted from headlines with curated Arabic/English matchers (`extractLocation`, `developerRegistry`).
- **اتجاهات آخر ٧ أيام**: a deterministic trends strip counting the last seven days of articles by location and topic. No AI, no extra storage — derived from the stored articles on every render (`deriveNewsTrends`).
- **Per-article actions**: read the original, share on WhatsApp (`wa.me` deep link), copy the link, and save. Headlines, excerpts and source names are marked `data-no-translate` so article content is never machine-translated.
- **Bookmarks** are per-user snapshots (headline, source, date, URL) in the `newsBookmarks` record collection, so they survive the 30-day article pruning. `scopeState` limits every user to their own bookmarks.
- Gulf-market stories are filtered out unless an Egyptian city appears in the headline (a Saudi developer entering the Egyptian market is kept; a Riyadh-only story is not). Social/video platforms (Facebook, YouTube, X, TikTok…) are blocked as aggregated sources.

### Rights and storage

The collector stores headlines, links, dates, topics, location/developer tags, original short excerpts (≤280 characters, direct feeds only) and templated bilingual summaries. It does **not** store article bodies or images; every card links out to the original. Filtering and similarity matching are conservative rules and can miss relevant stories or merge similar headlines. Summaries describe the detected topic and do not independently verify article facts.

Google News RSS items link through `news.google.com` redirect URLs and Google's feed terms describe non-commercial rendering; this is an internal sales tool showing attribution + links, but confirm before any commercial reuse. Per-publisher terms still need confirmation before widening sources:

| Publisher | Findings |
| --- | --- |
| [Daily News Egypt](https://dailynewsegypt.com/terms-of-service/) | Real-estate category RSS verified live (fresh, on-topic). Its terms restrict commercial reuse — headlines/links only, permission recommended. |
| [Invest-Gate](https://invest-gate.me/) | Dropped from defaults 2026-12-25: feed responds 200 but the newest item is June 2026 and feed bodies carry injected tracking scripts (harmless — only title/link are parsed). Re-enable via env if it revives. |
| [Egyptian Gazette](https://egyptian-gazette.com/business/real-estate/) | Dropped from defaults 2026-12-25: feed responds 200 but is general news with near-zero real-estate signal. |
| [Mubasher](https://english.mubasher.info/news/rss) | Registry entry only; feeds not verified this cycle. |
| [Amwal Al Ghad](https://en.amwalalghad.com/category/c3-real-estate/) | Registry entry only; feeds not verified this cycle. |
