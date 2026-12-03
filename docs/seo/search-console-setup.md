# Search Console setup

Google Business Profile management and Search Console property verification are separate. Use the authorised Google account to check the existing TitanByte property in [Search Console](https://search.google.com/search-console/). Verify a domain or URL-prefix property using a method the domain owner approves. Keep DNS unchanged during local prelaunch work.

The repository provides scripts/search-console.py. It opens Google's sign-in and accepts an OAuth callback on a temporary 127.0.0.1 port using state and PKCE. Use an OAuth **Desktop app** client configured for the Search Console API. Set TITANBYTE_GOOGLE_OAUTH_CLIENT_FILE to the private JSON file outside the repository. The program does not store the access token. Its read-only commands are properties, sitemaps, performance and inspect. No password, access token or verification record belongs in Git or chat.

After the public hostname passes HTTPS and HTML checks, use the authorised Search Console property to submit /sitemap.xml, inspect a sample from each category, compare declared and selected canonicals, and monitor Page Indexing and search performance. Keep public sitemap submission and property changes separate from read-only research.

[Search Console API](https://developers.google.com/webmaster-tools) · [Google Desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) · [Business Profile guidelines](https://support.google.com/business/answer/3038177)
