# ReadmeForge

![CI](https://github.com/dinguk0624/readme-forge/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/github/license/dinguk0624/readme-forge?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square)

**ReadmeForge** is a web application that analyzes any public GitHub repository and generates a clean, consistent, publication-ready `README.md` in seconds.

---

## Features

- **Zero-Key Smart Analyzer:** Inspects repository metadata, languages, directory tree, and manifest files (`package.json`, `requirements.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `.env.example`) via the GitHub REST API to automatically extract tech stack, setup commands, and environment variables.
- **Optional Gemini AI Mode:** Provide your own Gemini API key for richer, customized documentation, with automatic fallback to the built-in static analyzer if the API call fails.
- **Split-Pane Editor & Live Preview:** Edit generated Markdown in real time, preview it in GitHub style, copy with one click, or download `README.md`.
- **English & Turkish Output:** Toggle badges, table of contents, folder tree, installation steps, contributing guide, and license sections on or off.

## Security Architecture

ReadmeForge follows open-source security best practices ([SECURITY.md](SECURITY.md)):

- **XSS Prevention:** All rendered Markdown preview HTML is sanitized with `DOMPurify`.
- **Strict HTTP Security Headers:** Enforces `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
- **SSRF & Input Validation:** Strictly validates GitHub `owner/repo` identifiers and applies timeouts (`AbortSignal.timeout`) to all outbound requests.
- **Rate Limiting:** Protects `/api/generate` with IP-based sliding-window rate limiting and a `100kb` request body limit.
- **Zero Secret Persistence:** Optional Gemini API keys are kept strictly in request memory and are never logged or stored.

## Project Structure

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── workflows/ci.yml
├── public/
│   └── favicon.svg
├── src/
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── server.js
├── SECURITY.md
├── CONTRIBUTING.md
├── LICENSE
└── package.json
```

## Getting Started

```bash
git clone https://github.com/dinguk0624/readme-forge.git
cd readme-forge
npm install
npm run build
npm start
```

The app listens on `http://localhost:8080` by default. For local development:

```bash
npm run dev
```

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server health check |
| `POST` | `/api/generate` | Analyzes a GitHub repository and returns a generated `README.md` |

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

Distributed under the [MIT License](LICENSE).
