import { useState, useRef, useEffect, useCallback } from "react";

const W = 800;
const H = 500;
const k = 9;

const COLORS = {
  bg: "#ffffff",
  panel: "#f8fafc",
  border: "#e2e8f0",
  accent: "#2563eb",
  positive: "#dc2626",
  negative: "#2563eb",
  text: "#1e293b",
  textDim: "#64748b",
  fieldLine: "#1e293b",
  conductor: "#cbd5e1",
  conductorBorder: "#94a3b8",
  insulator: "#f1f5f9",
  insulatorBorder: "#cbd5e1",
  energy: "#7c3aed",
  kinetic: "#059669",
  canvasBg: "#fdfdfd",
  gridLine: "rgba(0,0,0,0.04)",
};

function vecField(charges, x, y) {
  let ex = 0, ey = 0;
  for (const c of charges) {
    const dx = x - c.x, dy = y - c.y;
    const r2 = dx * dx + dy * dy;
    if (r2 < 100) continue;
    const r = Math.sqrt(r2);
    const e = (k * c.q) / r2;
    ex += (e * dx) / r;
    ey += (e * dy) / r;
  }
  return [ex, ey];
}

function potential(charges, x, y) {
  let v = 0;
  for (const c of charges) {
    const dx = x - c.x, dy = y - c.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r < 5) return null;
    v += (k * c.q) / r;
  }
  return v;
}

function drawGrid(ctx, w, h) {
  ctx.strokeStyle = COLORS.gridLine;
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
}

function drawFieldLines(ctx, charges, w, h) {
  const steps = 250, ds = 4;
  const hasPositive = charges.some(c => c.q > 0);

  for (const c of charges) {
    // 양전하: 바깥으로 나가는 선 (기존)
    // 음전하: 양전하가 없을 때만 그림 (양전하가 있으면 양→음 선으로 이미 커버됨)
    if (c.q > 0) {
      const n = Math.max(8, Math.round(Math.abs(c.q) * 6));
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * i) / n;
        let x = c.x + 18 * Math.cos(angle), y = c.y + 18 * Math.sin(angle);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < steps; s++) {
          const [ex, ey] = vecField(charges, x, y);
          const mag = Math.sqrt(ex * ex + ey * ey);
          if (mag < 0.01) break;
          x += (ds * ex) / mag;
          y += (ds * ey) / mag;
          if (x < -10 || x > w + 10 || y < -10 || y > h + 10) break;
          let nearNeg = false;
          for (const cc of charges) {
            if (cc.q < 0 && Math.sqrt((x - cc.x) ** 2 + (y - cc.y) ** 2) < 14) { nearNeg = true; break; }
          }
          ctx.lineTo(x, y);
          if (nearNeg) break;
        }
        ctx.strokeStyle = COLORS.fieldLine;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 화살촉 (전기장 방향 = 바깥으로)
        let ax2 = c.x + 18 * Math.cos(angle), ay2 = c.y + 18 * Math.sin(angle);
        for (let s = 0; s < 40; s++) {
          const [exx, eyy] = vecField(charges, ax2, ay2);
          const mag = Math.sqrt(exx * exx + eyy * eyy);
          if (mag < 0.01) break;
          ax2 += (ds * exx) / mag;
          ay2 += (ds * eyy) / mag;
        }
        if (ax2 > 0 && ax2 < w && ay2 > 0 && ay2 < h) {
          const [exx, eyy] = vecField(charges, ax2, ay2);
          const mag = Math.sqrt(exx * exx + eyy * eyy);
          if (mag > 0.01) {
            const ang = Math.atan2(eyy, exx);
            ctx.beginPath();
            ctx.moveTo(ax2 + 6 * Math.cos(ang), ay2 + 6 * Math.sin(ang));
            ctx.lineTo(ax2 - 5 * Math.cos(ang - 0.55), ay2 - 5 * Math.sin(ang - 0.55));
            ctx.lineTo(ax2 - 5 * Math.cos(ang + 0.55), ay2 - 5 * Math.sin(ang + 0.55));
            ctx.closePath();
            ctx.fillStyle = COLORS.fieldLine;
            ctx.fill();
          }
        }
      }
    } else if (c.q < 0) {
      // 음전하: 바깥에서 음전하 쪽으로 들어오는 전기력선
      // 역방향으로 추적 (전기장 반대 방향으로 이동) → 바깥 끝점을 찾은 후, 바깥→안쪽 순서로 그림
      const n = Math.max(8, Math.round(Math.abs(c.q) * 6));
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * i) / n;
        // 역추적: 음전하 근처에서 시작, 전기장 반대 방향으로 이동
        let x = c.x + 18 * Math.cos(angle), y = c.y + 18 * Math.sin(angle);
        const pts = [{ x, y }];
        let hitPos = false;
        for (let s = 0; s < steps; s++) {
          const [ex, ey] = vecField(charges, x, y);
          const mag = Math.sqrt(ex * ex + ey * ey);
          if (mag < 0.01) break;
          // 전기장 반대 방향으로 이동 (역추적)
          x -= (ds * ex) / mag;
          y -= (ds * ey) / mag;
          if (x < -10 || x > w + 10 || y < -10 || y > h + 10) break;
          // 양전하 근처에 도달하면 멈춤
          for (const cc of charges) {
            if (cc.q > 0 && Math.sqrt((x - cc.x) ** 2 + (y - cc.y) ** 2) < 14) { hitPos = true; break; }
          }
          pts.push({ x, y });
          if (hitPos) break;
        }
        // 역순으로 그리기 (바깥 → 음전하 방향)
        if (pts.length > 1) {
          ctx.beginPath();
          ctx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
          for (let j = pts.length - 2; j >= 0; j--) {
            ctx.lineTo(pts[j].x, pts[j].y);
          }
          ctx.strokeStyle = COLORS.fieldLine;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // 화살촉: 음전하를 향하는 방향 (선의 ~70% 지점, 즉 pts 배열의 ~30% 인덱스)
          const arrowIdx = Math.max(1, Math.floor(pts.length * 0.3));
          if (arrowIdx < pts.length) {
            const ap = pts[arrowIdx];
            // 화살표 방향: 음전하 쪽을 향함 (arrowIdx → arrowIdx-1 방향)
            const prevP = pts[Math.max(0, arrowIdx - 1)];
            const adx = prevP.x - ap.x, ady = prevP.y - ap.y;
            const amag = Math.sqrt(adx * adx + ady * ady);
            if (amag > 0.1 && ap.x > 0 && ap.x < w && ap.y > 0 && ap.y < h) {
              const ang = Math.atan2(ady, adx);
              ctx.beginPath();
              ctx.moveTo(ap.x + 6 * Math.cos(ang), ap.y + 6 * Math.sin(ang));
              ctx.lineTo(ap.x - 5 * Math.cos(ang - 0.55), ap.y - 5 * Math.sin(ang - 0.55));
              ctx.lineTo(ap.x - 5 * Math.cos(ang + 0.55), ap.y - 5 * Math.sin(ang + 0.55));
              ctx.closePath();
              ctx.fillStyle = COLORS.fieldLine;
              ctx.fill();
            }
          }
        }
      }
    }
  }
}

