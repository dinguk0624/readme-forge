import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Security headers middleware
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' https://img.shields.io https://raw.githubusercontent.com https://avatars.githubusercontent.com data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self';"
  );
  next();
});

// Simple in-memory sliding-window rate limiter for /api/generate
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 25;
const rateBuckets = new Map();

function rateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    return res.status(429).json({
      error: 'Çok fazla istek gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.',
    });
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  next();
}

const VALID_SEGMENT = /^[A-Za-z0-9_.-]{1,100}$/;

function parseGitHubRepo(input) {
  const trimmed = String(input || '').trim().replace(/\/+$/, '').replace(/\.git$/, '');
  let owner = '';
  let repo = '';

  const urlMatch = trimmed.match(/^https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)$/i);
  if (urlMatch) {
    owner = urlMatch[1];
    repo = urlMatch[2];
  } else {
    const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
    if (shortMatch) {
      owner = shortMatch[1];
      repo = shortMatch[2];
    }
  }

  if (
    !owner ||
    !repo ||
    !VALID_SEGMENT.test(owner) ||
    !VALID_SEGMENT.test(repo) ||
    owner.includes('..') ||
    repo.includes('..')
  ) {
    return null;
  }
  return { owner, repo };
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: {
      'User-Agent': 'ReadmeForge/1.0',
      Accept: 'application/vnd.github+json',
      ...headers,
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`GitHub API ${res.status}: ${errText.slice(0, 160)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function fetchRawFile(owner, repo, branch, filePath) {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${filePath}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'ReadmeForge/1.0' },
  });
  if (!res.ok) return null;
  const text = await res.text();
  return text.slice(0, 12000);
}

function buildFolderTree(treeItems) {
  const topItems = treeItems
    .filter((item) => !item.path.includes('/') || item.path.split('/').length <= 2)
    .slice(0, 32);

  if (topItems.length === 0) return '';

  const lines = ['.'];
  for (const item of topItems) {
    const depth = item.path.split('/').length - 1;
    const name = item.path.split('/').pop();
    const prefix = depth === 0 ? '├── ' : '│   ├── ';
    const suffix = item.type === 'tree' ? '/' : '';
    lines.push(`${prefix}${name}${suffix}`);
  }
  return lines.join('\n');
}

function detectProjectDetails(repoMeta, languages, treeItems, manifests) {
  const stack = new Set(Object.keys(languages || {}));
  let installCmd = '';
  let devCmd = '';
  let buildCmd = '';
  let testCmd = '';
  let scripts = {};
  let envVars = [];

  if (manifests.packageJson) {
    try {
      const pkg = JSON.parse(manifests.packageJson);
      scripts = pkg.scripts || {};
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.next) stack.add('Next.js');
      if (deps.react) stack.add('React');
      if (deps.vue) stack.add('Vue');
      if (deps.svelte) stack.add('Svelte');
      if (deps.express) stack.add('Express');
      if (deps.tailwindcss) stack.add('Tailwind CSS');
      if (deps.prisma) stack.add('Prisma');
      if (deps.mongoose || deps.mongodb) stack.add('MongoDB');
      if (deps.vite) stack.add('Vite');
      if (deps.typescript) stack.add('TypeScript');

      const hasPnpm = treeItems.some((i) => i.path === 'pnpm-lock.yaml');
      const hasYarn = treeItems.some((i) => i.path === 'yarn.lock');
      const hasBun = treeItems.some((i) => i.path === 'bun.lockb' || i.path === 'bun.lock');
      const pm = hasBun ? 'bun' : hasPnpm ? 'pnpm' : hasYarn ? 'yarn' : 'npm';

      installCmd = pm === 'yarn' ? 'yarn' : `${pm} install`;
      if (scripts.dev) devCmd = pm === 'npm' ? 'npm run dev' : `${pm} dev`;
      else if (scripts.start) devCmd = pm === 'npm' ? 'npm start' : `${pm} start`;
      if (scripts.build) buildCmd = pm === 'npm' ? 'npm run build' : `${pm} build`;
      if (scripts.test) testCmd = pm === 'npm' ? 'npm test' : `${pm} test`;
    } catch {
      // Ignore malformed package.json
    }
  } else if (manifests.requirementsTxt || manifests.pyprojectToml) {
    stack.add('Python');
    installCmd = manifests.requirementsTxt
      ? 'pip install -r requirements.txt'
      : 'pip install -e .';
    devCmd = 'python main.py';
    if ((manifests.requirementsTxt || '').toLowerCase().includes('fastapi')) {
      stack.add('FastAPI');
      devCmd = 'uvicorn main:app --reload';
    } else if ((manifests.requirementsTxt || '').toLowerCase().includes('django')) {
      stack.add('Django');
      devCmd = 'python manage.py runserver';
    } else if ((manifests.requirementsTxt || '').toLowerCase().includes('flask')) {
      stack.add('Flask');
      devCmd = 'flask run';
    }
  } else if (manifests.goMod) {
    stack.add('Go');
    installCmd = 'go mod download';
    devCmd = 'go run .';
    buildCmd = 'go build ./...';
    testCmd = 'go test ./...';
  } else if (manifests.cargoToml) {
    stack.add('Rust');
    installCmd = 'cargo fetch';
    devCmd = 'cargo run';
    buildCmd = 'cargo build --release';
    testCmd = 'cargo test';
  }

  if (treeItems.some((i) => i.path === 'Dockerfile')) {
    stack.add('Docker');
  }

  if (manifests.envExample) {
    envVars = manifests.envExample
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => line.split('=')[0].trim())
      .slice(0, 15);
  }

  return {
    stack: Array.from(stack).slice(0, 10),
    installCmd: installCmd || '# See repository files for setup instructions',
    devCmd,
    buildCmd,
    testCmd,
    scripts,
    envVars,
  };
}

function generateStaticReadme(context, options) {
  const { meta, details, folderTree } = context;
  const isTr = options.language === 'tr';
  const sections = [];

  sections.push(`# ${meta.name}\n`);

  if (options.badges) {
    const badges = [
      `![Stars](https://img.shields.io/github/stars/${meta.full_name}?style=flat-square)`,
      `![Forks](https://img.shields.io/github/forks/${meta.full_name}?style=flat-square)`,
      `![Issues](https://img.shields.io/github/issues/${meta.full_name}?style=flat-square)`,
    ];
    if (meta.license?.spdx_id && meta.license.spdx_id !== 'NOASSERTION') {
      badges.push(
        `![License](https://img.shields.io/github/license/${meta.full_name}?style=flat-square)`
      );
    }
    sections.push(`${badges.join(' ')}\n`);
  }

  const desc =
    meta.description ||
    (isTr
      ? `${meta.name}, modern geliştirme pratikleriyle hazırlanmış bir açık kaynak projedir.`
      : `${meta.name} is an open-source project built with modern development practices.`);
  sections.push(`${desc}\n`);

  if (meta.homepage) {
    sections.push(
      isTr
        ? `**Canlı Demo / Web Sitesi:** ${meta.homepage}\n`
        : `**Live Demo / Website:** ${meta.homepage}\n`
    );
  }

  if (options.toc) {
    const tocItems = [];
    tocItems.push(isTr ? '- [Teknoloji Yığını](#teknoloji-yığını)' : '- [Tech Stack](#tech-stack)');
    if (options.folderTree && folderTree) {
      tocItems.push(isTr ? '- [Proje Yapısı](#proje-yapısı)' : '- [Project Structure](#project-structure)');
    }
    if (options.installSteps) {
      tocItems.push(isTr ? '- [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma)' : '- [Getting Started](#getting-started)');
    }
    if (details.envVars.length > 0) {
      tocItems.push(isTr ? '- [Ortam Değişkenleri](#ortam-değişkenleri)' : '- [Environment Variables](#environment-variables)');
    }
    if (options.contributing) {
      tocItems.push(isTr ? '- [Katkıda Bulunma](#katkıda-bulunma)' : '- [Contributing](#contributing)');
    }
    if (options.license) {
      tocItems.push(isTr ? '- [Lisans](#lisans)' : '- [License](#license)');
    }
    sections.push(
      `## ${isTr ? 'İçindekiler' : 'Table of Contents'}\n\n${tocItems.join('\n')}\n`
    );
  }

  if (details.stack.length > 0) {
    sections.push(
      `## ${isTr ? 'Teknoloji Yığını' : 'Tech Stack'}\n\n${details.stack
        .map((tech) => `- **${tech}**`)
        .join('\n')}\n`
    );
  }

  if (options.folderTree && folderTree) {
    sections.push(
      `## ${isTr ? 'Proje Yapısı' : 'Project Structure'}\n\n\`\`\`text\n${folderTree}\n\`\`\`\n`
    );
  }

  if (options.installSteps) {
    const cloneSteps = [
      `git clone https://github.com/${meta.full_name}.git`,
      `cd ${meta.name}`,
      details.installCmd,
    ];
    if (details.devCmd) cloneSteps.push(details.devCmd);

    let installSection = `## ${isTr ? 'Kurulum ve Çalıştırma' : 'Getting Started'}\n\n\`\`\`bash\n${cloneSteps.join('\n')}\n\`\`\`\n`;

    const extraScripts = [];
    if (details.buildCmd) {
      extraScripts.push(
        isTr
          ? `- **Build:** \`${details.buildCmd}\``
          : `- **Build:** \`${details.buildCmd}\``
      );
    }
    if (details.testCmd) {
      extraScripts.push(
        isTr
          ? `- **Test:** \`${details.testCmd}\``
          : `- **Test:** \`${details.testCmd}\``
      );
    }
    if (extraScripts.length > 0) {
      installSection += `\n### ${isTr ? 'Diğer Komutlar' : 'Useful Commands'}\n\n${extraScripts.join('\n')}\n`;
    }
    sections.push(installSection);
  }

  if (details.envVars.length > 0) {
    const envLines = details.envVars.map((v) => `| \`${v}\` | ${isTr ? 'Gerekli yapılandırma değeri' : 'Required configuration value'} |`);
    sections.push(
      `## ${isTr ? 'Ortam Değişkenleri' : 'Environment Variables'}\n\n| ${isTr ? 'Değişken' : 'Variable'} | ${isTr ? 'Açıklama' : 'Description'} |\n| --- | --- |\n${envLines.join('\n')}\n`
    );
  }

  if (options.contributing) {
    sections.push(
      isTr
        ? `## Katkıda Bulunma\n\nKatkılarınız memnuniyetle karşılanır!\n\n1. Repoyu fork'layın\n2. Yeni bir branch açın (\`git checkout -b feat/yeni-ozellik\`)\n3. Değişikliklerinizi commit'leyin (\`git commit -m "feat: yeni özellik"\`)\n4. Branch'i push'layın ve Pull Request açın\n`
        : `## Contributing\n\nContributions are welcome!\n\n1. Fork the repository\n2. Create your feature branch (\`git checkout -b feat/amazing-feature\`)\n3. Commit your changes (\`git commit -m "feat: add amazing feature"\`)\n4. Push to the branch and open a Pull Request\n`
    );
  }

  if (options.license) {
    const licenseName = meta.license?.name || 'MIT License';
    sections.push(
      isTr
        ? `## Lisans\n\nBu proje **${licenseName}** kapsamında lisanslanmıştır.\n`
        : `## License\n\nDistributed under the **${licenseName}**.\n`
    );
  }

  return sections.join('\n');
}

