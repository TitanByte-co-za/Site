# Email Signature Studio

Open /tools/email-signature-studio/ from TitanByte Tools. The editor, templates, project import, downloads and local storage work independently of sign-in. Sign in with the existing TitanByte account for official server-generated HTML.

Official HTML draws from the same credit pool as Invoice Studio, using the daily credit first and then the plan’s shared monthly credits. An active Signature export pack supplies additional credits used only for official signatures. Daily credits reset at midnight in Johannesburg. Free and Starter have the TitanByte watermark. Pro and Elite remove it. Each successful export click is a separate export; a retry with the same account, request ID and content is recognized without another charge, even after Johannesburg midnight. The server regenerates HTML using the current watermark entitlement, so output can differ after an entitlement change. Signature pack spends also appear in Invoice Studio credit history. Uploaded local raster files are excluded from the official HTML request. Hosted image URLs remain references. The server does not fetch or upload those images.

Run npm test from invoice-studio. The imported design and model tests cover template variation and HTML safety. Email compatibility checks are static rules. Confirm the result by installing it and sending a sample message through your actual mail clients.
