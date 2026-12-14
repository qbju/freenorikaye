export const MCP_TOOLS = [
  {
    name: 'search_route',
    description: 'Search optimal routes across Japan (rail, Shinkansen, domestic flights, ferries, buses, and nearby walking transfers) using Dijkstra algorithm.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Origin station, airport, or port name (e.g. 東京, 新宿, 御茶ノ水, 羽田空港)' },
        to: { type: 'string', description: 'Destination station, airport, or port name (e.g. 札幌, 館山, 新御茶ノ水, 那覇空港)' },
        mode: {
          type: 'string',
          enum: ['all', 'time', 'fare', 'distance', 'transfers'],
          description: 'Optimization mode: all (compare all 4), time (fastest), fare (cheapest), distance (shortest), transfers (fewest transfers)',
          default: 'all'
        },
        shinkansen: { type: 'boolean', description: 'Allow Shinkansen (default true)', default: true },
        air: { type: 'boolean', description: 'Allow domestic flights (default true)', default: true },
        ferry: { type: 'boolean', description: 'Allow ferries (default true)', default: true },
        bus: { type: 'boolean', description: 'Allow highway/airport/port buses (default true)', default: true },
        walk: { type: 'boolean', description: 'Allow nearby walking transfers within 480m (default true)', default: true },
        blocked: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of line names to exclude/detour around'
        }
      },
      required: ['from', 'to']
    }
  },
  {
    name: 'search_stations',
    description: 'Search stations, airports, and ferry ports in Japan by kanji name or hiragana reading.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keyword in Japanese or hiragana (e.g. 仙台, おちゃのみず, 空港)' },
        limit: { type: 'integer', description: 'Maximum number of results (1-50, default 15)', default: 15 }
      },
      required: ['query']
    }
  },
  {
    name: 'list_lines',
    description: 'List railway lines, Shinkansen, flight routes, ferry routes, and bus routes with optional operator filter.',
    inputSchema: {
      type: 'object',
      properties: {
        operator: { type: 'string', description: 'Optional operator code or name filter (e.g. JR, Shinkansen, Metro, Air, Ferry, Bus)' }
      }
    }
  }
];

const REGION_NAMES = ['kanto', 'hokkaido', 'tohoku', 'chubu', 'kansai', 'chugoku', 'shikoku', 'kyushu_okinawa'];
const TYPE_NAMES = ['rail', 'airport', 'port'];

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

export async function handleMcpRequest(request, DATA, engine, corsHeaders) {
  if (request.method === 'GET') {
    return new Response(JSON.stringify({
      name: 'japan-transit-mcp',
      version: '2.0.0',
      transport: 'streamable-http',
      endpoint: '/mcp',
      tools: MCP_TOOLS.map(t => t.name),
      stationsAndHubs: DATA.S.length,
      linesAndRoutes: DATA.L.length,
    }, null, 2), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify(rpcError(null, -32700, 'Parse error')), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  const { id, method, params = {} } = body;

  // Handle JSON-RPC notifications (no id)
  if (id === undefined || id === null) {
    return new Response(null, { status: 202, headers: corsHeaders });
  }

  if (method === 'initialize') {
    return new Response(JSON.stringify(rpcResult(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'japan-transit-mcp', version: '2.0.0' }
    })), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  if (method === 'ping') {
    return new Response(JSON.stringify(rpcResult(id, {})), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  if (method === 'tools/list') {
    return new Response(JSON.stringify(rpcResult(id, { tools: MCP_TOOLS })), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  if (method === 'tools/call') {
    const toolName = params.name;
    const args = params.arguments || {};
    const { stationLines, resolveStation, runDijkstra } = engine;

    if (toolName === 'search_stations') {
      const q = String(args.query || '').trim().toLowerCase();
      const limit = Math.min(50, Math.max(1, Number(args.limit || 15)));
      const matches = [];
      for (let i = 0; i < DATA.S.length; i++) {
        const [name, reading, lat, lon, reg, typ] = DATA.S[i];
        if (!q || name.toLowerCase().includes(q) || reading.includes(q)) {
          matches.push({
            id: i, name, reading, lat, lon,
            region: REGION_NAMES[reg],
            type: TYPE_NAMES[typ] || 'rail',
            lines: (stationLines[i] || []).map(li => DATA.L[li][0])
          });
          if (matches.length >= limit) break;
        }
      }
      return new Response(JSON.stringify(rpcResult(id, {
        content: [{ type: 'text', text: JSON.stringify({ count: matches.length, stations: matches }, null, 2) }]
      })), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } });
    }

    if (toolName === 'list_lines') {
      const opFilter = String(args.operator || '').trim().toLowerCase();
      const list = [];
      DATA.L.forEach((l, idx) => {
        const op = DATA.O[l[1]];
        if (!opFilter || op[0].toLowerCase() === opFilter || op[1].toLowerCase().includes(opFilter)) {
          list.push({ id: idx, name: l[0], operator: op[1], operatorCode: op[0], stationCount: l[3].length });
        }
      });
      return new Response(JSON.stringify(rpcResult(id, {
        content: [{ type: 'text', text: JSON.stringify({ count: list.length, lines: list }, null, 2) }]
      })), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } });
    }

    if (toolName === 'search_route') {
      const fromIdx = resolveStation(args.from);
      const toIdx = resolveStation(args.to);
      if (fromIdx === null || toIdx === null) {
        return new Response(JSON.stringify(rpcResult(id, {
          isError: true,
          content: [{ type: 'text', text: `Station/Hub not found (from: ${args.from}, to: ${args.to})` }]
        })), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } });
      }
      if (fromIdx === toIdx) {
        return new Response(JSON.stringify(rpcResult(id, {
          isError: true,
          content: [{ type: 'text', text: 'Origin and destination must be different.' }]
        })), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } });
      }

      const blockedNames = new Set(Array.isArray(args.blocked) ? args.blocked : []);
      const blockedSet = new Set();
      DATA.L.forEach((l, idx) => { if (blockedNames.has(l[0]) || blockedNames.has(String(idx))) blockedSet.add(idx); });

      const opts = {
        shinkansen: args.shinkansen !== false,
        air: args.air !== false,
        ferry: args.ferry !== false,
        bus: args.bus !== false,
        walk: args.walk !== false,
        blocked: blockedSet
      };
      const mode = String(args.mode || 'all').toLowerCase();
      const validModes = ['time', 'fare', 'distance', 'transfers'];
      let payload;
      if (mode === 'all') {
        const routes = {};
        for (const m of validModes) routes[m] = runDijkstra(fromIdx, toIdx, m, opts);
        payload = { from: DATA.S[fromIdx][0], to: DATA.S[toIdx][0], options: opts, routes };
      } else if (validModes.includes(mode)) {
        payload = { from: DATA.S[fromIdx][0], to: DATA.S[toIdx][0], route: runDijkstra(fromIdx, toIdx, mode, opts) };
      } else {
        return new Response(JSON.stringify(rpcResult(id, {
          isError: true,
          content: [{ type: 'text', text: `Invalid mode: ${mode}` }]
        })), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } });
      }

      return new Response(JSON.stringify(rpcResult(id, {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }]
      })), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders } });
    }

    return new Response(JSON.stringify(rpcError(id, -32601, `Unknown tool: ${toolName}`)), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
    });
  }

  return new Response(JSON.stringify(rpcError(id, -32601, `Method not found: ${method}`)), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders }
  });
}