function drawHeatmap(ctx, charges, w, h) {
  if (charges.length === 0) return;
  const step = 10;
  for (let x = 0; x < w; x += step) {
    for (let y = 0; y < h; y += step) {
      const [ex, ey] = vecField(charges, x, y);
      const mag = Math.sqrt(ex * ex + ey * ey);
      const norm = Math.min(1, Math.log10(mag + 1) / 3.5);
      if (norm < 0.05) continue;
      ctx.fillStyle = `rgba(255,${Math.round(220 - norm * 180)},${Math.round(180 - norm * 180)},${norm * 0.2})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

function drawVectors(ctx, charges, w, h) {
  const step = 40;
  for (let x = step; x < w; x += step) {
    for (let y = step; y < h; y += step) {
      const [ex, ey] = vecField(charges, x, y);
      const mag = Math.sqrt(ex * ex + ey * ey);
      if (mag < 0.05) continue;
      const norm = Math.min(1, Math.log10(mag + 1) / 3.5);
      const len = 5 + norm * 14;
      const ax = (ex / mag) * len, ay = (ey / mag) * len;
      const alpha = 0.2 + norm * 0.6;
      ctx.beginPath(); ctx.moveTo(x - ax, y - ay); ctx.lineTo(x + ax, y + ay);
      ctx.strokeStyle = `rgba(30,41,59,${alpha})`; ctx.lineWidth = 1.3; ctx.stroke();
      const angle = Math.atan2(ay, ax);
      ctx.beginPath();
      ctx.moveTo(x + ax, y + ay);
      ctx.lineTo(x + ax - 4 * Math.cos(angle - 0.5), y + ay - 4 * Math.sin(angle - 0.5));
      ctx.lineTo(x + ax - 4 * Math.cos(angle + 0.5), y + ay - 4 * Math.sin(angle + 0.5));
      ctx.fillStyle = `rgba(30,41,59,${alpha})`; ctx.fill();
    }
  }
}

function drawEquipotential(ctx, charges, w, h) {
  if (charges.length === 0) return;
  const step = 6, data = [];
  let minV = Infinity, maxV = -Infinity;
  for (let y = 0; y < h; y += step) {
    const row = [];
    for (let x = 0; x < w; x += step) {
      const v = potential(charges, x, y);
      if (v !== null) { if (v < minV) minV = v; if (v > maxV) maxV = v; }
      row.push(v);
    }
    data.push(row);
  }
  for (let l = 1; l < 18; l++) {
    const t = l / 18, threshold = minV + t * (maxV - minV);
    ctx.beginPath();
    for (let yi = 0; yi < data.length - 1; yi++) {
      for (let xi = 0; xi < data[0].length - 1; xi++) {
        const v00 = data[yi][xi], v10 = data[yi][xi + 1], v01 = data[yi + 1][xi];
        if (v00 === null || v10 === null || v01 === null) continue;
        const x0 = xi * step, y0 = yi * step;
        if ((v00 >= threshold) !== (v10 >= threshold)) {
          const frac = (threshold - v00) / (v10 - v00);
          ctx.moveTo(x0 + frac * step - 0.5, y0 - 0.5);
          ctx.lineTo(x0 + frac * step + 0.5, y0 + 0.5);
        }
        if ((v00 >= threshold) !== (v01 >= threshold)) {
          const frac = (threshold - v00) / (v01 - v00);
          ctx.moveTo(x0 - 0.5, y0 + frac * step - 0.5);
          ctx.lineTo(x0 + 0.5, y0 + frac * step + 0.5);
        }
      }
    }
    ctx.strokeStyle = `hsla(${140 + t * 100},55%,42%,0.5)`;
    ctx.lineWidth = 1.6; ctx.stroke();
  }
}

function drawCharges(ctx, charges) {
  for (const c of charges) {
    const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 28);
    grad.addColorStop(0, c.q > 0 ? "rgba(220,38,38,0.18)" : "rgba(37,99,235,0.18)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(c.x, c.y, 28, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(c.x, c.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = c.q > 0 ? COLORS.positive : COLORS.negative; ctx.fill();
    ctx.strokeStyle = c.q > 0 ? "#991b1b" : "#1e40af"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "bold 11px monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(`${c.q > 0 ? "+" : ""}${c.q}C`, c.x, c.y);
  }
}

function drawInduction(ctx, charges, w, h) {
  drawGrid(ctx, w, h);
  const condX = w * 0.52, condY = h * 0.1, condW = 190, condH = 150;
  const insX = w * 0.52, insY = h * 0.56, insW = 190, insH = 150;
  ctx.fillStyle = COLORS.conductor; ctx.strokeStyle = COLORS.conductorBorder; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(condX, condY, condW, condH, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = COLORS.text; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("도체 (Conductor)", condX + condW / 2, condY - 14);
  ctx.fillStyle = COLORS.insulator; ctx.strokeStyle = COLORS.insulatorBorder; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(insX, insY, insW, insH, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = COLORS.text; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("절연체 (Insulator)", insX + insW / 2, insY - 14);
  if (charges.length === 0) {
    ctx.fillStyle = COLORS.textDim; ctx.font = "15px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("← 왼쪽에 전하를 배치하세요", w / 2, h / 2); return;
  }
  const totalQ = charges.reduce((s, c) => s + c.q, 0);
  const avgX = charges.reduce((s, c) => s + c.x, 0) / charges.length;
  for (let i = 0; i < 15; i++) {
    const row = Math.floor(i / 5), col = i % 5;
    let bx = condX + 22 + col * 32, by = condY + 28 + row * 40;
    if (totalQ !== 0) {
      const str = Math.min(1, 250 / (Math.abs(avgX - condX) + 30));
      bx += (totalQ > 0 ? -30 : 30) * str * (1 - col / 5);
    }
    ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fillStyle = COLORS.negative; ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("−", bx, by);
  }
  if (totalQ !== 0) {
    ctx.fillStyle = totalQ > 0 ? "rgba(37,99,235,0.15)" : "rgba(220,38,38,0.15)";
    ctx.beginPath(); ctx.roundRect(condX, condY, 22, condH, [10, 0, 0, 10]); ctx.fill();
    ctx.fillStyle = totalQ > 0 ? "rgba(220,38,38,0.15)" : "rgba(37,99,235,0.15)";
    ctx.beginPath(); ctx.roundRect(condX + condW - 22, condY, 22, condH, [0, 10, 10, 0]); ctx.fill();
    ctx.font = "bold 20px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = totalQ > 0 ? COLORS.negative : COLORS.positive;
    ctx.fillText(totalQ > 0 ? "−" : "+", condX + 11, condY + condH / 2);
    ctx.fillStyle = totalQ > 0 ? COLORS.positive : COLORS.negative;
    ctx.fillText(totalQ > 0 ? "+" : "−", condX + condW - 11, condY + condH / 2);
  }
  for (let r = 0; r < 3; r++) {
    for (let cc = 0; cc < 5; cc++) {
      const cx = insX + 24 + cc * 33, cy = insY + 30 + r * 40;
      let offset = 0;
      if (totalQ !== 0) { offset = (totalQ > 0 ? -7 : 7) * Math.min(1, 250 / (Math.abs(avgX - insX) + 30)); }
      ctx.beginPath(); ctx.arc(cx + offset - 5, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(37,99,235,0.55)"; ctx.fill();
      ctx.strokeStyle = "rgba(37,99,235,0.7)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - offset + 5, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(220,38,38,0.55)"; ctx.fill();
      ctx.strokeStyle = "rgba(220,38,38,0.7)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("−", cx + offset - 5, cy); ctx.fillText("+", cx - offset + 5, cy);
    }
  }
}

// Mode 3
function TestChargeSimulation({ charges, width, height }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const stateRef = useRef({ x: 0, y: 0, vx: 0, vy: 0, running: false, trail: [], pe: 0, ke: 0, totalE: 0 });
  const startSim = useCallback((sx, sy) => {
    const s = stateRef.current;
    s.x = sx; s.y = sy; s.vx = 0; s.vy = 0; s.running = true; s.trail = [{ x: sx, y: sy }];
    const v = potential(charges, sx, sy); s.pe = v !== null ? v : 0; s.ke = 0; s.totalE = Math.abs(s.pe) || 1;
  }, [charges]);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const mass = 0.5, dt = 0.15;
    const animate = () => {
      ctx.fillStyle = COLORS.canvasBg; ctx.fillRect(0, 0, width, height);
      drawGrid(ctx, width, height); drawHeatmap(ctx, charges, width, height);
      drawEquipotential(ctx, charges, width, height); drawCharges(ctx, charges);
      const s = stateRef.current;
      if (s.running) {
        for (let i = 0; i < 5; i++) {
          const [ex, ey] = vecField(charges, s.x, s.y);
          s.vx += (ex / mass) * dt; s.vy += (ey / mass) * dt;
          const speed = Math.sqrt(s.vx ** 2 + s.vy ** 2);
          if (speed > 15) { s.vx = (s.vx / speed) * 15; s.vy = (s.vy / speed) * 15; }
          s.x += s.vx * dt; s.y += s.vy * dt;
          s.trail.push({ x: s.x, y: s.y }); if (s.trail.length > 1000) s.trail.shift();
        }
        s.ke = 0.5 * mass * (s.vx ** 2 + s.vy ** 2);
        const v = potential(charges, s.x, s.y); s.pe = v !== null ? v : 0;
        if (s.x < -20 || s.x > width + 20 || s.y < -20 || s.y > height + 20) s.running = false;
        for (const c of charges) { if (Math.sqrt((s.x - c.x) ** 2 + (s.y - c.y) ** 2) < 16) { s.running = false; break; } }
      }
      if (s.trail.length > 1) {
        ctx.beginPath(); ctx.moveTo(s.trail[0].x, s.trail[0].y);
        for (let i = 1; i < s.trail.length; i++) ctx.lineTo(s.trail[i].x, s.trail[i].y);
        ctx.strokeStyle = "rgba(124,58,237,0.45)"; ctx.lineWidth = 2.5; ctx.stroke();
      }
      if (s.trail.length > 0) {
        const last = s.trail[s.trail.length - 1];
        ctx.beginPath(); ctx.arc(last.x, last.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#7c3aed"; ctx.fill(); ctx.strokeStyle = "#5b21b6"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = "bold 10px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("+", last.x, last.y);
      }
      const barX = width - 100, barY = 30, barH = 160;
      ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.strokeStyle = COLORS.border; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(barX - 15, barY - 20, 100, barH + 60, 8); ctx.fill(); ctx.stroke();
      const maxE = s.totalE || 1;
      const peH = Math.min(barH, (Math.abs(s.pe) / maxE) * barH * 0.4);
      const keH = Math.min(barH, (Math.abs(s.ke) / maxE) * barH * 0.4);
      ctx.fillStyle = COLORS.energy;
      ctx.beginPath(); ctx.roundRect(barX, barY + barH - peH, 22, peH, 3); ctx.fill();
      ctx.fillStyle = COLORS.kinetic;
      ctx.beginPath(); ctx.roundRect(barX + 35, barY + barH - keH, 22, keH, 3); ctx.fill();
      ctx.fillStyle = COLORS.text; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("PE", barX + 11, barY + barH + 18); ctx.fillText("KE", barX + 46, barY + barH + 18);
      ctx.fillStyle = COLORS.textDim; ctx.font = "bold 11px sans-serif"; ctx.fillText("에너지", barX + 28, barY - 6);
      animRef.current = requestAnimationFrame(animate);
    };
    animate();
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [charges, width, height]);
  const handleClick = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (width / rect.width), y = (e.clientY - rect.top) * (height / rect.height);
    for (const c of charges) { if (Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2) < 18) return; }
    startSim(x, y);
  };
  return <canvas ref={canvasRef} width={width} height={height} onClick={handleClick} style={{ width: "100%", height: "100%", cursor: "crosshair" }} />;
}

// Mode 4
function CurrentResistanceMode({ width, height }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const [voltage, setVoltage] = useState(6);
  const [resistance, setResistance] = useState(3);
  const particlesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const current = voltage / resistance;
    const speed = Math.min(5, current * 1.0);
    const numCharges = Math.max(5, Math.min(22, Math.round(current * 5)));
    const pathTop = height * 0.25, pathBot = height * 0.72;
    const battL = width * 0.1, battR = width * 0.9;
    const resX1 = width * 0.38, resX2 = width * 0.62;

    const segs = [
      { x1: battL, y1: pathTop, x2: resX1, y2: pathTop },
      { x1: resX1, y1: pathTop, x2: resX2, y2: pathTop, isRes: true },
      { x1: resX2, y1: pathTop, x2: battR, y2: pathTop },
      { x1: battR, y1: pathTop, x2: battR, y2: pathBot },
      { x1: battR, y1: pathBot, x2: battL, y2: pathBot },
      { x1: battL, y1: pathBot, x2: battL, y2: pathTop, isBatt: true },
    ];
    let totalLen = 0;
    const segLens = segs.map(s => { const l = Math.sqrt((s.x2 - s.x1) ** 2 + (s.y2 - s.y1) ** 2); totalLen += l; return l; });

    if (particlesRef.current.length !== numCharges) {
      particlesRef.current = [];
      for (let i = 0; i < numCharges; i++) particlesRef.current.push({ t: (i / numCharges) * totalLen });
    }

    function getPos(dist) {
      let d = ((dist % totalLen) + totalLen) % totalLen, cum = 0;
      for (let i = 0; i < segs.length; i++) {
        if (d <= cum + segLens[i]) {
          const frac = (d - cum) / segLens[i]; const s = segs[i];
          return { x: s.x1 + (s.x2 - s.x1) * frac, y: s.y1 + (s.y2 - s.y1) * frac, inRes: !!s.isRes, inBatt: !!s.isBatt };
        }
        cum += segLens[i];
      }
      return { x: segs[0].x1, y: segs[0].y1 };
    }

    let frame = 0;
    const animate = () => {
      frame++;
      ctx.fillStyle = COLORS.canvasBg; ctx.fillRect(0, 0, width, height);
      drawGrid(ctx, width, height);

      // Wires
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(battL, pathTop); ctx.lineTo(resX1, pathTop); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(resX2, pathTop); ctx.lineTo(battR, pathTop); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(battR, pathTop); ctx.lineTo(battR, pathBot); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(battR, pathBot); ctx.lineTo(battL, pathBot); ctx.stroke();
      const midY = (pathTop + pathBot) / 2;
      ctx.beginPath(); ctx.moveTo(battL, pathBot); ctx.lineTo(battL, midY + 22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(battL, midY - 22); ctx.lineTo(battL, pathTop); ctx.stroke();

      // Resistor zigzag
      const zigs = Math.max(3, Math.min(8, Math.round(resistance * 1.2)));
      const zigW = (resX2 - resX1) / (zigs * 2), zigH = 16 + resistance * 2.5;
      ctx.beginPath(); ctx.moveTo(resX1, pathTop);
      for (let i = 0; i < zigs; i++) {
        ctx.lineTo(resX1 + zigW * (i * 2 + 1), pathTop - zigH);
        ctx.lineTo(resX1 + zigW * (i * 2 + 2), pathTop + zigH);
      }
      ctx.lineTo(resX2, pathTop);
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 2.5; ctx.stroke();

      // Battery
      ctx.beginPath(); ctx.moveTo(battL - 15, midY - 15); ctx.lineTo(battL + 15, midY - 15);
      ctx.strokeStyle = COLORS.positive; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(battL - 9, midY + 15); ctx.lineTo(battL + 9, midY + 15);
      ctx.strokeStyle = COLORS.negative; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = COLORS.positive; ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("+", battL, midY - 24);
      ctx.fillStyle = COLORS.negative; ctx.fillText("−", battL, midY + 34);
      ctx.fillStyle = COLORS.text; ctx.font = "bold 13px sans-serif";
      ctx.fillText(`${voltage}V`, battL, midY + 2);

      // Labels
      ctx.fillStyle = COLORS.text; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`R = ${resistance}Ω`, (resX1 + resX2) / 2, pathTop - 30 - resistance * 2.5);

      // Current direction
      const arrowY = pathTop - 10;
      ctx.fillStyle = COLORS.textDim; ctx.font = "12px sans-serif";
      ctx.fillText("전류 방향 →", (resX2 + battR) / 2, pathTop - 12);

      // Particles
      for (const p of particlesRef.current) {
        p.t += speed;
        const pos = getPos(p.t);
        let dy = 0;
        if (pos.inRes) dy = Math.sin(p.t * 0.25 + frame * 0.12) * (5 + resistance * 1.5);
        const r = pos.inRes ? 5 : 7;
        ctx.beginPath(); ctx.arc(pos.x, pos.y + dy, r, 0, Math.PI * 2);
        ctx.fillStyle = pos.inRes ? "#f59e0b" : COLORS.positive; ctx.fill();
        ctx.strokeStyle = pos.inRes ? "#b45309" : "#991b1b"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = `bold ${r < 6 ? 7 : 9}px monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("+", pos.x, pos.y + dy);
      }

      // Info
      ctx.fillStyle = "rgba(255,255,255,0.93)"; ctx.strokeStyle = COLORS.border; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(width - 210, 14, 195, 100, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = COLORS.text; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "left";
      ctx.fillText("옴의 법칙: I = V / R", width - 198, 38);
      ctx.font = "13px sans-serif"; ctx.fillStyle = COLORS.textDim;
      ctx.fillText(`전압 V = ${voltage}V`, width - 198, 60);
      ctx.fillText(`저항 R = ${resistance}Ω`, width - 198, 78);
      ctx.fillStyle = COLORS.positive; ctx.font = "bold 14px sans-serif";
      ctx.fillText(`전류 I = ${current.toFixed(2)}A`, width - 198, 102);

      // Bottom formula
      ctx.fillStyle = COLORS.text; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`I = V / R = ${voltage} / ${resistance} = ${current.toFixed(2)} A`, width / 2, pathBot + 48);

      animRef.current = requestAnimationFrame(animate);
    };
    animate();
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [voltage, resistance, width, height]);

  return (
    <div style={{ width: "100%" }}>
      <canvas ref={canvasRef} width={width} height={height}
        style={{ width: "100%", height: "auto", border: `1.5px solid ${COLORS.border}`, borderRadius: 12, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }} />
      <div style={{ display: "flex", gap: 24, marginTop: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 200, background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 16px" }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: COLORS.text }}>
            전압 (V): <span style={{ color: COLORS.positive, fontSize: 16 }}>{voltage}V</span>
          </label>
          <input type="range" min={1} max={12} step={1} value={voltage} onChange={e => setVoltage(+e.target.value)}
            style={{ width: "100%", accentColor: COLORS.positive }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 200, background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "10px 16px" }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: COLORS.text }}>
            저항 (Ω): <span style={{ color: COLORS.negative, fontSize: 16 }}>{resistance}Ω</span>
          </label>
          <input type="range" min={1} max={10} step={1} value={resistance} onChange={e => setResistance(+e.target.value)}
            style={{ width: "100%", accentColor: COLORS.negative }} />
        </div>
      </div>
    </div>
  );
}

