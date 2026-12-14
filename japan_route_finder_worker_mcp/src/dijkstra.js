export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcFareByOperator(opCode, km) {
  if (km <= 0) return 0;
  if (opCode === 'Air') return Math.round(8800 + km * 18);
  if (opCode === 'Ferry') return Math.round(600 + km * 22);
  if (opCode === 'Bus') return Math.round(300 + km * 18);
  if (opCode === 'Shinkansen') {
    const base = calcFareByOperator('JR', km);
    let exp = 870;
    if (km > 50 && km <= 100) exp = 1760;
    else if (km > 100 && km <= 200) exp = 2640;
    else if (km > 200 && km <= 300) exp = 3410;
    else if (km > 300 && km <= 400) exp = 4180;
    else if (km > 400 && km <= 500) exp = 4730;
    else if (km > 500 && km <= 600) exp = 5390;
    else if (km > 600) exp = 6160;
    return base + exp;
  }
  if (opCode === 'JR') {
    if (km <= 3) return 155;
    if (km <= 6) return 167;
    if (km <= 10) return 178;
    if (km <= 15) return 230;
    if (km <= 20) return 318;
    if (km <= 25) return 406;
    if (km <= 30) return 528;
    if (km <= 35) return 616;
    if (km <= 40) return 715;
    if (km <= 45) return 803;
    if (km <= 50) return 891;
    return Math.round(891 + Math.ceil((km - 50) / 10) * 165);
  }
  if (opCode === 'Metro') {
    if (km <= 6) return 178;
    if (km <= 11) return 209;
    if (km <= 19) return 252;
    if (km <= 27) return 293;
    return 334;
  }
  if (opCode === 'Toei') {
    if (km <= 4) return 178;
    if (km <= 9) return 220;
    if (km <= 15) return 272;
    if (km <= 21) return 325;
    if (km <= 27) return 377;
    return 430;
  }
  if (opCode === 'Odakyu') {
    if (km <= 3) return 136;
    if (km <= 6) return 167;
    if (km <= 10) return 199;
    if (km <= 15) return 230;
    if (km <= 20) return 261;
    return 261 + Math.ceil((km - 20) / 5) * 42;
  }
  if (opCode === 'Tokyu' || opCode === 'Keio') {
    if (km <= 3) return 140;
    if (km <= 7) return 180;
    if (km <= 11) return 210;
    if (km <= 16) return 250;
    if (km <= 21) return 290;
    return 290 + Math.ceil((km - 21) / 5) * 40;
  }
  if (['Tobu', 'Seibu', 'Keikyu', 'Keisei', 'Sotetsu'].includes(opCode)) {
    if (km <= 3) return 155;
    if (km <= 7) return 188;
    if (km <= 11) return 220;
    if (km <= 16) return 262;
    if (km <= 22) return 314;
    return 314 + Math.ceil((km - 22) / 6) * 52;
  }
  if (opCode === 'Subway') {
    if (km <= 3) return 210;
    if (km <= 7) return 250;
    if (km <= 11) return 300;
    if (km <= 15) return 330;
    return 360;
  }
  if (opCode === 'TX' || opCode === 'Rinkai') {
    if (km <= 3) return 170;
    if (km <= 6) return 210;
    if (km <= 10) return 260;
    if (km <= 15) return 330;
    if (km <= 20) return 400;
    return 400 + Math.ceil((km - 20) / 5) * 70;
  }
  if (km <= 3) return 180;
  if (km <= 7) return 220;
  if (km <= 12) return 270;
  return 270 + Math.ceil((km - 12) / 5) * 60;
}

