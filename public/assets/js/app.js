(() => {
  'use strict';

  const BASE = {
    demandIntercept: 90,
    demandSlope: 0.62,
    supplyIntercept: 10,
    supplySlope: 0.38,
  };

  const state = {
    demandDirection: 0,
    supplyDirection: 0,
    demandMagnitude: 0,
    supplyMagnitude: 0,
    tax: 0,
    taxSide: 'seller',
    regulationMode: 'ceiling',
    regulatedPrice: 30,
  };

  const rootStyles = getComputedStyle(document.documentElement);
  const colorToken = (name, fallback) => rootStyles.getPropertyValue(name).trim() || fallback;

  const COLORS = {
    demand: colorToken('--blue', '#2563eb'),
    supply: colorToken('--red', '#c83e4d'),
    old: colorToken('--graph-old', '#8798aa'),
    grid: colorToken('--graph-grid', '#dfe7ef'),
    text: colorToken('--text', '#172b3f'),
    muted: colorToken('--muted', '#52677b'),
    equilibrium: colorToken('--text-strong', '#0f2438'),
    tax: colorToken('--graph-tax-fill', 'rgba(8,127,107,.23)'),
    taxStroke: colorToken('--green', '#087f6b'),
    dwl: colorToken('--graph-dwl-fill', 'rgba(185,103,8,.22)'),
    dwlStroke: colorToken('--amber', '#b96708'),
    wedge: colorToken('--purple', '#6d43b5'),
    regulation: colorToken('--purple', '#6d43b5'),
    restrictedArea: colorToken('--graph-restricted-fill', 'rgba(135,152,170,.35)'),
    imbalance: colorToken('--graph-imbalance-fill', 'rgba(200,62,77,.15)'),
    imbalanceStroke: colorToken('--red', '#c83e4d'),
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  let shiftDrawFrame = 0;
  let regulationDrawFrame = 0;
  let resizeDrawFrame = 0;

  function updateChoiceButtons(selector, isSelected) {
    $$(selector).forEach(button => {
      const selected = isSelected(button);
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function equilibrium(demandIntercept, supplyIntercept) {
    const q = (demandIntercept - supplyIntercept) / (BASE.demandSlope + BASE.supplySlope);
    const p = demandIntercept - BASE.demandSlope * q;
    return { q, p };
  }

  const baseEq = equilibrium(BASE.demandIntercept, BASE.supplyIntercept);
  const formatInteger = (value) => String(Math.round(value));

  function signedArrow(delta, tolerance = 0.25) {
    if (delta > tolerance) return '↑';
    if (delta < -tolerance) return '↓';
    return '→';
  }

  function priceEffectOfDemand(direction) { return direction; }
  function quantityEffectOfDemand(direction) { return direction; }
  function priceEffectOfSupply(direction) { return -direction; }
  function quantityEffectOfSupply(direction) { return direction; }

  function effectiveDirection(direction, magnitude) {
    return magnitude > 0 ? direction : 0;
  }

  function combineEffects(a, b) {
    if (a === 0) return b === 0 ? '変化なし' : (b > 0 ? '上昇' : '低下');
    if (b === 0) return a > 0 ? '上昇' : '低下';
    if (a === b) return a > 0 ? '上昇' : '低下';
    return '不確定';
  }

  function updateDirectionLogic() {
    const demandDirection = effectiveDirection(state.demandDirection, state.demandMagnitude);
    const supplyDirection = effectiveDirection(state.supplyDirection, state.supplyMagnitude);
    const pd = priceEffectOfDemand(demandDirection);
    const ps = priceEffectOfSupply(supplyDirection);
    const qd = quantityEffectOfDemand(demandDirection);
    const qs = quantityEffectOfSupply(supplyDirection);

    const priceResult = combineEffects(pd, ps);
    const quantityResult = combineEffects(qd, qs);

    $('#direction-price').textContent = `価格：${priceResult}`;
    $('#direction-quantity').textContent = `数量：${quantityResult}`;

    let explanation = '';
    if (demandDirection === 0 && supplyDirection === 0) {
      explanation = '需要・供給ともに変化していません。';
    } else if (priceResult === '不確定' || quantityResult === '不確定') {
      const target = priceResult === '不確定' && quantityResult === '不確定'
        ? '価格と数量'
        : (priceResult === '不確定' ? '価格' : '数量');
      explanation = `${target}への2つの効果が逆方向なので、シフトの大きさが分からないと方向を1つに決められません。`;
    } else {
      explanation = '需要と供給の変化が同じ方向の効果を持つ項目は、シフトの大きさが不明でも方向が確定します。';
    }
    $('#direction-explanation').textContent = explanation;
  }

  function currentShiftedCurves() {
    const demandShift = state.demandDirection * state.demandMagnitude;
    const supplyShift = state.supplyDirection * state.supplyMagnitude;
    return {
      demandIntercept: BASE.demandIntercept + demandShift,
      // 供給増加は右/下シフトなので切片を下げる
      supplyIntercept: BASE.supplyIntercept - supplyShift,
    };
  }

  function updateActualShiftResult() {
    const curves = currentShiftedCurves();
    const eq = equilibrium(curves.demandIntercept, curves.supplyIntercept);
    const dp = eq.p - baseEq.p;
    const dq = eq.q - baseEq.q;

    $('#actual-price').textContent = `${formatInteger(eq.p)} ${signedArrow(dp)}`;
    $('#actual-quantity').textContent = `${formatInteger(eq.q)} ${signedArrow(dq)}`;
    $('#shift-canvas').setAttribute(
      'aria-label',
      `需要供給グラフ。現在の均衡価格は${formatInteger(eq.p)}、均衡数量は${formatInteger(eq.q)}です。`
    );

    const conceptualPrice = combineEffects(
      priceEffectOfDemand(effectiveDirection(state.demandDirection, state.demandMagnitude)),
      priceEffectOfSupply(effectiveDirection(state.supplyDirection, state.supplyMagnitude))
    );
    const conceptualQuantity = combineEffects(
      quantityEffectOfDemand(effectiveDirection(state.demandDirection, state.demandMagnitude)),
      quantityEffectOfSupply(effectiveDirection(state.supplyDirection, state.supplyMagnitude))
    );

    let text = `変化前は P=${formatInteger(baseEq.p)}, Q=${formatInteger(baseEq.q)}。`;
    if (conceptualPrice === '不確定' || conceptualQuantity === '不確定') {
      text += ' 「不確定」はランダムという意味ではありません。方向だけでは決められませんが、シフトの大きさまで与えると新しい均衡点は1つに決まります。';
    } else {
      text += ' 方向だけで予測した結果と、実際の新しい均衡点を比べてみてください。';
    }
    $('#actual-explanation').textContent = text;
  }

  function setDirection(group, value) {
    const numeric = Number(value);
    if (group === 'demand-direction') {
      state.demandDirection = numeric;
      if (numeric !== 0 && state.demandMagnitude === 0) state.demandMagnitude = 12;
      if (numeric === 0) state.demandMagnitude = 0;
      $('#demand-magnitude').value = state.demandMagnitude;
    } else {
      state.supplyDirection = numeric;
      if (numeric !== 0 && state.supplyMagnitude === 0) state.supplyMagnitude = 12;
      if (numeric === 0) state.supplyMagnitude = 0;
      $('#supply-magnitude').value = state.supplyMagnitude;
    }

    updateChoiceButtons(
      `[data-group="${group}"] button`,
      button => Number(button.dataset.value) === numeric
    );
    refreshShift();
  }

  function setupTabs() {
    const tabs = $$('.tab-button');
    const panels = $$('.panel');

    function activateTab(button, moveFocus = false) {
      tabs.forEach(tab => {
        const selected = tab === button;
        tab.classList.toggle('active', selected);
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
      });
      panels.forEach(panel => {
        const selected = panel.id === `${button.dataset.tab}-panel`;
        panel.classList.toggle('active', selected);
        panel.hidden = !selected;
      });
      if (moveFocus) button.focus();
      window.requestAnimationFrame(() => {
        if (button.dataset.tab === 'shift') drawShiftGraph();
        else if (button.dataset.tab === 'tax') drawTaxGraph();
        else drawRegulationGraph();
      });
    }

    tabs.forEach((button, index) => {
      button.addEventListener('click', () => activateTab(button));
      button.addEventListener('keydown', event => {
        let nextIndex = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === 'Home') {
          nextIndex = 0;
        } else if (event.key === 'End') {
          nextIndex = tabs.length - 1;
        }
        if (nextIndex === null) return;
        event.preventDefault();
        activateTab(tabs[nextIndex], true);
      });
    });
  }

  function graphMapper(canvas, maxQ = 130, maxP = 105) {
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth || canvas.width;
    const cssHeight = canvas.clientHeight || cssWidth * (520 / 760);
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const width = cssWidth;
    const height = cssHeight;
    const pad = { left: 62, right: 24, top: 28, bottom: 52 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    return {
      ctx, width, height, pad, plotW, plotH,
      x: q => pad.left + (q / maxQ) * plotW,
      y: p => pad.top + plotH - (p / maxP) * plotH,
      maxQ, maxP,
    };
  }

  function drawAxes(g) {
    const { ctx, pad, plotW, plotH, x, y, maxQ, maxP } = g;
    ctx.clearRect(0, 0, g.width, g.height);

    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (let q = 0; q <= maxQ; q += 20) {
      ctx.beginPath(); ctx.moveTo(x(q), pad.top); ctx.lineTo(x(q), pad.top + plotH); ctx.stroke();
      ctx.fillText(String(q), x(q), pad.top + plotH + 8);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let p = 0; p <= maxP; p += 20) {
      ctx.beginPath(); ctx.moveTo(pad.left, y(p)); ctx.lineTo(pad.left + plotW, y(p)); ctx.stroke();
      ctx.fillText(String(p), pad.left - 9, y(p));
    }

    ctx.strokeStyle = COLORS.text;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(pad.left + plotW, pad.top + plotH);
    ctx.stroke();

    ctx.fillStyle = COLORS.text;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('価格 P', pad.left + 7, pad.top + 4);
    ctx.textAlign = 'right';
    ctx.fillText('数量 Q', pad.left + plotW - 4, pad.top + plotH - 22);
  }

  function drawLine(g, pAtQ0, slope, color, dashed = false, label = '') {
    const { ctx, x, y, maxQ } = g;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 2 : 3;
    ctx.setLineDash(dashed ? [7, 7] : []);
    ctx.beginPath();
    ctx.moveTo(x(0), y(pAtQ0));
    ctx.lineTo(x(maxQ), y(pAtQ0 + slope * maxQ));
    ctx.stroke();
    ctx.restore();

    if (label) {
      const preferredQ = maxQ * .82;
      const labelMargin = 8;
      let qLabel = preferredQ;
      let pLabel = pAtQ0 + slope * qLabel;

      if (pLabel < labelMargin && slope < 0) {
        qLabel = Math.max(0, Math.min(preferredQ, (pAtQ0 - labelMargin) / -slope));
        pLabel = pAtQ0 + slope * qLabel;
      } else if (pLabel > g.maxP - labelMargin && slope > 0) {
        qLabel = Math.max(0, Math.min(preferredQ, (g.maxP - labelMargin - pAtQ0) / slope));
        pLabel = pAtQ0 + slope * qLabel;
      }

      if (pLabel >= 0 && pLabel <= g.maxP) {
        ctx.fillStyle = color;
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.fillText(label, x(qLabel) + 5, y(pLabel) - 8);
      }
    }
  }

  function drawDemand(g, intercept, color, dashed = false, label = '') {
    drawLine(g, intercept, -BASE.demandSlope, color, dashed, label);
  }

  function drawSupply(g, intercept, color, dashed = false, label = '') {
    drawLine(g, intercept, BASE.supplySlope, color, dashed, label);
  }

  function drawPoint(g, q, p, color, label) {
    const { ctx, x, y } = g;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x(q), y(p), 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(label, x(q) + 8, y(p) - 10);
  }

  function drawShiftGraph() {
    const canvas = $('#shift-canvas');
    // 最大シフト時の均衡数量 Q=136 も余白を持って表示する
    const g = graphMapper(canvas, 150);
    drawAxes(g);

    drawDemand(g, BASE.demandIntercept, COLORS.old, true, 'D₀');
    drawSupply(g, BASE.supplyIntercept, COLORS.old, true, 'S₀');
    drawPoint(g, baseEq.q, baseEq.p, COLORS.old, 'E₀');

    const curves = currentShiftedCurves();
    const eq = equilibrium(curves.demandIntercept, curves.supplyIntercept);
    drawDemand(g, curves.demandIntercept, COLORS.demand, false, 'D₁');
    drawSupply(g, curves.supplyIntercept, COLORS.supply, false, 'S₁');
    drawPoint(g, eq.q, eq.p, COLORS.equilibrium, 'E₁');

    // 新旧均衡点の補助線
    g.ctx.save();
    g.ctx.strokeStyle = COLORS.grid;
    g.ctx.setLineDash([4, 5]);
    g.ctx.lineWidth = 1.2;
    g.ctx.beginPath();
    g.ctx.moveTo(g.x(eq.q), g.y(eq.p)); g.ctx.lineTo(g.x(eq.q), g.y(0));
    g.ctx.moveTo(g.x(0), g.y(eq.p)); g.ctx.lineTo(g.x(eq.q), g.y(eq.p));
    g.ctx.stroke();
    g.ctx.restore();
  }

  function scheduleShiftGraph() {
    if (shiftDrawFrame) return;
    shiftDrawFrame = window.requestAnimationFrame(() => {
      shiftDrawFrame = 0;
      drawShiftGraph();
    });
  }

  function refreshShift({ deferGraph = false } = {}) {
    $('#demand-mag-value').textContent = state.demandMagnitude;
    $('#supply-mag-value').textContent = state.supplyMagnitude;
    $('#demand-magnitude').disabled = state.demandDirection === 0;
    $('#supply-magnitude').disabled = state.supplyDirection === 0;
    updateChoiceButtons(
      '[data-group="demand-direction"] button',
      button => Number(button.dataset.value) === state.demandDirection
    );
    updateChoiceButtons(
      '[data-group="supply-direction"] button',
      button => Number(button.dataset.value) === state.supplyDirection
    );
    const demandDirection = effectiveDirection(state.demandDirection, state.demandMagnitude);
    const supplyDirection = effectiveDirection(state.supplyDirection, state.supplyMagnitude);
    const priceIsUncertain = combineEffects(
      priceEffectOfDemand(demandDirection),
      priceEffectOfSupply(supplyDirection)
    ) === '不確定';
    const quantityIsUncertain = combineEffects(
      quantityEffectOfDemand(demandDirection),
      quantityEffectOfSupply(supplyDirection)
    ) === '不確定';
    const hasUncertainty = priceIsUncertain || quantityIsUncertain;
    $('#shift-presets').hidden = !hasUncertainty;
    $$('[data-shift-scenario]').forEach(scenario => {
      const matchesDirections =
        Number(scenario.dataset.demandDirection) === demandDirection &&
        Number(scenario.dataset.supplyDirection) === supplyDirection;
      scenario.hidden = !hasUncertainty || !matchesDirections;
    });
    $$('[data-shift-preset]').forEach(button => {
      const selected =
        Number(button.dataset.demandDirection) === state.demandDirection &&
        Number(button.dataset.supplyDirection) === state.supplyDirection &&
        Number(button.dataset.demandMagnitude) === state.demandMagnitude &&
        Number(button.dataset.supplyMagnitude) === state.supplyMagnitude;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    updateDirectionLogic();
    updateActualShiftResult();
    if (deferGraph) scheduleShiftGraph();
    else drawShiftGraph();
  }

  function taxEquilibrium(tax) {
    const q = (BASE.demandIntercept - BASE.supplyIntercept - tax) /
      (BASE.demandSlope + BASE.supplySlope);
    const safeQ = Math.max(0, q);
    const pc = BASE.demandIntercept - BASE.demandSlope * safeQ;
    const ps = BASE.supplyIntercept + BASE.supplySlope * safeQ;
    return { q: safeQ, pc, ps };
  }

  function drawTaxCurves(g) {
    if (state.tax === 0) {
      drawDemand(g, BASE.demandIntercept, COLORS.demand, false, 'D');
      drawSupply(g, BASE.supplyIntercept, COLORS.supply, false, 'S');
      return;
    }

    if (state.taxSide === 'seller') {
      drawDemand(g, BASE.demandIntercept, COLORS.demand, false, 'D');
      drawSupply(g, BASE.supplyIntercept, COLORS.old, true, 'S₀');
      drawSupply(g, BASE.supplyIntercept + state.tax, COLORS.supply, false, 'Sₜ');
    } else {
      drawDemand(g, BASE.demandIntercept, COLORS.old, true, 'D₀');
      drawDemand(g, BASE.demandIntercept - state.tax, COLORS.demand, false, 'Dₜ');
      drawSupply(g, BASE.supplyIntercept, COLORS.supply, false, 'S');
    }
  }

  function drawTaxGraph() {
    const canvas = $('#tax-canvas');
    const g = graphMapper(canvas);
    drawAxes(g);

    drawTaxCurves(g);

    const taxed = taxEquilibrium(state.tax);

    if (state.tax > 0 && taxed.q < baseEq.q) {
      // 税収矩形: Q=0〜Qt, Ps〜Pc
      g.ctx.save();
      g.ctx.fillStyle = COLORS.tax;
      g.ctx.strokeStyle = COLORS.taxStroke;
      g.ctx.lineWidth = 1;
      const left = g.x(0);
      const right = g.x(taxed.q);
      const top = g.y(taxed.pc);
      const bottom = g.y(taxed.ps);
      g.ctx.fillRect(left, top, right - left, bottom - top);
      g.ctx.strokeRect(left, top, right - left, bottom - top);
      g.ctx.restore();

      // 死荷重三角形
      g.ctx.save();
      g.ctx.fillStyle = COLORS.dwl;
      g.ctx.strokeStyle = COLORS.dwlStroke;
      g.ctx.beginPath();
      g.ctx.moveTo(g.x(taxed.q), g.y(taxed.pc));
      g.ctx.lineTo(g.x(taxed.q), g.y(taxed.ps));
      g.ctx.lineTo(g.x(baseEq.q), g.y(baseEq.p));
      g.ctx.closePath();
      g.ctx.fill();
      g.ctx.stroke();
      g.ctx.restore();

      // 税の楔
      g.ctx.save();
      g.ctx.strokeStyle = COLORS.wedge;
      g.ctx.lineWidth = 4;
      g.ctx.beginPath();
      g.ctx.moveTo(g.x(taxed.q), g.y(taxed.pc));
      g.ctx.lineTo(g.x(taxed.q), g.y(taxed.ps));
      g.ctx.stroke();
      g.ctx.fillStyle = COLORS.wedge;
      g.ctx.font = '800 12px system-ui, sans-serif';
      g.ctx.fillText(`税 = ${state.tax}`, g.x(taxed.q) + 10, (g.y(taxed.pc) + g.y(taxed.ps)) / 2 - 5);
      g.ctx.restore();

      // Pc, Ps補助線
      g.ctx.save();
      g.ctx.setLineDash([5, 5]);
      g.ctx.strokeStyle = COLORS.old;
      g.ctx.lineWidth = 1.2;
      [taxed.pc, taxed.ps].forEach(p => {
        g.ctx.beginPath(); g.ctx.moveTo(g.x(0), g.y(p)); g.ctx.lineTo(g.x(taxed.q), g.y(p)); g.ctx.stroke();
      });
      g.ctx.restore();

      g.ctx.fillStyle = COLORS.text;
      g.ctx.font = '800 12px system-ui, sans-serif';
      g.ctx.fillText('Pc', g.x(0) + 7, g.y(taxed.pc) - 7);
      g.ctx.fillText('Ps', g.x(0) + 7, g.y(taxed.ps) - 7);
      drawPoint(g, taxed.q, taxed.pc, COLORS.wedge, '買い手価格');
      drawPoint(g, taxed.q, taxed.ps, COLORS.wedge, '売り手価格');
    }

    drawPoint(g, baseEq.q, baseEq.p, COLORS.equilibrium, state.tax > 0 ? '課税前 E₀' : '均衡 E₀');
  }

  function updateTaxText() {
    const taxed = taxEquilibrium(state.tax);
    const revenue = state.tax * taxed.q;

    $('#tax-shift-note').textContent = state.taxSide === 'seller'
      ? '売り手への課税は、供給曲線を税額分だけ上にシフトして表します。'
      : '買い手への課税は、需要曲線を税額分だけ下にシフトして表します。';
    $('#tax-value').textContent = state.tax;
    $('#pre-price').textContent = formatInteger(baseEq.p);
    $('#buyer-price').textContent = formatInteger(taxed.pc);
    $('#seller-price').textContent = formatInteger(taxed.ps);
    $('#wedge-value').textContent = formatInteger(taxed.pc - taxed.ps);
    $('#tax-quantity').textContent = formatInteger(taxed.q);
    $('#tax-revenue').textContent = formatInteger(revenue);
    $('#tax-canvas').setAttribute(
      'aria-label',
      `税の楔グラフ。買い手価格は${formatInteger(taxed.pc)}、売り手価格は${formatInteger(taxed.ps)}、取引量は${formatInteger(taxed.q)}です。`
    );

    if (state.tax === 0) {
      $('#tax-message-title').textContent = '税がないと、価格は1つです。';
      $('#tax-message-body').textContent = '買い手が払う価格と、売り手が受け取る価格は同じです。';
    } else {
      const consumerBurden = taxed.pc - baseEq.p;
      const producerBurden = baseEq.p - taxed.ps;
      $('#tax-message-title').textContent = `Pc − Ps = ${formatInteger(state.tax)}。この縦の差が「税の楔」です。`;
      $('#tax-message-body').textContent = `課税前より買い手は ${formatInteger(consumerBurden)} 高く払い、売り手の受取価格は ${formatInteger(producerBurden)} 低下。取引量は ${formatInteger(baseEq.q)} から ${formatInteger(taxed.q)} に減ります。`;
    }
  }

  function refreshTax() {
    updateTaxText();
    drawTaxGraph();
  }


  function demandQuantityAtPrice(price) {
    return Math.max(0, (BASE.demandIntercept - price) / BASE.demandSlope);
  }

  function supplyQuantityAtPrice(price) {
    return Math.max(0, (price - BASE.supplyIntercept) / BASE.supplySlope);
  }

  function regulationOutcome() {
    const price = state.regulatedPrice;
    const isCeiling = state.regulationMode === 'ceiling';
    const binding = isCeiling ? price < baseEq.p : price > baseEq.p;
    const rawQd = demandQuantityAtPrice(price);
    const rawQs = supplyQuantityAtPrice(price);
    const qd = binding ? rawQd : baseEq.q;
    const qs = binding ? rawQs : baseEq.q;
    const imbalance = binding ? Math.abs(qd - qs) : 0;
    return { isCeiling, binding, price, qd, qs, rawQd, rawQs, imbalance };
  }

  function drawHorizontalPriceLine(g, price, label) {
    const { ctx, x, y, maxQ } = g;
    ctx.save();
    ctx.strokeStyle = COLORS.regulation;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(x(0), y(price));
    ctx.lineTo(x(maxQ), y(price));
    ctx.stroke();
    ctx.fillStyle = COLORS.regulation;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x(2), y(price) - 17);
    ctx.restore();
  }

  function drawRestrictedPriceArea(g, outcome) {
    const { ctx, pad, plotW, plotH, y } = g;
    const regulatedY = y(outcome.price);
    const plotBottom = pad.top + plotH;
    const areaTop = outcome.isCeiling ? pad.top : regulatedY;
    const areaBottom = outcome.isCeiling ? regulatedY : plotBottom;
    const areaHeight = Math.max(0, areaBottom - areaTop);

    ctx.save();
    ctx.fillStyle = COLORS.restrictedArea;
    ctx.fillRect(pad.left, areaTop, plotW, areaHeight);
    ctx.restore();
  }

  function drawRestrictedCurveSegments(g, outcome) {
    const { ctx, pad, plotW, plotH, y } = g;
    const regulatedY = y(outcome.price);
    const plotBottom = pad.top + plotH;
    const areaTop = outcome.isCeiling ? pad.top : regulatedY;
    const areaBottom = outcome.isCeiling ? regulatedY : plotBottom;

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, areaTop, plotW, Math.max(0, areaBottom - areaTop));
    ctx.clip();
    drawDemand(g, BASE.demandIntercept, COLORS.old, false, 'D');
    drawSupply(g, BASE.supplyIntercept, COLORS.old, false, 'S');
    ctx.restore();
  }

  function drawRegulationGraph() {
    const canvas = $('#regulation-canvas');
    const g = graphMapper(canvas, 190, 105);
    drawAxes(g);
    drawDemand(g, BASE.demandIntercept, COLORS.demand, false, 'D');
    drawSupply(g, BASE.supplyIntercept, COLORS.supply, false, 'S');
    drawPoint(g, baseEq.q, baseEq.p, COLORS.equilibrium, 'E*');

    const outcome = regulationOutcome();
    if (outcome.binding) {
      drawRestrictedPriceArea(g, outcome);
      drawRestrictedCurveSegments(g, outcome);
    }
    drawHorizontalPriceLine(g, outcome.price, outcome.isCeiling ? '価格上限' : '価格下限');

    if (!outcome.binding) return;

    const leftQ = Math.min(outcome.qd, outcome.qs);
    const rightQ = Math.max(outcome.qd, outcome.qs);
    const y = g.y(outcome.price);

    // Qd / Qs の補助線
    g.ctx.save();
    g.ctx.strokeStyle = COLORS.old;
    g.ctx.lineWidth = 1.2;
    g.ctx.setLineDash([5, 5]);
    [outcome.qd, outcome.qs].forEach(q => {
      g.ctx.beginPath();
      g.ctx.moveTo(g.x(q), y);
      g.ctx.lineTo(g.x(q), g.y(0));
      g.ctx.stroke();
    });
    g.ctx.restore();

    // 不足・余剰の区間
    g.ctx.save();
    g.ctx.strokeStyle = COLORS.imbalanceStroke;
    g.ctx.fillStyle = COLORS.imbalance;
    g.ctx.lineWidth = 5;
    g.ctx.beginPath();
    g.ctx.moveTo(g.x(leftQ), y + 20);
    g.ctx.lineTo(g.x(rightQ), y + 20);
    g.ctx.stroke();
    const cap = 8;
    [leftQ, rightQ].forEach(q => {
      g.ctx.beginPath();
      g.ctx.moveTo(g.x(q), y + 20 - cap);
      g.ctx.lineTo(g.x(q), y + 20 + cap);
      g.ctx.stroke();
    });
    g.ctx.font = '800 12px system-ui, sans-serif';
    g.ctx.textAlign = 'center';
    g.ctx.fillStyle = COLORS.imbalanceStroke;
    g.ctx.fillText(
      `${outcome.isCeiling ? '不足' : '余剰'} = ${formatInteger(outcome.imbalance)}`,
      (g.x(leftQ) + g.x(rightQ)) / 2,
      y + 38
    );
    g.ctx.restore();

    drawPoint(g, outcome.qd, outcome.price, COLORS.demand, 'Qd');
    drawPoint(g, outcome.qs, outcome.price, COLORS.supply, 'Qs');
  }

  function updateRegulationText() {
    const o = regulationOutcome();
    $('#regulated-price-value').textContent = formatInteger(state.regulatedPrice);
    $('#reg-equilibrium-price').textContent = formatInteger(baseEq.p);
    $('#reg-price-metric').textContent = formatInteger(o.price);
    $('#reg-demand-quantity').textContent = formatInteger(o.qd);
    $('#reg-supply-quantity').textContent = formatInteger(o.qs);
    $('#imbalance-value').textContent = formatInteger(o.imbalance);
    $('#regulation-canvas').setAttribute(
      'aria-label',
      `価格規制グラフ。規制価格は${formatInteger(o.price)}、需要量は${formatInteger(o.qd)}、供給量は${formatInteger(o.qs)}です。`
    );

    const badge = $('#binding-badge');
    badge.textContent = o.binding ? '拘束力あり' : '拘束力なし';
    badge.classList.toggle('binding', o.binding);
    badge.classList.toggle('nonbinding', !o.binding);

    if (o.isCeiling) {
      $('#imbalance-label').textContent = '不足量 Qd − Qs';
      $('#regulation-rule').innerHTML = '価格上限は均衡価格より<strong>低い</strong>ときだけ拘束力を持ちます。低い価格では需要量が増え、供給量が減るため、不足が発生します。';
      if (o.binding) {
        $('#regulation-message-title').textContent = '価格上限が均衡価格より低いため、市場を拘束します。';
        $('#regulation-message-body').textContent = `価格を ${formatInteger(o.price)} に抑えると、需要量 ${formatInteger(o.qd)} が供給量 ${formatInteger(o.qs)} を上回り、不足 ${formatInteger(o.imbalance)} が発生します。`;
      } else {
        $('#regulation-message-title').textContent = '価格上限は均衡価格以上なので、市場を拘束しません。';
        $('#regulation-message-body').textContent = `市場はもともと均衡価格 ${formatInteger(baseEq.p)} で取引できるため、上限 ${formatInteger(o.price)} は実際の市場価格を変えません。`;
      }
    } else {
      $('#imbalance-label').textContent = '余剰量 Qs − Qd';
      $('#regulation-rule').innerHTML = '価格下限は均衡価格より<strong>高い</strong>ときだけ拘束力を持ちます。高い価格では供給量が増え、需要量が減るため、余剰が発生します。';
      if (o.binding) {
        $('#regulation-message-title').textContent = '価格下限が均衡価格より高いため、市場を拘束します。';
        $('#regulation-message-body').textContent = `価格を ${formatInteger(o.price)} 以上にすると、供給量 ${formatInteger(o.qs)} が需要量 ${formatInteger(o.qd)} を上回り、余剰 ${formatInteger(o.imbalance)} が発生します。`;
      } else {
        $('#regulation-message-title').textContent = '価格下限は均衡価格以下なので、市場を拘束しません。';
        $('#regulation-message-body').textContent = `市場はもともと均衡価格 ${formatInteger(baseEq.p)} で取引できるため、下限 ${formatInteger(o.price)} は実際の市場価格を変えません。`;
      }
    }
  }

  function scheduleRegulationGraph() {
    if (regulationDrawFrame) return;
    regulationDrawFrame = window.requestAnimationFrame(() => {
      regulationDrawFrame = 0;
      drawRegulationGraph();
    });
  }

  function refreshRegulation({ deferGraph = false } = {}) {
    updateRegulationText();
    if (deferGraph) scheduleRegulationGraph();
    else drawRegulationGraph();
  }

  function bindEvents() {
    $$('[data-group] button').forEach(button => {
      button.addEventListener('click', () => {
        setDirection(button.parentElement.dataset.group, button.dataset.value);
      });
    });

    $('#demand-magnitude').addEventListener('input', (e) => {
      state.demandMagnitude = Number(e.target.value);
      refreshShift({ deferGraph: true });
    });
    $('#supply-magnitude').addEventListener('input', (e) => {
      state.supplyMagnitude = Number(e.target.value);
      refreshShift({ deferGraph: true });
    });
    $$('[data-shift-preset]').forEach(button => {
      button.addEventListener('click', () => {
        state.demandDirection = Number(button.dataset.demandDirection);
        state.supplyDirection = Number(button.dataset.supplyDirection);
        state.demandMagnitude = Number(button.dataset.demandMagnitude);
        state.supplyMagnitude = Number(button.dataset.supplyMagnitude);
        $('#demand-magnitude').value = state.demandMagnitude;
        $('#supply-magnitude').value = state.supplyMagnitude;
        refreshShift();
      });
    });
    $('#tax-amount').addEventListener('input', (e) => {
      state.tax = Number(e.target.value);
      refreshTax();
    });

    $$('[data-tax-side]').forEach(button => {
      button.addEventListener('click', () => {
        state.taxSide = button.dataset.taxSide;
        updateChoiceButtons('[data-tax-side]', choice => choice === button);
        refreshTax();
      });
    });

    $$('[data-regulation-mode]').forEach(button => {
      button.addEventListener('click', () => {
        state.regulationMode = button.dataset.regulationMode;
        updateChoiceButtons('[data-regulation-mode]', choice => choice === button);
        refreshRegulation();
      });
    });

    $('#regulated-price').addEventListener('input', (e) => {
      state.regulatedPrice = Number(e.target.value);
      refreshRegulation({ deferGraph: true });
    });

    $('#shift-reset').addEventListener('click', () => {
      state.demandDirection = 0;
      state.supplyDirection = 0;
      state.demandMagnitude = 0;
      state.supplyMagnitude = 0;
      updateChoiceButtons('[data-group] button', button => button.dataset.value === '0');
      $('#demand-magnitude').value = 0;
      $('#supply-magnitude').value = 0;
      refreshShift();
    });

    $('#tax-reset').addEventListener('click', () => {
      state.tax = 0;
      state.taxSide = 'seller';
      $('#tax-amount').value = 0;
      updateChoiceButtons('[data-tax-side]', button => button.dataset.taxSide === 'seller');
      refreshTax();
    });

    $('#regulation-reset').addEventListener('click', () => {
      state.regulationMode = 'ceiling';
      state.regulatedPrice = 30;
      $('#regulated-price').value = 30;
      updateChoiceButtons(
        '[data-regulation-mode]',
        button => button.dataset.regulationMode === 'ceiling'
      );
      refreshRegulation();
    });

    window.addEventListener('resize', () => {
      if (resizeDrawFrame) return;
      resizeDrawFrame = window.requestAnimationFrame(() => {
        resizeDrawFrame = 0;
        const active = $('.tab-button.active')?.dataset.tab;
        if (active === 'tax') drawTaxGraph();
        else if (active === 'regulation') drawRegulationGraph();
        else drawShiftGraph();
      });
    });
  }

  setupTabs();
  bindEvents();
  refreshShift();
  refreshTax();
  refreshRegulation();
})();
