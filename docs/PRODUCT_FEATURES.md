# Product features

## Inventory and conversations

Inventory filters are kept in the URL while the unit drawer is open. Internal notes use the existing conversation message records with `kind: "note"`. Existing notes remain in place. The lead profile's older `notes` field remains separate and unchanged.

## Lead labels

The lead detail and conversation sidebar request a structured model analysis when the conversation version or recorded intent changes. The configured `OPENAI_API_KEY` and `AI_MODEL` are reused. Up to twelve recent incoming messages and the recorded intent are sent to the model. When the model is unavailable or no key is configured, bilingual rules provide suggestions. The list displays current cached suggestions or the local rules until a detail is opened. Low-confidence and conflicting suggestions are withheld. Confidence values are estimates, not calibrated probabilities. Confirmations and dismissals are stored on the lead and survive refreshes. Removing a confirmation allows the label to be suggested again. The classifier is limited to real estate requests.

## Development news

The jobs Worker runs the collection endpoint at minute zero each hour. The manual refresh button uses the same collector. Articles and refresh timestamps are stored with the application data in D1 or the local store. The collector retains previously collected articles during outages, limits retention to 30 days and displays up to nine stories. Publication dates are required.

Set `DEVELOPMENT_NEWS_FEEDS` in the application runtime to a JSON object mapping approved publisher IDs to licensed RSS or Atom URLs. Supported IDs are `daily`, `investgate`, `gazette`, `mubasher` and `amwal`. For local development, use the same variable in a local environment file. Configure the application Worker runtime before enabling collection in production. No feed is enabled by default.

### Source research

The shortlist is editorial. Availability and rights should be confirmed with each publisher before enabling collection.

| Publisher | Findings |
| --- | --- |
| [Daily News Egypt](https://dailynewsegypt.com/terms-of-service/) | [RSS](https://dailynewsegypt.com/feed/) returned HTTP 200 during review. Its terms restrict commercial reuse. Obtain permission first. |
| [Invest-Gate](https://invest-gate.me/) | [RSS](https://invest-gate.me/feed/) returned HTTP 200. The publisher's magazine reserves editorial rights. Confirm commercial permission. |
| [Egyptian Gazette](https://egyptian-gazette.com/business/real-estate/) | [RSS](https://egyptian-gazette.com/feed/) returned HTTP 200. Commercial reuse permission was not verified. |
| [Mubasher](https://english.mubasher.info/news/rss) | The publisher lists RSS feeds. [Egypt news RSS](https://feeds.mubasher.info/en/EGX/news) returned HTTP 200. Its [terms](https://english.mubasher.info/s/Terms) require a permit for commercial use. |
| [Amwal Al Ghad](https://en.amwalalghad.com/category/c3-real-estate/) | [RSS](https://en.amwalalghad.com/feed/) returned HTTP 200. Commercial reuse permission was not verified. Some articles carry third-party rights notices. |

The collector stores headlines, links, dates, topics and original short topic summaries. It does not store article bodies or images. Filtering and similarity matching are conservative rules and can miss relevant stories or merge similar headlines. Summaries describe the detected topic and do not independently verify article facts.
