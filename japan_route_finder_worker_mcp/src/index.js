import { handleMcpRequest } from './mcp.js';
import { DATA } from './data.js';
import { HTML } from './html.js';
import { buildTransitEngine } from './dijkstra.js';

let engine = null;
function getEngine() {
  if (!engine) engine = buildTransitEngine(DATA);
  return engine;
}

const REGION_NAMES = ['kanto', 'hokkaido', 'tohoku', 'chubu', 'kansai', 'chugoku', 'shikoku', 'kyushu_okinawa'];
const TYPE_NAMES = ['rail', 'airport', 'port'];
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/mcp') {
      return handleMcpRequest(request, DATA, getEngine(), CORS_HEADERS);
    }

    if (path === '/' || path === '/index.html') {
      return new Response(HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }

    const { stationLines, resolveStation, runDijkstra } = getEngine();

    if (path === '/api/health') {
      return json({
        ok: true,
        stationsAndHubs: DATA.S.length,
        linesAndRoutes: DATA.L.length,
        walkTransfers: DATA.W.length,
        endpoints: [
          'GET /api/health',
          'GET /api/stations?q=札幌&limit=20',
          'GET /api/lines?op=Air',
          'GET /api/route?from=東京&to=札幌&mode=all&shinkansen=1&air=1&ferry=1&bus=1&walk=1',
          'POST /api/route',
        ],
      });
    }

    if (path === '/api/stations') {
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
      const results = [];
      for (let i = 0; i < DATA.S.length; i++) {
        const [name, reading, lat, lon, reg, typ] = DATA.S[i];
        if (!q || name.toLowerCase().includes(q) || reading.includes(q)) {
          results.push({
            id: i, name, reading, lat, lon,
            region: REGION_NAMES[reg],
            type: TYPE_NAMES[typ] || 'rail',
            lines: (stationLines[i] || []).map(li => DATA.L[li][0]),
          });
          if (results.length >= limit) break;
        }
      }
      return json({ count: results.length, stations: results });
    }

    if (path === '/api/lines') {
      const opFilter = (url.searchParams.get('op') || '').trim().toLowerCase();
      const results = [];
      DATA.L.forEach((l, idx) => {
        const op = DATA.O[l[1]];
        if (!opFilter || op[0].toLowerCase() === opFilter || op[1].toLowerCase().includes(opFilter)) {
          results.push({ id: idx, name: l[0], operator: op[1], operatorCode: op[0], color: l[2], stationCount: l[3].length });
        }
      });
      return json({ count: results.length, lines: results });
    }

    if (path === '/api/route') {
      let params = {};
      if (request.method === 'POST') {
        try { params = await request.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }
      } else {
        const flag = (k) => url.searchParams.get(k) !== '0' && url.searchParams.get(k) !== 'false';
        params = {
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to'),
          mode: url.searchParams.get('mode') || 'all',
          shinkansen: flag('shinkansen'),
          air: flag('air'),
          ferry: flag('ferry'),
          bus: flag('bus'),
          walk: flag('walk'),
          blocked: (url.searchParams.get('blocked') || '').split(',').map(s => s.trim()).filter(Boolean),
        };
      }

      const fromIdx = resolveStation(params.from);
      const toIdx = resolveStation(params.to);
      if (fromIdx === null || toIdx === null) {
        return json({ error: 'Station/Hub not found', fromResolved: fromIdx !== null ? DATA.S[fromIdx][0] : null, toResolved: toIdx !== null ? DATA.S[toIdx][0] : null }, 404);
      }
      if (fromIdx === toIdx) return json({ error: 'Origin and destination must be different' }, 400);

      const blockedNames = new Set(Array.isArray(params.blocked) ? params.blocked : []);
      const blockedSet = new Set();
      DATA.L.forEach((l, idx) => { if (blockedNames.has(l[0]) || blockedNames.has(String(idx))) blockedSet.add(idx); });

      const opts = {
        shinkansen: params.shinkansen !== false,
        air: params.air !== false,
        ferry: params.ferry !== false,
        bus: params.bus !== false,
        walk: params.walk !== false,
        blocked: blockedSet,
      };

      const mode = String(params.mode || 'all').toLowerCase();
      const validModes = ['time', 'fare', 'distance', 'transfers'];
      if (mode === 'all') {
        const routes = {};
        for (const m of validModes) routes[m] = runDijkstra(fromIdx, toIdx, m, opts);
        return json({ from: { id: fromIdx, name: DATA.S[fromIdx][0] }, to: { id: toIdx, name: DATA.S[toIdx][0] }, options: { shinkansen: opts.shinkansen, air: opts.air, ferry: opts.ferry, bus: opts.bus, walk: opts.walk }, routes });
      }
      if (!validModes.includes(mode)) return json({ error: `Invalid mode. Use one of: all, ${validModes.join(', ')}` }, 400);
      const route = runDijkstra(fromIdx, toIdx, mode, opts);
      if (!route) return json({ error: 'No route found' }, 404);
      return json({ from: { id: fromIdx, name: DATA.S[fromIdx][0] }, to: { id: toIdx, name: DATA.S[toIdx][0] }, route });
    }

    return json({ error: 'Not Found' }, 404);
  },
};
