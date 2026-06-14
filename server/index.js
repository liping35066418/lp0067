const http = require('http');
const fs = require('fs');
const path = require('path');
const { GameEngine } = require('./gameEngine');

const GAME_PORT = 9757;
const UI_PORT = 3757;

const gameSessions = new Map();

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

function sendJSON(res, data, statusCode = 200) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { resolve({}); }
    });
    req.on('error', reject);
  });
}

function handleCORS(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return true;
  }
  return false;
}

function createGameServer() {
  const server = http.createServer(async (req, res) => {
    if (handleCORS(req, res)) return;

    const url = new URL(req.url, `http://localhost:${GAME_PORT}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'POST' && pathname === '/api/game/new') {
        const body = await parseBody(req);
        const { playerName = '勇者' } = body;
        const sessionId = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const engine = new GameEngine(playerName);
        gameSessions.set(sessionId, engine);
        return sendJSON(res, { sessionId, state: engine.getState() });
      }

      if (req.method === 'POST' && pathname === '/api/game/connect') {
        const body = await parseBody(req);
        const { sessionId, runeIds } = body;
        const engine = gameSessions.get(sessionId);
        if (!engine) return sendJSON(res, { error: 'Session not found' }, 404);
        const result = engine.connectRunes(runeIds);
        return sendJSON(res, {
          success: result.success,
          message: result.message,
          effects: result.effects,
          state: engine.getState()
        });
      }

      if (req.method === 'POST' && pathname === '/api/game/end-turn') {
        const body = await parseBody(req);
        const { sessionId } = body;
        const engine = gameSessions.get(sessionId);
        if (!engine) return sendJSON(res, { error: 'Session not found' }, 404);
        const result = engine.endTurn();
        return sendJSON(res, { ...result, state: engine.getState() });
      }

      if (req.method === 'POST' && pathname === '/api/game/restart') {
        const body = await parseBody(req);
        const { sessionId } = body;
        const engine = gameSessions.get(sessionId);
        if (!engine) return sendJSON(res, { error: 'Session not found' }, 404);
        engine.restart();
        return sendJSON(res, { state: engine.getState() });
      }

      if (req.method === 'POST' && pathname === '/api/game/next-level') {
        const body = await parseBody(req);
        const { sessionId } = body;
        const engine = gameSessions.get(sessionId);
        if (!engine) return sendJSON(res, { error: 'Session not found' }, 404);
        const result = engine.nextLevel();
        return sendJSON(res, { ...result, state: engine.getState() });
      }

      if (req.method === 'GET' && pathname.startsWith('/api/game/state/')) {
        const sessionId = pathname.slice('/api/game/state/'.length);
        const engine = gameSessions.get(sessionId);
        if (!engine) return sendJSON(res, { error: 'Session not found' }, 404);
        return sendJSON(res, { state: engine.getState() });
      }

      if (req.method === 'GET' && pathname.startsWith('/api/levels/unlocked/')) {
        const sessionId = pathname.slice('/api/levels/unlocked/'.length);
        const engine = gameSessions.get(sessionId);
        if (!engine) return sendJSON(res, { error: 'Session not found' }, 404);
        return sendJSON(res, { unlockedRunes: engine.getUnlockedRunes() });
      }

      sendJSON(res, { error: 'Not found' }, 404);
    } catch (err) {
      console.error(err);
      sendJSON(res, { error: 'Internal server error' }, 500);
    }
  });

  server.listen(GAME_PORT, () => {
    console.log(`🎮 游戏逻辑服务器运行在: http://localhost:${GAME_PORT}`);
  });
}

function serveStaticFile(req, res) {
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') urlPath = '/index.html';
  
  const publicDir = path.join(__dirname, '../public');
  const filePath = path.join(publicDir, urlPath);
  
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

function createUIServer() {
  const server = http.createServer((req, res) => {
    serveStaticFile(req, res);
  });

  server.listen(UI_PORT, () => {
    console.log(`🌐 游戏界面服务器运行在: http://localhost:${UI_PORT}`);
    console.log(`🚀 在浏览器中打开 http://localhost:${UI_PORT} 开始游戏!`);
  });
}

createGameServer();
createUIServer();
