# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |

## Security Architecture

ReadmeForge implements defense-in-depth protections:

- **XSS Prevention:** All Markdown preview HTML is sanitized with `DOMPurify` before rendering.
- **Strict Security Headers:** Enforces `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
- **Input Validation & SSRF Protection:** Only strictly validated GitHub `owner/repo` identifiers are accepted; outbound requests are restricted to `api.github.com`, `raw.githubusercontent.com`, and `generativelanguage.googleapis.com` with strict timeouts.
- **Rate Limiting:** `/api/generate` enforces an IP-based sliding-window rate limit (`25` requests / 15 minutes) and a `100kb` JSON body limit.
- **Zero Secret Persistence:** Optional Gemini API keys are kept strictly in request memory and are never logged, stored, or echoed back.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue. Instead, report it privately via GitHub Security Advisories or contact the maintainer directly. We aim to acknowledge reports within 48 hours.
