# Security

## Model
Static client-side app: no server code, accounts or API keys. Third-party responses are treated as untrusted.

## Measures
- API text is rendered with `textContent` or `el()` text nodes, not `innerHTML`, to limit XSS risk.
- The cache (`pm:v1:*`) and saved plan (`pm:plan`) use separate keys. This prevents accidental cleanup but is not a security boundary: any script on the same origin can read both.
- External links opened in a new tab use `rel="noopener"`.

## Known gaps
- CDN scripts are version-pinned but have no Subresource Integrity hashes.
- No Content Security Policy is set.

For production, self-host the libraries, build the Tailwind CSS, and add a CSP. Serve over HTTPS.

## Reporting a vulnerability
Email **[security contact]** with the steps to reproduce and the impact. Please do not open a public issue until a fix is available.