export default function ElectricFieldLab() {
  const [mode, setMode] = useState(0);
  const [charges, setCharges] = useState([{ id: 1, x: 280, y: 250, q: 2 }, { id: 2, x: 520, y: 250, q: -2 }]);
  const [dragging, setDragging] = useState(null);
  const [showLines, setShowLines] = useState(true);
  const [showVectors, setShowVectors] = useState(false);
  const [showHeat, setShowHeat] = useState(true);
  const [nextId, setNextId] = useState(3);
  const [probePos, setProbePos] = useState(null);
  const [newQ, setNewQ] = useState(1);
  const canvasRef = useRef(null);

  const modeNames = ["전기력 & 전기장", "정전기 유도", "전위 & 에너지", "전류 & 저항"];
  const modeIcons = ["⚡", "🧲", "📊", "🔋"];
  const modeDescs = [
    "전하를 드래그하여 이동 · 캔버스 클릭으로 전기장 측정",
    "대전체가 도체·절연체에 미치는 영향을 관찰",
    "캔버스 클릭 → 시험전하(+) 배치 → 에너지 변환 관찰",
    "전압·저항 슬라이더로 전류의 변화를 관찰",
  ];

  const addCharge = (pos) => {
    const q = pos ? Math.abs(newQ) : -Math.abs(newQ);
    setCharges(prev => [...prev, { id: nextId, x: 120 + Math.random() * 160, y: 180 + Math.random() * 140, q }]);
    setNextId(n => n + 1);
  };

  useEffect(() => {
    if (mode >= 2) return;
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = COLORS.canvasBg; ctx.fillRect(0, 0, W, H);
    drawGrid(ctx, W, H);
    if (mode === 0) {
      if (showHeat) drawHeatmap(ctx, charges, W, H);
      if (showLines) drawFieldLines(ctx, charges, W, H);
      if (showVectors) drawVectors(ctx, charges, W, H);
      drawCharges(ctx, charges);
      if (probePos) {
        const [ex, ey] = vecField(charges, probePos.x, probePos.y);
        const mag = Math.sqrt(ex * ex + ey * ey);
        ctx.beginPath(); ctx.arc(probePos.x, probePos.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#f59e0b"; ctx.fill(); ctx.strokeStyle = "#d97706"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = COLORS.text; ctx.font = "bold 12px monospace"; ctx.textAlign = "left";
        ctx.fillText(`E = ${mag.toFixed(2)} N/C`, probePos.x + 12, probePos.y - 10);
        if (mag > 0.01) {
          const len = 35, ax = (ex / mag) * len, ay = (ey / mag) * len;
          ctx.beginPath(); ctx.moveTo(probePos.x, probePos.y); ctx.lineTo(probePos.x + ax, probePos.y + ay);
          ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2.5; ctx.stroke();
          const angle = Math.atan2(ay, ax);
          ctx.beginPath();
          ctx.moveTo(probePos.x + ax, probePos.y + ay);
          ctx.lineTo(probePos.x + ax - 7 * Math.cos(angle - 0.4), probePos.y + ay - 7 * Math.sin(angle - 0.4));
          ctx.lineTo(probePos.x + ax - 7 * Math.cos(angle + 0.4), probePos.y + ay - 7 * Math.sin(angle + 0.4));
          ctx.closePath(); ctx.fillStyle = "#f59e0b"; ctx.fill();
        }
      }
    } else if (mode === 1) {
      drawInduction(ctx, charges, W, H); drawCharges(ctx, charges);
    }
  }, [charges, mode, showLines, showVectors, showHeat, probePos]);

  const handleMouseDown = (e) => {
    if (mode >= 2) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width), my = (e.clientY - rect.top) * (H / rect.height);
    for (const c of charges) { if (Math.sqrt((mx - c.x) ** 2 + (my - c.y) ** 2) < 18) { setDragging(c.id); return; } }
    if (mode === 0) setProbePos({ x: mx, y: my });
  };
  const handleMouseMove = (e) => {
    if (!dragging) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width), my = (e.clientY - rect.top) * (H / rect.height);
    setCharges(prev => prev.map(c => c.id === dragging ? { ...c, x: mx, y: my } : c));
  };

  const btnStyle = (active) => ({
    padding: "8px 14px", border: `1.5px solid ${active ? COLORS.accent : COLORS.border}`,
    borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: active ? 700 : 500,
    background: active ? COLORS.accent : "#fff", color: active ? "#fff" : COLORS.text,
    transition: "all 0.15s", whiteSpace: "nowrap",
  });

  return (
    <div style={{ background: COLORS.bg, minHeight: "100vh", color: COLORS.text, fontFamily: "'Pretendard','Noto Sans KR',sans-serif", display: "flex", flexDirection: "column", alignItems: "center", padding: "16px 12px", boxSizing: "border-box" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: "0 0 2px" }}>⚡ 전하 실험실</h1>
      <p style={{ color: COLORS.textDim, fontSize: 13, margin: "0 0 14px" }}>Electric Field Lab</p>
      <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap", justifyContent: "center" }}>
        {modeNames.map((name, i) => (
          <button key={i} onClick={() => { setMode(i); setProbePos(null); }} style={btnStyle(mode === i)}>
            {modeIcons[i]} {name}
          </button>
        ))}
      </div>
      <p style={{ color: COLORS.textDim, fontSize: 12, margin: "0 0 10px", textAlign: "center" }}>{modeDescs[mode]}</p>
      {mode < 3 && (
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
          <button onClick={() => addCharge(true)} style={{ ...btnStyle(false), background: COLORS.positive, color: "#fff", borderColor: COLORS.positive, padding: "6px 14px" }}>+ 양전하</button>
          <button onClick={() => addCharge(false)} style={{ ...btnStyle(false), background: COLORS.negative, color: "#fff", borderColor: COLORS.negative, padding: "6px 14px" }}>− 음전하</button>
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "4px 12px" }}>
            <span style={{ fontSize: 12, color: COLORS.textDim }}>전하량:</span>
            <input type="range" min={1} max={5} step={1} value={newQ} onChange={e => setNewQ(+e.target.value)} style={{ width: 60, accentColor: COLORS.accent }} />
            <span style={{ fontSize: 14, fontWeight: 700, minWidth: 28 }}>{newQ}C</span>
          </div>
          <button onClick={() => setCharges([])} style={{ ...btnStyle(false), background: "#f8fafc" }}>초기화</button>
          {mode === 0 && (<>
            <span style={{ width: 1, height: 28, background: COLORS.border }} />
            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <input type="checkbox" checked={showLines} onChange={() => setShowLines(!showLines)} /> 전기력선
            </label>
            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <input type="checkbox" checked={showVectors} onChange={() => setShowVectors(!showVectors)} /> 벡터
            </label>
            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <input type="checkbox" checked={showHeat} onChange={() => setShowHeat(!showHeat)} /> 세기맵
            </label>
          </>)}
        </div>
      )}
      {mode < 3 && charges.length > 0 && (
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap", justifyContent: "center" }}>
          {charges.map(c => (
            <div key={c.id} style={{ background: c.q > 0 ? "#fef2f2" : "#eff6ff", border: `1px solid ${c.q > 0 ? "#fecaca" : "#bfdbfe"}`, borderRadius: 8, padding: "4px 10px", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontWeight: 700, color: c.q > 0 ? COLORS.positive : COLORS.negative }}>{c.q > 0 ? "+" : ""}{c.q}C</span>
              <input type="range" min={1} max={5} step={1} value={Math.abs(c.q)}
                onChange={e => setCharges(prev => prev.map(cc => cc.id === c.id ? { ...cc, q: cc.q > 0 ? +e.target.value : -e.target.value } : cc))}
                style={{ width: 50, accentColor: c.q > 0 ? COLORS.positive : COLORS.negative }} />
              <span style={{ color: COLORS.textDim, fontSize: 11 }}>({Math.round(c.x)},{Math.round(c.y)})</span>
              <button onClick={() => setCharges(prev => prev.filter(cc => cc.id !== c.id))}
                style={{ background: "none", border: "none", color: COLORS.textDim, cursor: "pointer", fontSize: 16, padding: 0 }}>×</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ border: `1.5px solid ${COLORS.border}`, borderRadius: 12, overflow: "hidden", background: COLORS.canvasBg, width: "100%", maxWidth: W, aspectRatio: `${W}/${H}`, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
        {mode === 2 ? <TestChargeSimulation charges={charges} width={W} height={H} />
          : mode === 3 ? <CurrentResistanceMode width={W} height={H} />
          : <canvas ref={canvasRef} width={W} height={H} style={{ width: "100%", height: "100%", cursor: dragging ? "grabbing" : "crosshair" }}
              onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={() => setDragging(null)} onMouseLeave={() => setDragging(null)} />}
      </div>
      <div style={{ marginTop: 10, display: "flex", gap: 16, fontSize: 12, color: COLORS.textDim, flexWrap: "wrap", justifyContent: "center" }}>
        {mode === 0 && (<><span>━ 전기력선</span><span style={{ color: COLORS.positive }}>● 양전하</span><span style={{ color: COLORS.negative }}>● 음전하</span><span>🔶 클릭: 전기장 측정</span></>)}
        {mode === 1 && (<><span style={{ color: COLORS.negative }}>● 자유전자 이동 (도체)</span><span>🔴🔵 유전 분극 (절연체)</span></>)}
        {mode === 2 && (<><span style={{ color: COLORS.energy }}>■ 퍼텐셜 에너지</span><span style={{ color: COLORS.kinetic }}>■ 운동 에너지</span><span>━ 등전위선</span><span>🟣 클릭: 시험전하</span></>)}
        {mode === 3 && (<><span style={{ color: COLORS.positive }}>● 전하 이동</span><span style={{ color: "#f59e0b" }}>● 저항 통과 중</span><span>슬라이더로 전압·저항 조절</span></>)}
      </div>
    </div>
  );
}
