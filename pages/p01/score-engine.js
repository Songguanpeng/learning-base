/* =========================================================
   听写闯关 · 手写评分引擎
   把用户写的笔画与汉字笔顺模板（medians）做逐笔匹配打分
   ========================================================= */
window.HanziScore = (function () {

  const TOL = 120;         // 笔画容差半径（1024 坐标系，约字宽的 12%）
  const MATCH_RATIO = 0.6; // 一条笔画被认定"对上"所需的覆盖率
  // 允许的整体位置偏移：孩子写字不会每个字都正中田字格
  const SHIFTS = (() => {
    const out = [[0, 0]];
    for (let d = 60; d <= 240; d += 60) {
      out.push([d, 0], [-d, 0], [0, d], [0, -d]);
    }
    for (let dx = -120; dx <= 120; dx += 120) {
      for (let dy = -120; dy <= 120; dy += 120) {
        if (dx !== 0 || dy !== 0) out.push([dx, dy]);
      }
    }
    return out;
  })();

  /** 把笔顺中线采样成密集点（统一用 {x,y} 对象） */
  function densify(median, step) {
    const pts = [];
    for (let i = 0; i < median.length - 1; i++) {
      const x0 = median[i][0], y0 = median[i][1];
      const x1 = median[i + 1][0], y1 = median[i + 1][1];
      const d = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.floor(d / step));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
      }
    }
    if (pts.length === 0 && median.length) pts.push({ x: median[0][0], y: median[0][1] });
    return pts;
  }

  function d2(p, q) {
    const dx = p.x - q.x, dy = p.y - q.y;
    return dx * dx + dy * dy;
  }

  /** 最近距离平方 */
  function nearest(p, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dd = d2(p, pts[i]);
      if (dd < best) best = dd;
    }
    return best;
  }

  /**
   * 给一个汉字打分
   * @param {string} ch        目标汉字
   * @param {Array}  user      用户写的笔画数组，每笔是 [{x,y},...]（0-1024 坐标系）
   * @param {Object} data      HANZI_DATA[ch]
   * @returns {{score:number, cov:number, prec:number, strokeSim:number, strokes:number, expect:number}}
   */
  function scoreChar(ch, user, data) {
    const medians = (data && data.medians) || [];
    const tmpl = medians.map(m => densify(m, 6));
    const expect = medians.length;
    const strokes = user ? user.length : 0;

    if (!expect) {
      return { score: 0, cov: 0, prec: 0, strokeSim: 0, strokes, expect: 0 };
    }
    // 一笔都没写
    if (!strokes || !user.some(s => s && s.length)) {
      return { score: 0, cov: 0, prec: 0, strokeSim: 0, strokes, expect };
    }

    // 笔画数是否对得上（与位置无关）
    const strokeSim = Math.max(0, 1 - Math.abs(strokes - expect) / Math.max(strokes, expect));

    // 在若干候选整体偏移里取形状匹配最好的一个
    let best = { f1: 0, cov: 0, prec: 0 };
    for (const sh of SHIFTS) {
      const moved = user.map(st => st.map(p => ({ x: p.x + sh[0], y: p.y + sh[1] })));
      const r = matchShape(tmpl, moved);
      if (r.f1 > best.f1) best = r;
    }

    const raw = 0.6 * best.f1 + 0.4 * strokeSim;
    return {
      score: Math.round(raw * 100),
      cov: best.cov, prec: best.prec, strokeSim,
      strokes, expect
    };
  }

  /** 在给定偏移下算覆盖率与精确率 */
  function matchShape(tmpl, user) {
    // 覆盖率：有多少条模板笔画被写到了
    let matchedT = 0;
    for (let i = 0; i < tmpl.length; i++) {
      const tb = tmpl[i];
      let best = 0;
      for (let j = 0; j < user.length; j++) {
        const us = user[j];
        if (!us || !us.length) continue;
        let hit = 0;
        for (let k = 0; k < tb.length; k++) {
          if (nearest(tb[k], us) <= TOL * TOL) hit++;
        }
        const r = hit / tb.length;
        if (r > best) best = r;
      }
      if (best >= MATCH_RATIO) matchedT++;
    }
    const cov = matchedT / tmpl.length;

    // 精确率：用户写的笔画有多少是对得上的（不多写）
    let matchedU = 0;
    for (let j = 0; j < user.length; j++) {
      const us = user[j];
      if (!us || !us.length) continue;
      let best = 0;
      for (let i = 0; i < tmpl.length; i++) {
        const tb = tmpl[i];
        let hit = 0;
        for (let k = 0; k < us.length; k++) {
          if (nearest(us[k], tb) <= TOL * TOL) hit++;
        }
        const r = hit / us.length;
        if (r > best) best = r;
      }
      if (best >= MATCH_RATIO) matchedU++;
    }
    const prec = matchedU / Math.max(1, user.length);
    const f1 = (cov + prec) === 0 ? 0 : 2 * cov * prec / (cov + prec);
    return { f1, cov, prec };
  }

  /**
   * 给一个词打分（逐字取平均）
   * @param {string} word 词语
   * @param {Array}  perChar 每个字的笔画数组
   */
  function scoreWord(word, perChar) {
    const chars = String(word).split('');
    let sum = 0;
    const detail = [];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const data = (window.HANZI_DATA || {})[ch];
      const r = scoreChar(ch, perChar[i] || [], data);
      sum += r.score;
      detail.push({ ch, ...r });
    }
    const score = chars.length ? Math.round(sum / chars.length) : 0;
    return { score, detail };
  }

  /** 根据总分给一句评语 */
  function comment(score) {
    if (score >= 90) return { text: '写得真棒！', emoji: '🎉', cls: 'great' };
    if (score >= 75) return { text: '写得不错！', emoji: '👍', cls: 'good' };
    if (score >= 55) return { text: '有点歪，再练练', emoji: '💪', cls: 'ok' };
    if (score >= 30) return { text: '要加油哦', emoji: '🌱', cls: 'poor' };
    return { text: '再写一次试试', emoji: '✏️', cls: 'bad' };
  }

  /** 星级（0-3） */
  function stars(score) {
    if (score >= 90) return 3;
    if (score >= 75) return 2;
    if (score >= 55) return 1;
    return 0;
  }

  return { scoreChar, scoreWord, comment, stars, TOL };
})();
