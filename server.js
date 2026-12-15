const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api/', rateLimit({ windowMs: 60 * 1000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return cb(new Error('Upload JPG, PNG, or WEBP images only.'));
    cb(null, true);
  }
});

app.get('/api/health', (_req, res) => res.json({
  ok: true,
  providers: {
    googleVision: Boolean(process.env.GOOGLE_VISION_API_KEY),
    serpApi: Boolean(process.env.SERPAPI_API_KEY)
  }
}));

async function visionSearch(buffer) {
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (!key) return { configured: false, error: 'Google Vision key is not configured.' };
  const body = { requests: [{ image: { content: buffer.toString('base64') }, features: [{ type: 'WEB_DETECTION', maxResults: 25 }] }] };
  const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `Google Vision error ${response.status}`);
  const web = data.responses?.[0]?.webDetection || {};
  const simplify = (items = []) => items.map(x => ({ title: x.pageTitle || x.url || '', url: x.url || '', score: x.score }));
  return {
    configured: true,
    pages: simplify(web.pagesWithMatchingImages),
    fullMatches: simplify(web.fullMatchingImages),
    partialMatches: simplify(web.partialMatchingImages),
    visuallySimilar: simplify(web.visuallySimilarImages),
    entities: (web.webEntities || []).map(x => ({ description: x.description, score: x.score })).filter(x => x.description)
  };
}

async function serpSearch(buffer) {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) return { configured: false, error: 'SerpApi key is not configured.' };
  const image = await sharp(buffer).rotate().jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  if (image.length > 500 * 1024) throw new Error('Image is too large after compression for SerpApi. Try a smaller image.');
  const form = new URLSearchParams({ image: `data:image/jpeg;base64,${image.toString('base64')}`, api_key: key });
  const uploadResponse = await fetch('https://serpapi.com/google_lens', { method: 'POST', body: form });
  const uploaded = await uploadResponse.json();
  if (!uploadResponse.ok || uploaded.error) throw new Error(uploaded.error || `SerpApi upload error ${uploadResponse.status}`);
  let result;
  if (uploaded.search_metadata?.id) {
    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.set('engine', 'google_lens');
    url.searchParams.set('search_id', uploaded.search_metadata.id);
    url.searchParams.set('api_key', key);
    const searchResponse = await fetch(url);
    result = await searchResponse.json();
    if (!searchResponse.ok || result.error) throw new Error(result.error || `SerpApi search error ${searchResponse.status}`);
  } else {
    result = uploaded;
  }
  const mapItems = items => (items || []).map(x => ({ title: x.title || x.source || '', link: x.link || x.url || '', source: x.source || '', thumbnail: x.thumbnail || '' }));
  return {
    configured: true,
    visualMatches: mapItems(result.visual_matches),
    exactMatches: mapItems(result.exact_matches),
    relatedContent: mapItems(result.related_content)
  };
}

app.post('/api/search', upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please upload an image.' });
  const [vision, serp] = await Promise.allSettled([visionSearch(req.file.buffer), serpSearch(req.file.buffer)]);
  const output = {
    googleVision: vision.status === 'fulfilled' ? vision.value : { configured: true, error: vision.reason.message },
    serpApi: serp.status === 'fulfilled' ? serp.value : { configured: true, error: serp.reason.message }
  };
  if (!output.googleVision.configured && !output.serpApi.configured) return res.status(503).json({ error: 'No search provider is configured.', results: output });
  res.json({ results: output });
});

app.use((err, _req, res, _next) => {
  const status = err instanceof multer.MulterError ? 400 : 500;
  res.status(status).json({ error: err.message || 'Unexpected server error.' });
});

app.listen(PORT, () => console.log(`TracePic running on port ${PORT}`));
