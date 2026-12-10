const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3456;
const ROOT = __dirname;
const SRC_ROOT = path.resolve(ROOT, 'src');
const CONFIG_PATH = path.join(ROOT, 'room-config.json');
const SNAPSHOTS_PATH = path.join(ROOT, 'snapshots.json');

const STATIC_ROOT_ALLOWLIST = new Set([
  '/index.html',
  '/styles.css',
  '/room-config.json',
  '/snapshots.json'
]);

const ALLOWED_SRC_EXTS = new Set(['.js', '.css', '.svg', '.json', '.png', '.jpg', '.ico']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function writeFileAtomic(targetPath, content, cb) {
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  fs.writeFile(tmpPath, content, 'utf8', (writeErr) => {
    if (writeErr) {
      fs.unlink(tmpPath, () => cb(writeErr));
      return;
    }
    fs.rename(tmpPath, targetPath, (renameErr) => {
      if (renameErr) {
        fs.unlink(tmpPath, () => cb(renameErr));
        return;
      }
      cb(null);
    });
  });
}

function handleGetConfig(res) {
  fs.readFile(CONFIG_PATH, 'utf8', (err, data) => {
    if (err) {
      sendJson(res, 500, { ok: false, error: 'Failed to read room-config.json' });
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

function readJsonBody(req, res, maxBytes, onParsed) {
  const chunks = [];
  let totalBytes = 0;
  let finished = false;

  req.on('data', (chunk) => {
    if (finished) return;
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      finished = true;
      sendJson(res, 413, { ok: false, error: 'Payload too large' });
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('error', () => {
    if (finished) return;
    finished = true;
    if (!res.headersSent) {
      sendJson(res, 400, { ok: false, error: 'Request stream error' });
    }
  });

  req.on('end', () => {
    if (finished) return;
    finished = true;
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      onParsed(parsed);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
    }
  });
}

function handlePostConfig(req, res) {
  readJsonBody(req, res, 2 * 1024 * 1024, (parsed) => {
    if (!parsed || typeof parsed !== 'object' || !parsed.room || !Array.isArray(parsed.presets)) {
      sendJson(res, 400, { ok: false, error: 'Config must include room and presets array' });
      return;
    }
    const jsonStr = JSON.stringify(parsed, null, 2) + '\n';
    writeFileAtomic(CONFIG_PATH, jsonStr, (err) => {
      if (err) {
        sendJson(res, 500, { ok: false, error: 'Failed to write room-config.json' });
        return;
      }
      sendJson(res, 200, { ok: true });
    });
  });
}

function handleGetSnapshots(res) {
  fs.readFile(SNAPSHOTS_PATH, 'utf8', (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        sendJson(res, 200, []);
        return;
      }
      sendJson(res, 500, { ok: false, error: 'Failed to read snapshots.json' });
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(data || '[]');
  });
}

function handlePostSnapshots(req, res) {
  readJsonBody(req, res, 5 * 1024 * 1024, (parsed) => {
    if (!Array.isArray(parsed)) {
      sendJson(res, 400, { ok: false, error: 'Snapshots payload must be an array' });
      return;
    }
    const jsonStr = JSON.stringify(parsed, null, 2) + '\n';
    writeFileAtomic(SNAPSHOTS_PATH, jsonStr, (err) => {
      if (err) {
        sendJson(res, 500, { ok: false, error: 'Failed to write snapshots.json' });
        return;
      }
      sendJson(res, 200, { ok: true, count: parsed.length });
    });
  });
}

function handleStatic(reqPath, method, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(ROOT, '.' + cleanPath);
  if (!resolved.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  const isAllowedRoot = STATIC_ROOT_ALLOWLIST.has(cleanPath);
  const isAllowedSrc = resolved.startsWith(SRC_ROOT + path.sep) && ALLOWED_SRC_EXTS.has(ext);
  if (!isAllowedRoot && !isAllowedSrc) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  fs.stat(resolved, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': 'no-store'
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(resolved).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  let reqPath;
  try {
    const urlObj = new URL(req.url, `http://${HOST}:${PORT}`);
    reqPath = decodeURIComponent(urlObj.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (reqPath === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, mode: 'local' });
    return;
  }
  if (reqPath === '/api/config' && req.method === 'GET') {
    handleGetConfig(res);
    return;
  }
  if (reqPath === '/api/config' && req.method === 'POST') {
    handlePostConfig(req, res);
    return;
  }
  if (reqPath === '/api/snapshots' && req.method === 'GET') {
    handleGetSnapshots(res);
    return;
  }
  if (reqPath === '/api/snapshots' && req.method === 'POST') {
    handlePostSnapshots(req, res);
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    handleStatic(reqPath, req.method, res);
    return;
  }
  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === '0.0.0.0' ? '127.0.0.1' : HOST;
  const url = `http://${displayHost}:${PORT}`;
  console.log(`Counseling Room Studio running at ${url}`);
  console.log(`Config file: ${CONFIG_PATH}`);
  if (process.argv.includes('--open')) {
    const cmd = process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
    exec(cmd);
  }
});
