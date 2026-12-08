# Spring Master - دليل Spring و Spring Boot

[![CI](https://github.com/youssef50505/Spring/actions/workflows/ci.yml/badge.svg)](https://github.com/youssef50505/Spring/actions/workflows/ci.yml)

دليل عربي بالعامية المصرية لـ Spring و Spring Boot، في صفحة HTML واحدة من المبدأ لحد ما تبني REST API وتأمّنه وتختبره.

## الأقسام

إيه هو Spring Framework · عيلة Spring Modules · عبقرية Spring Boot · Maven · ملفات الإعدادات ·
حياة الـ Beans وإدارتها · تطوير الـ REST APIs · التعامل مع البيانات · Spring Security · Testing ·
مواضيع متقدمة · عادات المبرمج الشاطر

## الملفات

- `index.html` - الدليل كامل، بتصميم RTL وتلوين كود بـ Prism.
- `Screenshot 2026-03-29 150752.png` - سكرين شوت من الصفحة.
- `.hintrc` - إعداد أداة webhint اللي استخدمت وقت البناء.

## لقطات الشاشة (Screenshots)

<img src="docs/screenshots/home.png" alt="الصفحة الرئيسية للمرجع: العنوان، وبطاقات المحتوى، وفهرس الأقسام على اليمين" width="860">

*على الديسكتوب بعرض 1350 بكسل: العنوان وبطاقات المحتوى الأربع، وفهرس الأقسام كامل على اليمين.*

<img src="docs/screenshots/mobile.png" alt="نفس الصفحة على موبايل بعرض 390 بكسل: زر الفهرس أعلى الصفحة، وبطاقات الإحصاءات في شبكة 2x2" width="300">

*على الموبايل بعرض 390 بكسل: زر الفهرس في أعلى الصفحة مش فوق الكلام، وبطاقات الإحصاءات 2x2.*

## التشغيل

افتح `index.html` في المتصفح.

مترخّص MIT، © 2026 Youssef Hassan. شوف `LICENSE`.

## Production build and deploy

Everything below was run on this commit.

```bash
# no install step: the project has no dependencies and ships no lockfile
npm run lint      # syntax check every script
npm run build     # publish gates, then dist/
npm test          # 7 checks against the build and the running server
PORT=8080 npm start
```

`npm run build` refuses to publish a page that uses a pictographic character, loads anything from a third party, or points at a file that is not in the tree. It strips HTML comments, stamps the commit into a `build` meta tag and prints the before/after size of every file. It writes `dist/`.

The server reads two variables, listed by name in `.env.example`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | port to listen on |
| `HOST` | `0.0.0.0` | interface to bind; `127.0.0.1` on a laptop |

Run proof:

```bash
curl -fsS http://localhost:8080/healthz        # {"status":"ok","version":"1.1.0",...}
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8080/   # 200
```

`/healthz` is what a load balancer or a container health check should watch. Every response carries `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and a strict Content-Security-Policy. Text is gzipped, pages are revalidated by ETag, and a path that climbs out of `dist/` is refused.

Container (base image pinned by tag):

```bash
docker build -t Spring:1.1.0 .
docker run --rm -p 8080:8080 Spring:1.1.0
curl -fsS http://localhost:8080/healthz
```

Any static host also works: publish `dist/`.

## قواعد الواجهة

- مفيش إيموجي في الواجهة خالص. الأيقونات كلها SVG inline بـ `aria-hidden="true"`، فمش محتاجة خط ولا بتتأثر بحجم الخط.

## Changelog

### 1.1.0

- Added a production build (`npm run build`) with three publish gates, a `dist/` artifact, a commit stamp and a size report.
- Added a zero-dependency server with `PORT`/`HOST`, gzip, ETag, security headers and `/healthz`, a multi-stage `Dockerfile` with a `HEALTHCHECK`, `.env.example`, and a CI workflow that builds, tests, serves the build and builds the image on Node 20 and 22.
- Added seven tests: the build output and the running server.
- Removed every pictographic character from the interface.
- Replaced the Google Fonts links and the six cdnjs files Prism needs with local copies under assets/, so the page loads nothing from a third party.
