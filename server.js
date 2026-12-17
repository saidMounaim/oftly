import express from "express";
import multer from "multer";
import { Email, Attachment } from "@tutao/oxmsg";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(express.static(path.join(__dirname, "public")));
app.use(express.json({ limit: "10mb" }));

// oxmsg reads Node's global `navigator.language` directly (ignoring any
// `locale` passed to the Email constructor). Node's navigator.language uses
// hyphens (e.g. "en-US"), but oxmsg's lookup table only has underscore keys
// (e.g. "en_US"), so it throws "unkown locale en-US". Override the global to
// a value oxmsg recognizes.
Object.defineProperty(globalThis, "navigator", {
  value: { language: "en_US" },
  configurable: true,
});

const EXTENSION_BY_MIME = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/bmp": ".bmp",
  "image/svg+xml": ".svg",
};

// Outlook renders inline images from CID attachments unconditionally, but
// treats <img src="http(s)://..."> as "external content" and blocks it by
// default — that's why remote images don't show up. Download each remote
// image once, embed it as a hidden attachment, and rewrite the src to
// "cid:<id>" so Outlook displays it without needing user approval.
async function embedRemoteImages(html) {
  const urls = new Set();
  const imgSrcPattern = /<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/gi;
  let match;
  while ((match = imgSrcPattern.exec(html))) urls.add(match[1]);

  let outputHtml = html;
  const attachments = [];
  let index = 0;

  for (const url of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());

      const contentType = (response.headers.get("content-type") || "").split(";")[0].trim();
      const extFromUrl = path.extname(new URL(url).pathname);
      const ext = EXTENSION_BY_MIME[contentType] || (extFromUrl.match(/^\.\w+$/) ? extFromUrl : ".png");

      const contentId = `image${index++}@html2oft`;
      attachments.push(new Attachment(buffer, `image${index}${ext}`, contentId));
      outputHtml = outputHtml.split(url).join(`cid:${contentId}`);
    } catch (err) {
      console.error(`Could not embed image ${url}: ${err.message}`);
    }
  }

  return { html: outputHtml, attachments };
}

async function buildOft(htmlBody, subject) {
  const { html, attachments } = await embedRemoteImages(htmlBody);

  // oxmsg's Email is a fluent builder — its constructor takes (draft, readReceipt)
  // booleans, not an options object. Configuration goes through chained methods.
  // draft must stay false: when true, oxmsg discards the real HTML body and
  // stores an RTF-escaped text version instead (raw tags show up as text).
  const email = new Email(false)
    .subject(subject && subject.trim() ? subject.trim() : "")
    .bodyHtml(html);
  attachments.forEach((attachment) => email.attach(attachment));

  const bytes = email.msg();
  return Buffer.from(bytes);
}

// Convert from an uploaded .html file
app.post("/convert-file", upload.single("htmlFile"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).send("No file uploaded.");
    const html = req.file.buffer.toString("utf-8");
    const oftBuffer = await buildOft(html, req.body.subject);

    const outName = path.parse(req.file.originalname).name + ".oft";
    res.setHeader("Content-Disposition", `attachment; filename="${outName}"`);
    res.setHeader("Content-Type", "application/octet-stream");
    res.send(oftBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).send("Conversion failed: " + err.message);
  }
});

// Convert from pasted HTML text
app.post("/convert-text", async (req, res) => {
  try {
    const { html, subject } = req.body;
    if (!html || !html.trim()) return res.status(400).send("No HTML provided.");
    const oftBuffer = await buildOft(html, subject);

    res.setHeader("Content-Disposition", `attachment; filename="template.oft"`);
    res.setHeader("Content-Type", "application/octet-stream");
    res.send(oftBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).send("Conversion failed: " + err.message);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  HTML → OFT converter running.\n  Open http://localhost:${PORT} in your browser.\n`);
});
