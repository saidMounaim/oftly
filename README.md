<div align="center">

# Oftly

**Turn an HTML newsletter into a reusable Outlook template.**

[![Node.js](https://img.shields.io/badge/Node.js-24-005c53?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-18332f?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
![Output](https://img.shields.io/badge/Outlook-.oft-fa682d?style=flat-square)

[Quick start](#quick-start) · [Image handling](#image-handling) · [API](#api) · [Deployment](#deployment)

</div>

## Quick start

With Git and Node.js 24 installed, run the following commands.

```sh
git clone https://github.com/saidMounaim/html-to-oft.git
cd html-to-oft
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000), upload a file or paste your HTML, and optionally enter a subject. Click **Convert to .oft** to download the template.

| Input | Download |
| --- | --- |
| Upload `newsletter.html` | `newsletter.oft` |
| Paste HTML | `template.oft` |

Open the downloaded file in a version of Outlook that supports OFT templates. Check the layout, links, and images before sending.

## Image handling

Oftly downloads each distinct absolute HTTP or HTTPS image URL once per conversion. It embeds the image as an inline attachment and updates the HTML to reference it with a `cid:` URL.

- Use absolute image URLs such as `https://example.com/logo.png`. Relative paths like `./logo.png` are left unchanged.
- If a download fails, the original URL stays in the template. Outlook may block that image.

> [!NOTE]
> Conversion happens in memory on the Node.js server. When you run Oftly locally, your HTML stays on your computer, but image hosts still receive download requests. When you use a hosted instance, your HTML goes to that server.

## API

Both endpoints return the generated template as a binary download. The subject is optional.

| POST endpoint | Request format | Fields |
| --- | --- | --- |
| `/convert-file` | `multipart/form-data` | `htmlFile` (file), `subject` (text) |
| `/convert-text` | `application/json` | `html` (string), `subject` (string) |

Generate a template from the command line while the server is running.

```sh
curl --fail --show-error --silent http://localhost:3000/convert-text \
  -H 'Content-Type: application/json' \
  -d '{"subject":"Team update","html":"<h1>Team update</h1><p>Welcome to the weekly roundup.</p>"}' \
  -o update.oft
```

## Deployment

Use a Node.js web service that can run [server.js](server.js). The same Express process serves the interface and handles conversions.

| Setting | Value |
| --- | --- |
| Install | `npm ci` |
| Start | `npm start` |
| Port | `PORT` environment variable, defaults to `3000` |

> [!WARNING]
> Keep access limited to trusted users. The server fetches image URLs supplied in HTML and buffers uploads in memory. Before opening it to the public, restrict outbound requests and redirects, cap upload and image sizes, and add rate limits.
