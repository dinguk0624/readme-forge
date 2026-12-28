# Contributing to ReadmeForge

Thank you for considering contributing to **ReadmeForge**!

## Development Setup

```bash
git clone https://github.com/dinguk0624/readme-forge.git
cd readme-forge
npm install
npm run dev
```

## Pull Request Guidelines

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep changes focused and ensure `npm run build` and `node --check server.js` pass with zero errors.
3. Follow existing security practices (sanitize all rendered HTML, validate all user inputs, never commit secrets).
4. Open a Pull Request describing what changed and why.
