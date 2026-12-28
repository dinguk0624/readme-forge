import React, { useMemo, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  GitFork,
  KeyRound,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';

interface RepoInfo {
  fullName: string;
  description: string | null;
  stars: number;
  forks: number;
  language: string | null;
  defaultBranch: string;
  stack: string[];
  htmlUrl: string;
}

interface GeneratorOptions {
  language: 'tr' | 'en';
  badges: boolean;
  toc: boolean;
  folderTree: boolean;
  installSteps: boolean;
  contributing: boolean;
  license: boolean;
}

const EXAMPLE_REPOS = [
  'expressjs/express',
  'vitejs/vite',
  'tiangolo/fastapi',
];

export default function App() {
  const [repoUrl, setRepoUrl] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [options, setOptions] = useState<GeneratorOptions>({
    language: 'tr',
    badges: true,
    toc: true,
    folderTree: true,
    installSteps: true,
    contributing: true,
    license: true,
  });

  const [markdown, setMarkdown] = useState('');
  const [repoInfo, setRepoInfo] = useState<RepoInfo | null>(null);
  const [mode, setMode] = useState<'analyzer' | 'gemini' | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const previewHtml = useMemo(() => {
    if (!markdown) return '';
    const rawHtml = marked.parse(markdown, { async: false }) as string;
    return DOMPurify.sanitize(rawHtml);
  }, [markdown]);

  async function handleGenerate(targetRepo?: string) {
    const query = (targetRepo ?? repoUrl).trim();
    if (!query) {
      setError('Lütfen bir GitHub repo URL’si veya owner/repo girin.');
      return;
    }

    setLoading(true);
    setError(null);
    setWarning(null);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: query,
          geminiApiKey: geminiApiKey.trim() || undefined,
          options,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'README oluşturulamadı.');
      }
      setMarkdown(data.markdown);
      setRepoInfo(data.repoInfo);
      setMode(data.mode);
      setWarning(data.warning || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beklenmeyen bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'README.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleOption(key: keyof Omit<GeneratorOptions, 'language'>) {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <BookOpen size={18} />
          </div>
          <div>
            <h1>ReadmeForge</h1>
            <p>GitHub repoları için saniyeler içinde profesyonel README.md üret</p>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className={`btn-ghost ${showOptions ? 'active' : ''}`}
            onClick={() => setShowOptions((v) => !v)}
          >
            <SlidersHorizontal size={15} />
            Ayarlar
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={handleCopy}
            disabled={!markdown}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Kopyalandı' : 'Kopyala'}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handleDownload}
            disabled={!markdown}
          >
            <Download size={15} />
            README.md İndir
          </button>
        </div>
      </header>

      <section className="control-panel">
        <form
          className="search-row"
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerate();
          }}
        >
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/owner/repo veya owner/repo"
            aria-label="GitHub repository URL"
          />
          <button type="submit" className="btn-generate" disabled={loading}>
            {loading ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
            {loading ? 'Analiz Ediliyor...' : 'README Üret'}
          </button>
        </form>

        <div className="examples-row">
          <span>Örnekler:</span>
          {EXAMPLE_REPOS.map((sample) => (
            <button
              key={sample}
              type="button"
              className="chip"
              onClick={() => {
                setRepoUrl(sample);
                handleGenerate(sample);
              }}
            >
              {sample}
            </button>
          ))}
        </div>

        {showOptions && (
          <div className="options-drawer">
            <div className="option-group">
              <label className="group-label">README Dili</label>
              <div className="segmented">
                <button
                  type="button"
                  className={options.language === 'tr' ? 'active' : ''}
                  onClick={() => setOptions((p) => ({ ...p, language: 'tr' }))}
                >
                  Türkçe
                </button>
                <button
                  type="button"
                  className={options.language === 'en' ? 'active' : ''}
                  onClick={() => setOptions((p) => ({ ...p, language: 'en' }))}
                >
                  English
                </button>
              </div>
            </div>

            <div className="option-group">
              <label className="group-label">Bölümler</label>
              <div className="toggle-list">
                {(
                  [
                    ['badges', 'Rozetler'],
                    ['toc', 'İçindekiler'],
                    ['folderTree', 'Klasör Ağacı'],
                    ['installSteps', 'Kurulum'],
                    ['contributing', 'Katkıda Bulunma'],
                    ['license', 'Lisans'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="toggle-item">
                    <input
                      type="checkbox"
                      checked={options[key]}
                      onChange={() => toggleOption(key)}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="option-group api-key-group">
              <label className="group-label" htmlFor="gemini-key">
                <KeyRound size={13} /> İsteğe Bağlı Gemini API Key (Boş bırakılırsa yerel akıllı analiz kullanılır)
              </label>
              <input
                id="gemini-key"
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIza..."
              />
            </div>
          </div>
        )}

        {error && (
          <div className="banner banner-error" role="alert">
            {error}
          </div>
        )}
        {warning && (
          <div className="banner banner-warn" role="status">
            {warning}
          </div>
        )}

        {repoInfo && (
          <div className="repo-bar">
            <a href={repoInfo.htmlUrl} target="_blank" rel="noreferrer" className="repo-link">
              {repoInfo.fullName}
              <ExternalLink size={13} />
            </a>
            <span className="meta-pill">
              <Star size={13} /> {repoInfo.stars.toLocaleString()}
            </span>
            <span className="meta-pill">
              <GitFork size={13} /> {repoInfo.forks.toLocaleString()}
            </span>
            {mode && (
              <span className={`mode-pill ${mode}`}>
                {mode === 'gemini' ? 'Gemini AI Modu' : 'Akıllı Analiz Modu'}
              </span>
            )}
            <div className="stack-pills">
              {repoInfo.stack.slice(0, 6).map((item) => (
                <span key={item} className="stack-pill">
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <main className="workspace">
        <div className="pane">
          <div className="pane-header">Markdown Editör</div>
          <textarea
            className="editor"
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder="Yukarıdan bir GitHub reposu seçip 'README Üret' butonuna tıklayın..."
            spellCheck={false}
          />
        </div>
        <div className="pane">
          <div className="pane-header">Canlı Önizleme</div>
          {markdown ? (
            <article
              className="markdown-preview"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : (
            <div className="empty-preview">
              <BookOpen size={34} />
              <p>Oluşturulan README burada canlı olarak önizlenir.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
