const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 3456;
const ROOT = __dirname;
const CONFIG_PATH = path.join(ROOT, 'room-config.json');
const FALLBACK_PATH = path.join(ROOT, 'room-config-fallback.js');
const SNAPSHOTS_PATH = path.join(ROOT, 'snapshots.json');
const SNAPSHOTS_FALLBACK_PATH = path.join(ROOT, 'snapshots-fallback.js');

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

  req.on('data', (chunk) => {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      onParsed(parsed);
    } catch (e) {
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
    const jsonStr = JSON.stringify(parsed, null, 2);
    fs.writeFile(CONFIG_PATH, jsonStr + '\n', 'utf8', (err) => {
      if (err) {
        sendJson(res, 500, { ok: false, error: 'Failed to write room-config.json' });
        return;
      }
      fs.writeFile(FALLBACK_PATH, 'window.__ROOM_CONFIG__ = ' + jsonStr + ';\n', 'utf8', () => {
        sendJson(res, 200, { ok: true });
      });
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
    const jsonStr = JSON.stringify(parsed, null, 2);
    fs.writeFile(SNAPSHOTS_PATH, jsonStr + '\n', 'utf8', (err) => {
      if (err) {
        sendJson(res, 500, { ok: false, error: 'Failed to write snapshots.json' });
        return;
      }
      fs.writeFile(SNAPSHOTS_FALLBACK_PATH, 'window.__ROOM_SNAPSHOTS__ = ' + jsonStr + ';\n', 'utf8', () => {
        sendJson(res, 200, { ok: true, count: parsed.length });
      });
    });
  });
}

function handleStatic(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(ROOT, '.' + cleanPath);
  if (!resolved.startsWith(ROOT + path.sep) && resolved !== ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(resolved).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${HOST}:${PORT}`);
  const reqPath = decodeURIComponent(urlObj.pathname);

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
    handleStatic(reqPath, res);
    return;
  }
  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log(`Counseling Room Studio running at ${url}`);
  console.log(`Config file: ${CONFIG_PATH}`);
  if (process.argv.includes('--open')) {
    exec(`start "" "${url}"`);
  }
});
