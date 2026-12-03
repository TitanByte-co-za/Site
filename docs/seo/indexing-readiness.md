# Indexing readiness

| Status | Evidence |
| --- | --- |
| Built, locally crawlable, locally index-eligible and sitemap-listed | Raw HTTP validation of 31 production-URL candidates against the isolated Node gateway |
| Submitted, Google-discovered, crawled and indexed | Unknown. Search Console was not connected and the public endpoints did not pass public health checks. |
| Excluded | Account, admin, API, authentication-only tools, alias URLs, error routes and legal pages under unresolved publication controls. |

Keep staging private. Verify public HTTPS and canonical routing, then inspect representative URLs in Search Console and submit the sitemap after authorisation. Search crawlers may fetch public pages; no new training crawler preference was inferred from the brief. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
