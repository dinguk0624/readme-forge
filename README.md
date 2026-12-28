# ReadmeForge

![CI](https://github.com/dinguk0624/readme-forge/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/github/license/dinguk0624/readme-forge?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square)

**ReadmeForge**, herhangi bir public GitHub reposunu analiz ederek saniyeler içinde temiz, tutarlı ve yayına hazır `README.md` dosyaları üreten bir web uygulamasıdır.

---

## Özellikler

- **Sıfır API Key ile Akıllı Analiz:** GitHub REST API üzerinden repo bilgilerini, dilleri, klasör ağacını ve manifest dosyalarını (`package.json`, `requirements.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `.env.example`) okuyarak teknoloji yığınını, kurulum komutlarını ve ortam değişkenlerini otomatik çıkarır.
- **İsteğe Bağlı Gemini AI Modu:** Kendi Gemini API anahtarınızı girdiğinizde daha kapsamlı dokümantasyon üretir; hata veya limit durumunda otomatik olarak yerel analiz moduna düşer.
- **Çift Panelli Editör & Canlı Önizleme:** Üretilen Markdown’ı anında düzenleyin, GitHub görünümünde önizleyin, tek tıkla kopyalayın veya `README.md` olarak indirin.
- **Türkçe & İngilizce Destek:** Rozetler, içindekiler, klasör ağacı, kurulum, katkı rehberi ve lisans bölümlerini tek tıkla açıp kapatabilirsiniz.

## Güvenlik Tasarımı

ReadmeForge, açık kaynak güvenlik standartlarına göre tasarlanmıştır ([SECURITY.md](SECURITY.md)):

- **XSS Koruması:** Canlı Markdown önizlemesinde üretilen tüm HTML, `DOMPurify` ile temizlenir.
- **HTTP Güvenlik Başlıkları:** `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` ve `Permissions-Policy` uygulanır.
- **SSRF & Girdi Doğrulama:** Yalnızca geçerli GitHub `owner/repo` formatı kabul edilir; tüm dış isteklerde zaman aşımı (`AbortSignal.timeout`) bulunur.
- **Rate Limiting:** `/api/generate` uç noktası IP bazlı hız sınırlandırması ve `100kb` gövde limiti uygular.
- **Sıfır Anahtar Saklama:** Girilen Gemini API anahtarı hiçbir zaman loglanmaz veya sunucuda saklanmaz.

## Proje Yapısı

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── workflows/ci.yml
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

## Kurulum ve Çalıştırma

```bash
git clone https://github.com/dinguk0624/readme-forge.git
cd readme-forge
npm install
npm run build
npm start
```

Uygulama varsayılan olarak `http://localhost:8080` adresinde başlar. Geliştirme modu için:

```bash
npm run dev
```

## API Uç Noktaları

| Metot | Yol | Açıklama |
| --- | --- | --- |
| `GET` | `/api/health` | Sunucu sağlık kontrolü |
| `POST` | `/api/generate` | GitHub reposunu analiz eder ve `README.md` üretir |

## Katkıda Bulunma

Katkılarınız için [CONTRIBUTING.md](CONTRIBUTING.md) dosyasını inceleyebilirsiniz.

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
