# 日本全国 マルチモーダル経路検索 (Cloudflare Workers + REST API + MCP)

## デプロイ方法
```bash
npm install
npx wrangler dev     # ローカル起動
npx wrangler deploy  # Cloudflare Workersへデプロイ
```

## エンドポイント
- `GET /` — 経路検索 Web アプリ UI
- `POST /mcp` (`GET /mcp`) — MCP (Model Context Protocol / Streamable HTTP) サーバー
  - ツール: `search_route`, `search_stations`, `list_lines`
- `GET /api/route?from=東京&to=札幌&mode=all&shinkansen=1&air=1&ferry=1&bus=1&walk=1` — REST API 経路探索
- `GET /api/stations?q=仙台&limit=20` — 駅・空港・港検索
- `GET /api/lines?op=Air` — 路線・空路・航路・バス一覧
- `GET /api/health` — ヘルスチェック

## MCP クライアント接続例（mcp-remote 使用）
```json
{
  "mcpServers": {
    "japan-transit": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://<your-worker>.workers.dev/mcp"]
    }
  }
}
```