class MinHeap {
  constructor(cmp) { this.a = []; this.cmp = cmp; }
  get size() { return this.a.length; }
  push(x) {
    this.a.push(x);
    let i = this.a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(this.a[i], this.a[p]) >= 0) break;
      [this.a[i], this.a[p]] = [this.a[p], this.a[i]];
      i = p;
    }
  }
  pop() {
    const top = this.a[0];
    const last = this.a.pop();
    if (this.a.length > 0) {
      this.a[0] = last;
      let i = 0;
      const n = this.a.length;
      while (true) {
        let best = i, l = 2 * i + 1, r = 2 * i + 2;
        if (l < n && this.cmp(this.a[l], this.a[best]) < 0) best = l;
        if (r < n && this.cmp(this.a[r], this.a[best]) < 0) best = r;
        if (best === i) break;
        [this.a[i], this.a[best]] = [this.a[best], this.a[i]];
        i = best;
      }
    }
    return top;
  }
}

export function buildTransitEngine(DATA) {
  const stationLines = Array.from({ length: DATA.S.length }, () => []);
  const graph = new Map();
  const addEdge = (u, v, distKm, timeMin, isTransfer, opIdx, isWalk = false) => {
    if (!graph.has(u)) graph.set(u, []);
    graph.get(u).push({ to: v, distKm, timeMin, isTransfer, opIdx, isWalk });
  };

  DATA.L.forEach((line, lineIdx) => {
    const [, opIdx, , stIdxs] = line;
    const opCode = DATA.O[opIdx][0];
    stIdxs.forEach((stIdx, pos) => {
      if (!stationLines[stIdx].includes(lineIdx)) stationLines[stIdx].push(lineIdx);
      if (pos > 0) {
        const prevIdx = stIdxs[pos - 1];
        const sA = DATA.S[prevIdx], sB = DATA.S[stIdx];
        const rawKm = haversineKm(sA[2], sA[3], sB[2], sB[3]);
        const factor = (opCode === 'Air' || opCode === 'Ferry') ? 1.0 : 1.12;
        const distKm = Math.max(0.4, Math.round(rawKm * factor * 100) / 100);
        let timeMin = 1;
        if (opCode === 'Air') timeMin = Math.max(45, Math.round((45 + distKm / 12) * 10) / 10);
        else if (opCode === 'Ferry') timeMin = Math.max(20, Math.round((20 + distKm * 1.7) * 10) / 10);
        else if (opCode === 'Bus') timeMin = Math.max(8, Math.round((5 + distKm * 1.15) * 10) / 10);
        else if (opCode === 'Shinkansen') timeMin = Math.max(2, Math.round((1.5 + distKm * 0.27) * 10) / 10);
        else timeMin = Math.max(1, Math.round((1.2 + distKm * 1.1) * 10) / 10);

        addEdge(`${prevIdx}@${lineIdx}`, `${stIdx}@${lineIdx}`, distKm, timeMin, false, opIdx, false);
        addEdge(`${stIdx}@${lineIdx}`, `${prevIdx}@${lineIdx}`, distKm, timeMin, false, opIdx, false);
      }
    });
  });

  stationLines.forEach((lIdxs, stIdx) => {
    if (lIdxs.length < 2) return;
    for (let i = 0; i < lIdxs.length; i++) {
      for (let j = i + 1; j < lIdxs.length; j++) {
        const l1 = lIdxs[i], l2 = lIdxs[j];
        const n1 = DATA.L[l1][0], n2 = DATA.L[l2][0];
        const m12 = DATA.T[`${stIdx}|${n1}|${n2}`] ?? 5;
        const m21 = DATA.T[`${stIdx}|${n2}|${n1}`] ?? 5;
        addEdge(`${stIdx}@${l1}`, `${stIdx}@${l2}`, 0, m12, true, DATA.L[l2][1], false);
        addEdge(`${stIdx}@${l2}`, `${stIdx}@${l1}`, 0, m21, true, DATA.L[l1][1], false);
      }
    }
  });

  DATA.W.forEach(([stA, stB, minutes]) => {
    (stationLines[stA] || []).forEach(l1 => {
      (stationLines[stB] || []).forEach(l2 => {
        addEdge(`${stA}@${l1}`, `${stB}@${l2}`, 0.2, minutes, true, DATA.L[l2][1], true);
        addEdge(`${stB}@${l2}`, `${stA}@${l1}`, 0.2, minutes, true, DATA.L[l1][1], true);
      });
    });
  });

  function resolveStation(query) {
    if (query === null || query === undefined || query === '') return null;
    if (/^\d+$/.test(String(query))) {
      const idx = Number(query);
      return idx >= 0 && idx < DATA.S.length ? idx : null;
    }
    const q = String(query).trim();
    for (let i = 0; i < DATA.S.length; i++) if (DATA.S[i][0] === q) return i;
    for (let i = 0; i < DATA.S.length; i++) if (DATA.S[i][0].startsWith(q)) return i;
    for (let i = 0; i < DATA.S.length; i++) if (DATA.S[i][0].includes(q) || DATA.S[i][1].includes(q)) return i;
    return null;
  }

  function isLineAllowed(li, opts) {
    if (opts.blocked.has(li)) return false;
    const opCode = DATA.O[DATA.L[li][1]][0];
    if (!opts.shinkansen && opCode === 'Shinkansen') return false;
    if (!opts.air && opCode === 'Air') return false;
    if (!opts.ferry && opCode === 'Ferry') return false;
    if (!opts.bus && opCode === 'Bus') return false;
    return true;
  }

  function runDijkstra(fromIdx, toIdx, mode = 'time', opts = { shinkansen: true, air: true, ferry: true, bus: true, walk: true, blocked: new Set() }) {
    const t0 = performance.now();
    const startNodes = (stationLines[fromIdx] || []).filter(li => isLineAllowed(li, opts)).map(li => `${fromIdx}@${li}`);
    const goalLines = new Set((stationLines[toIdx] || []).filter(li => isLineAllowed(li, opts)));
    if (!startNodes.length || !goalLines.size) return null;

    const best = new Map();
    const prev = new Map();
    const visited = new Set();
    let relaxCount = 0;
    let seq = 0;
    const pq = new MinHeap((a, b) => a.cost - b.cost || a.seq - b.seq);

    startNodes.forEach(n => {
      const li = Number(n.split('@')[1]);
      const opCode = DATA.O[DATA.L[li][1]][0];
      const initCost = mode === 'fare' ? calcFareByOperator(opCode, 1) : 0;
      best.set(n, initCost);
      pq.push({ node: n, cost: initCost, seq: seq++ });
    });

    let bestGoal = null;
    while (pq.size > 0) {
      const cur = pq.pop();
      if (bestGoal && cur.cost > bestGoal.cost) break;
      if (visited.has(cur.node)) continue;
      visited.add(cur.node);

      const [stStr, liStr] = cur.node.split('@');
      const stIdx = Number(stStr), liIdx = Number(liStr);
      if (stIdx === toIdx && goalLines.has(liIdx)) {
        if (!bestGoal || cur.cost < bestGoal.cost) bestGoal = cur;
        continue;
      }

      for (const e of (graph.get(cur.node) || [])) {
        if (e.isWalk && !opts.walk) continue;
        const nextLi = Number(e.to.split('@')[1]);
        if (!isLineAllowed(nextLi, opts)) continue;

        let stepCost = 0;
        if (mode === 'time') stepCost = e.timeMin;
        else if (mode === 'distance') stepCost = e.isTransfer ? 0.05 : e.distKm;
        else if (mode === 'transfers') stepCost = e.isTransfer ? 1000 + e.timeMin : e.timeMin;
        else if (mode === 'fare') {
          if (e.isTransfer) {
            const opChanged = DATA.L[liIdx][1] !== DATA.L[nextLi][1];
            stepCost = (opChanged ? calcFareByOperator(DATA.O[DATA.L[nextLi][1]][0], 1) : 10) + e.timeMin * 0.5;
          } else {
            const opCode = DATA.O[e.opIdx][0];
            const rate = opCode === 'Air' ? 20 : (opCode === 'Ferry' ? 22 : (opCode === 'Shinkansen' ? 34 : (opCode === 'JR' ? 16 : 14)));
            stepCost = e.distKm * rate;
          }
        }

        const nextCost = cur.cost + stepCost;
        relaxCount++;
        if (!best.has(e.to) || nextCost < best.get(e.to)) {
          best.set(e.to, nextCost);
          prev.set(e.to, { from: cur.node, edge: e });
          pq.push({ node: e.to, cost: nextCost, seq: seq++ });
        }
      }
    }

    if (!bestGoal) return null;

    const rawSteps = [];
    let curr = bestGoal.node;
    while (prev.has(curr)) {
      const p = prev.get(curr);
      rawSteps.push({ from: p.from, to: curr, edge: p.edge });
      curr = p.from;
    }
    rawSteps.reverse();

    const segments = [];
    let curSeg = null;
    let totalTime = 0, totalDist = 0, transfers = 0;

    for (const st of rawSteps) {
      const [uSt, uLi] = st.from.split('@').map(Number);
      const [vSt, vLi] = st.to.split('@').map(Number);
      totalTime += st.edge.timeMin;
      totalDist += st.edge.distKm;

      if (st.edge.isTransfer) {
        if (curSeg) { segments.push(curSeg); curSeg = null; }
        transfers++;
        segments.push({
          type: 'transfer',
          fromStation: DATA.S[uSt][0],
          toStation: DATA.S[vSt][0],
          fromLine: DATA.L[uLi][0],
          toLine: DATA.L[vLi][0],
          minutes: st.edge.timeMin,
          isWalk: st.edge.isWalk
        });
      } else {
        if (!curSeg || curSeg.lineIdx !== uLi) {
          if (curSeg) segments.push(curSeg);
          curSeg = {
            type: 'ride',
            lineIdx: uLi,
            lineName: DATA.L[uLi][0],
            operator: DATA.O[DATA.L[uLi][1]][1],
            opIdx: DATA.L[uLi][1],
            color: DATA.L[uLi][2],
            stations: [DATA.S[uSt][0], DATA.S[vSt][0]],
            distKm: st.edge.distKm,
            minutes: st.edge.timeMin
          };
        } else {
          curSeg.stations.push(DATA.S[vSt][0]);
          curSeg.distKm += st.edge.distKm;
          curSeg.minutes += st.edge.timeMin;
        }
      }
    }
    if (curSeg) segments.push(curSeg);

    let totalFare = 0;
    const opGroups = [];
    for (const seg of segments) {
      if (seg.type !== 'ride') continue;
      const opCode = DATA.O[seg.opIdx][0];
      const last = opGroups[opGroups.length - 1];
      if (last && last.opCode === opCode && !['Shinkansen', 'Air', 'Ferry', 'Bus'].includes(opCode)) {
        last.km += seg.distKm;
        last.segments.push(seg);
      } else {
        opGroups.push({ opCode, opName: DATA.O[seg.opIdx][1], km: seg.distKm, segments: [seg] });
      }
    }
    for (const g of opGroups) {
      g.fare = calcFareByOperator(g.opCode, g.km);
      totalFare += g.fare;
      g.segments.forEach(s => {
        s.fareYen = Math.round(g.fare * (s.distKm / Math.max(0.1, g.km)));
        s.distKm = Math.round(s.distKm * 10) / 10;
        s.minutes = Math.round(s.minutes);
        delete s.lineIdx;
        delete s.opIdx;
      });
    }

    return {
      mode,
      from: DATA.S[fromIdx][0],
      to: DATA.S[toIdx][0],
      totalMinutes: Math.round(totalTime),
      totalFareYen: totalFare,
      totalDistKm: Math.round(totalDist * 10) / 10,
      transfers,
      stats: {
        visitedNodes: visited.size,
        relaxations: relaxCount,
        elapsedMs: Math.max(0.1, Math.round((performance.now() - t0) * 10) / 10)
      },
      segments
    };
  }

  return { stationLines, resolveStation, runDijkstra };
}