async function generateWithGemini(apiKey, context, options) {
  const isTr = options.language === 'tr';
  const prompt = [
    `You are an expert technical writer. Generate a clean, accurate, publication-ready GitHub README.md in ${isTr ? 'Turkish' : 'English'} for the following repository.`,
    `Return ONLY raw Markdown without wrapping it in \`\`\`markdown fences.`,
    `Requested sections: badges=${options.badges}, toc=${options.toc}, folderTree=${options.folderTree}, installSteps=${options.installSteps}, contributing=${options.contributing}, license=${options.license}.`,
    `Repository metadata: ${JSON.stringify({
      full_name: context.meta.full_name,
      description: context.meta.description,
      homepage: context.meta.homepage,
      topics: context.meta.topics,
      license: context.meta.license?.name,
      stars: context.meta.stargazers_count,
    })}`,
    `Detected tech stack: ${context.details.stack.join(', ')}`,
    `Detected commands: install="${context.details.installCmd}", dev="${context.details.devCmd}", build="${context.details.buildCmd}", test="${context.details.testCmd}"`,
    context.details.envVars.length > 0 ? `Environment variables: ${context.details.envVars.join(', ')}` : '',
    options.folderTree && context.folderTree ? `Folder tree:\n${context.folderTree}` : '',
    context.manifests.packageJson ? `package.json:\n${context.manifests.packageJson.slice(0, 3000)}` : '',
    context.manifests.requirementsTxt ? `requirements.txt:\n${context.manifests.requirementsTxt.slice(0, 1500)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4 },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API returned ${res.status}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini API');
  return text.trim();
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/generate', rateLimit, async (req, res) => {
  try {
    const { repoUrl, geminiApiKey, options = {} } = req.body || {};
    const parsed = parseGitHubRepo(repoUrl);
    if (!parsed) {
      return res.status(400).json({
        error: 'Geçerli bir GitHub repo adresi girin (örn: owner/repo veya https://github.com/owner/repo).',
      });
    }

    const { owner, repo } = parsed;
    const normalizedOptions = {
      badges: options.badges !== false,
      toc: options.toc !== false,
      folderTree: options.folderTree !== false,
      installSteps: options.installSteps !== false,
      contributing: options.contributing !== false,
      license: options.license !== false,
      language: options.language === 'tr' ? 'tr' : 'en',
    };

    const [meta, languages] = await Promise.all([
      fetchJson(`https://api.github.com/repos/${owner}/${repo}`),
      fetchJson(`https://api.github.com/repos/${owner}/${repo}/languages`).catch(() => ({})),
    ]);

    const defaultBranch = meta.default_branch || 'main';
    const treeData = await fetchJson(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`
    ).catch(() => ({ tree: [] }));

    const treeItems = Array.isArray(treeData.tree) ? treeData.tree : [];
    const manifestNames = [
      ['packageJson', 'package.json'],
      ['requirementsTxt', 'requirements.txt'],
      ['pyprojectToml', 'pyproject.toml'],
      ['goMod', 'go.mod'],
      ['cargoToml', 'Cargo.toml'],
      ['envExample', '.env.example'],
    ];

    const manifests = {};
    await Promise.all(
      manifestNames.map(async ([key, filePath]) => {
        if (treeItems.some((item) => item.path === filePath)) {
          manifests[key] = await fetchRawFile(owner, repo, defaultBranch, filePath);
        }
      })
    );

    const details = detectProjectDetails(meta, languages, treeItems, manifests);
    const folderTree = buildFolderTree(treeItems);
    const context = { meta, languages, details, folderTree, manifests };

    const activeKey = String(geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
    let markdown = '';
    let mode = 'analyzer';
    let warning = null;

    if (activeKey) {
      try {
        markdown = await generateWithGemini(activeKey, context, normalizedOptions);
        mode = 'gemini';
      } catch {
        markdown = generateStaticReadme(context, normalizedOptions);
        warning = 'Gemini API yanıt vermediği için akıllı statik analiz moduna geçildi.';
      }
    } else {
      markdown = generateStaticReadme(context, normalizedOptions);
    }

    res.json({
      markdown,
      mode,
      warning,
      repoInfo: {
        fullName: meta.full_name,
        description: meta.description,
        stars: meta.stargazers_count,
        forks: meta.forks_count,
        language: meta.language,
        defaultBranch,
        stack: details.stack,
        htmlUrl: meta.html_url,
      },
    });
  } catch (err) {
    const status = err.status === 404 ? 404 : err.status === 403 ? 429 : 500;
    const message =
      status === 404
        ? 'Repository bulunamadı. Public bir GitHub reposu olduğundan emin olun.'
        : status === 429
          ? 'GitHub API istek limiti aşıldı. Biraz sonra tekrar deneyin.'
          : err.message || 'README üretilirken bir hata oluştu.';
    res.status(status).json({ error: message });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`ReadmeForge running at http://localhost:${port}`);
});
