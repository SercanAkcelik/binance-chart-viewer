// Indicators module (EMA/RSI/MACD)
// Exposes globals on window: activeIndicators, buildOrUpdateIndicators, removeIndicator

(function () {
  // State for indicator series/panels
  window.activeIndicators = window.activeIndicators || { ema: false, rsi: false, macd: false, bb: false, vwap: false, ssl: false };
  window.ema20Series = window.ema20Series || null;
  window.ema50Series = window.ema50Series || null;
  window.ema200Series = window.ema200Series || null;
  window.rsiPanel = window.rsiPanel || null;
  window.rsiSeries = window.rsiSeries || null;
  window.rsiOverlaySeries = window.rsiOverlaySeries || null;
  window.macdPanel = window.macdPanel || null;
  window.macdSeries = window.macdSeries || null;
  window.macdSignalSeries = window.macdSignalSeries || null;
  window.macdHistSeries = window.macdHistSeries || null;
  window.bbUpperSeries = window.bbUpperSeries || null;
  window.bbMiddleSeries = window.bbMiddleSeries || null;
  window.bbLowerSeries = window.bbLowerSeries || null;
  window.vwapSeries = window.vwapSeries || null;
  
  // SSL Hybrid series
  window.sslBaselineSeries = window.sslBaselineSeries || null;
  window.sslSSL1Series = window.sslSSL1Series || null;
  window.sslSSL2Series = window.sslSSL2Series || null;
  window.sslExitSeries = window.sslExitSeries || null;
  window.sslUpperBandSeries = window.sslUpperBandSeries || null;
  window.sslLowerBandSeries = window.sslLowerBandSeries || null;
  window.sslUpperKeltnerSeries = window.sslUpperKeltnerSeries || null;
  window.sslLowerKeltnerSeries = window.sslLowerKeltnerSeries || null;

  function getPanelsContainer() {
    const chartEl = document.getElementById('realtimeChart');
    if (!chartEl) return null;
    const leftPanel = chartEl.closest('.left-panel') || chartEl.parentElement;
    if (!leftPanel) return chartEl.parentElement;
    let container = document.getElementById('indicatorPanels');
    if (!container) {
      container = document.createElement('div');
      container.id = 'indicatorPanels';
      container.style.width = '100%';
      container.style.display = 'block';
      container.style.margin = '8px 20px 0 20px';
      // chart container'ın hemen sonrasına ekle
      const chartContainer = chartEl.parentElement;
      if (chartContainer && chartContainer.parentElement) {
        chartContainer.parentElement.insertBefore(container, chartContainer.nextSibling);
      } else {
        leftPanel.appendChild(container);
      }
    }
    return container;
  }

  function calcRSI(values, period) {
    if (!Array.isArray(values) || values.length === 0) return [];
    const out = new Array(values.length).fill(50);
    let gains = 0, losses = 0;
    for (let i = 1; i <= period && i < values.length; i++) {
      const ch = values[i] - values[i - 1];
      if (ch >= 0) gains += ch; else losses -= ch;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    for (let i = period; i < values.length; i++) {
      const ch = values[i] - values[i - 1];
      const g = Math.max(ch, 0), l = Math.max(-ch, 0);
      avgGain = (avgGain * (period - 1) + g) / period;
      avgLoss = (avgLoss * (period - 1) + l) / period;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      out[i] = 100 - (100 / (1 + rs));
    }
    return out;
  }

  function calcMACD(values, fast = 12, slow = 26, signal = 9) {
    const emaCalc = (vals, p) => {
      const k = 2 / (p + 1);
      const res = [];
      let prev = vals[0];
      for (let i = 0; i < vals.length; i++) {
        const v = i === 0 ? vals[i] : (vals[i] - prev) * k + prev;
        res.push(v); prev = v;
      }
      return res;
    };
    const emaF = emaCalc(values, fast);
    const emaS = emaCalc(values, slow);
    const macd = values.map((_, i) => (emaF[i] ?? 0) - (emaS[i] ?? 0));
    const signalLine = emaCalc(macd, signal);
    const hist = macd.map((v, i) => v - (signalLine[i] ?? 0));
    return { macd, signal: signalLine, hist };
  }

  // ================= SSL HYBRID FUNCTIONS =================
  
  // SSL sinyalini normalize et (öncelik sırası: exit-cross > baseline entries > continuation)
  function normalizeSSLSignal(ssl) {
    const length = ssl.baseCrossLong.length;
    if (length === 0) return 'NONE';
    
    // Son sinyali bul (geriye doğru tara)
    for (let i = length - 1; i >= 0; i--) {
      // Exit sinyalleri (en yüksek öncelik)
      if (ssl.baseCrossLong[i]) {
        return 'BUY';
      }
      if (ssl.baseCrossShort[i]) {
        return 'SELL';
      }
      
      // Baseline entry sinyalleri
      if (ssl.baselineBuyEntry && ssl.baselineBuyEntry[i]) {
        return 'BUY';
      }
      if (ssl.baselineSellEntry && ssl.baselineSellEntry[i]) {
        return 'SELL';
      }
      
      // Continuation sinyalleri (en düşük öncelik)
      if (ssl.buyATR && ssl.buyATR[i]) {
        return 'BUY';
      }
      if (ssl.sellATR && ssl.sellATR[i]) {
        return 'SELL';
      }
    }
    
    return 'NONE';
  }
  
  // Güncel SSL sinyalini ekranda göster (SSL1 vs SSL2 çaprazına göre)
  function updateSSLSignalDisplay(ssl) {
    const signalBox = document.getElementById('sslSignalBox');
    const signalText = document.getElementById('sslSignalText');
    const signalTime = document.getElementById('sslSignalTime');

    if (!signalBox || !signalText || !signalTime) return;

    // Kutuyu göster
    signalBox.style.display = 'block';

    // En sondan başlayarak SSL1/SSL2 kesişimini baz al
    let lastIdx = -1;
    let lastType = null; // 'BUY' | 'SELL'
    for (let i = ssl.sslCrossBuy.length - 1; i >= 0; i--) {
      if (ssl.sslCrossBuy[i]) { lastIdx = i; lastType = 'BUY'; break; }
      if (ssl.sslCrossSell[i]) { lastIdx = i; lastType = 'SELL'; break; }
    }

    if (lastIdx !== -1 && lastType) {
      // Metin ve renkler
      if (lastType === 'BUY') {
        signalText.innerHTML = 'BUY';
        signalText.style.color = '#00c3ff';
        signalBox.style.borderColor = '#00c3ff';
        signalBox.style.boxShadow = '0 0 20px rgba(0, 195, 255, 0.3)';
      } else {
        signalText.innerHTML = 'SELL';
        signalText.style.color = '#ff0062';
        signalBox.style.borderColor = '#ff0062';
        signalBox.style.boxShadow = '0 0 20px rgba(255, 0, 98, 0.3)';
      }

      // Zamanı yaz
      const date = new Date(ssl.times[lastIdx] * 1000);
      const timeStr = date.toLocaleString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        day: '2-digit',
        month: '2-digit'
      });
      signalTime.textContent = timeStr;

      // Kaç bar geçti? (grafikteki son bar ile son sinyal barı farkı)
      try {
        const lastBarIdx = ssl.times.length - 1;
        const barsSince = lastBarIdx - lastIdx;
        const barsEl = document.getElementById('sslBarsSince');
        if (barsEl) {
          barsEl.textContent = barsSince >= 0 ? `${barsSince} bar önce` : '--';
        }
      } catch (e) {}
    } else {
      // Ok marker yoksa boş göster
      signalText.innerHTML = '--';
      signalText.style.color = '#868993';
      signalBox.style.borderColor = '#3a3e49';
      signalBox.style.boxShadow = 'none';
      signalTime.textContent = '--';
      const barsEl = document.getElementById('sslBarsSince');
      if (barsEl) barsEl.textContent = '--';
    }
  }
  
  // WMA (Weighted Moving Average)
  function calcWMA(values, period) {
    const result = [];
    const weights = [];
    for (let i = 1; i <= period; i++) weights.push(i);
    const weightSum = weights.reduce((a, b) => a + b, 0);
    
    for (let i = 0; i < values.length; i++) {
      if (i < period - 1) {
        result.push(null);
      } else {
        let sum = 0;
        for (let j = 0; j < period; j++) {
          sum += values[i - period + 1 + j] * weights[j];
        }
        result.push(sum / weightSum);
      }
    }
    return result;
  }
  
  // HMA (Hull Moving Average)
  function calcHMA(values, period) {
    const halfPeriod = Math.floor(period / 2);
    const sqrtPeriod = Math.floor(Math.sqrt(period));
    
    const wma1 = calcWMA(values, halfPeriod);
    const wma2 = calcWMA(values, period);
    
    const rawHMA = wma1.map((v, i) => v !== null && wma2[i] !== null ? 2 * v - wma2[i] : null);
    return calcWMA(rawHMA.map(v => v === null ? 0 : v), sqrtPeriod);
  }
  
  // EMA (already exists but reusable)
  function calcEMA(values, period) {
    const k = 2 / (period + 1);
    const result = [];
    let prev = values[0];
    for (let i = 0; i < values.length; i++) {
      const val = i === 0 ? values[i] : (values[i] - prev) * k + prev;
      result.push(val);
      prev = val;
    }
    return result;
  }
  
  // ATR Calculation
  function calcATR(candleData, period = 14) {
    const tr = [];
    for (let i = 0; i < candleData.length; i++) {
      if (i === 0) {
        tr.push(candleData[i].high - candleData[i].low);
      } else {
        const highLow = candleData[i].high - candleData[i].low;
        const highClose = Math.abs(candleData[i].high - candleData[i - 1].close);
        const lowClose = Math.abs(candleData[i].low - candleData[i - 1].close);
        tr.push(Math.max(highLow, highClose, lowClose));
      }
    }
    return calcEMA(tr, period);
  }
  
  // SSL Channel calculation
  function calcSSLChannel(highs, lows, closes, period = 60, useHMA = true) {
    const emaHigh = useHMA ? calcHMA(highs, period) : calcEMA(highs, period);
    const emaLow = useHMA ? calcHMA(lows, period) : calcEMA(lows, period);
    
    const hlv = [];
    const sslDown = [];
    const sslUp = [];
    
    for (let i = 0; i < closes.length; i++) {
      if (i === 0) {
        hlv.push(1);
      } else {
        if (closes[i] > emaHigh[i]) {
          hlv.push(1);
        } else if (closes[i] < emaLow[i]) {
          hlv.push(-1);
        } else {
          hlv.push(hlv[i - 1]);
        }
      }
      
      sslDown.push(hlv[i] < 0 ? emaHigh[i] : emaLow[i]);
      sslUp.push(hlv[i] < 0 ? emaLow[i] : emaHigh[i]);
    }
    
    return { sslDown, sslUp, hlv };
  }
  
  // Crossover detection (a crosses above b)
  function crossover(a, b) {
    const signals = [];
    for (let i = 0; i < a.length; i++) {
      if (i === 0) {
        signals.push(false);
      } else {
        // a[i-1] <= b[i-1] && a[i] > b[i]
        signals.push(a[i - 1] <= b[i - 1] && a[i] > b[i]);
      }
    }
    return signals;
  }
  
  // Crossunder detection (a crosses below b)
  function crossunder(a, b) {
    const signals = [];
    for (let i = 0; i < a.length; i++) {
      if (i === 0) {
        signals.push(false);
      } else {
        // a[i-1] >= b[i-1] && a[i] < b[i]
        signals.push(a[i - 1] >= b[i - 1] && a[i] < b[i]);
      }
    }
    return signals;
  }
  
  // SSL Hybrid calculation
  function calcSSLHybrid(candleData) {
    const highs = candleData.map(c => c.high);
    const lows = candleData.map(c => c.low);
    const closes = candleData.map(c => c.close);
    const opens = candleData.map(c => c.open);
    const times = candleData.map(c => c.time);
    
    // Parametreler (Pine Script'teki gibi)
    const ssl1Len = 60;
    const ssl2Len = 5;
    const exitLen = 15;
    const atrLen = 14;
    const atrMult = 1;
    const atrCrit = 0.9; // Continuation ATR Criteria
    const keltnMult = 0.2; // Keltner Channel Multiplier
    
    // ATR
    const atr = calcATR(candleData, atrLen);
    const upperBand = closes.map((c, i) => c + atr[i] * atrMult);
    const lowerBand = closes.map((c, i) => c - atr[i] * atrMult);
    
    // Baseline (HMA of close)
    const baseline = calcHMA(closes, ssl1Len);
    
    // Keltner Channel (Baseline için)
    const range = candleData.map((c, i) => {
      if (i === 0) return c.high - c.low;
      // True Range
      return Math.max(
        c.high - c.low,
        Math.abs(c.high - candleData[i-1].close),
        Math.abs(c.low - candleData[i-1].close)
      );
    });
    const rangema = calcEMA(range, ssl1Len);
    const upperKeltner = baseline.map((b, i) => b + rangema[i] * keltnMult);
    const lowerKeltner = baseline.map((b, i) => b - rangema[i] * keltnMult);
    
    // SSL1 (HMA)
    const ssl1 = calcSSLChannel(highs, lows, closes, ssl1Len, true);
    
    // SSL2 (EMA)
    const ssl2 = calcSSLChannel(highs, lows, closes, ssl2Len, false);
    
    // EXIT (HMA)
    const exit = calcSSLChannel(highs, lows, closes, exitLen, true);
    
    // ========== SIGNAL CALCULATIONS ==========
    
    // Exit Signals (Base Cross)
    const baseCrossLong = crossover(closes, exit.sslDown);
    const baseCrossShort = crossunder(closes, exit.sslDown);

    // SSL Channel Cross (SSL1 vs SSL2)
    const sslCrossBuy = crossover(ssl1.sslDown, ssl2.sslDown);
    const sslCrossSell = crossunder(ssl1.sslDown, ssl2.sslDown);
    
    // SSL2 Continuation Signals
    const upperHalf = closes.map((c, i) => c + atr[i] * atrCrit);
    const lowerHalf = closes.map((c, i) => c - atr[i] * atrCrit);
    
    const buyInATR = lowerHalf.map((lh, i) => lh < ssl2.sslDown[i]);
    const sellInATR = upperHalf.map((uh, i) => uh > ssl2.sslDown[i]);
    
    const buyCont = closes.map((c, i) => c > baseline[i] && c > ssl2.sslDown[i]);
    const sellCont = closes.map((c, i) => c < baseline[i] && c < ssl2.sslDown[i]);
    
    const buyATR = buyInATR.map((b, i) => b && buyCont[i]);
    const sellATR = sellInATR.map((s, i) => s && sellCont[i]);
    
    // Baseline Entry Signals
    const baselineBuyEntry = crossover(closes, upperKeltner);
    const baselineSellEntry = crossunder(closes, lowerKeltner);
    
    // Candle Size Violation (>1 ATR)
    const candleDiff = closes.map((c, i) => Math.abs(c - opens[i]));
    const atrViolation = candleDiff.map((diff, i) => diff > atr[i]);
    const inRange = upperBand.map((ub, i) => ub > baseline[i] && lowerBand[i] < baseline[i]);
    const candlesizeViolation = atrViolation.map((av, i) => av && inRange[i]);
    
    return {
      baseline,
      upperKeltner,
      lowerKeltner,
      ssl1: ssl1.sslDown,
      ssl2: ssl2.sslDown,
      exit: exit.sslDown,
      upperBand,
      lowerBand,
      times,
      // Signals
      baseCrossLong,
      baseCrossShort,
      buyATR,
      sellATR,
      baselineBuyEntry,
      baselineSellEntry,
      candlesizeViolation,
      sslCrossBuy,
      sslCrossSell
    };
  }

  // ================= EMA/RSI/MACD/BB/VWAP/SSL RENDERER =================
  window.buildOrUpdateIndicators = function buildOrUpdateIndicators(candleData, keys) {
    if (!Array.isArray(candleData) || candleData.length === 0 || !window.chart) return;
    const use = new Set((keys && keys.length ? keys : ['ema', 'rsi', 'macd', 'bb', 'vwap', 'ssl']));

    const closes = candleData.map(b => b.close);
    const times = candleData.map(b => b.time);

    // EMA — draw on main chart
    if (use.has('ema')) {
      if (!window.ema20Series) window.ema20Series = window.chart.addLineSeries({ color: '#F59E0B', lineWidth: 2 });
      if (!window.ema50Series) window.ema50Series = window.chart.addLineSeries({ color: '#10B981', lineWidth: 2 });
      if (!window.ema200Series) window.ema200Series = window.chart.addLineSeries({ color: '#6366F1', lineWidth: 2 });

      const kVal = (period) => {
        const k = 2 / (period + 1);
        const arr = [];
        let prev = closes[0];
        for (let i = 0; i < closes.length; i++) {
          const val = i === 0 ? closes[i] : (closes[i] - prev) * k + prev;
          arr.push({ time: times[i], value: val });
          prev = val;
        }
        return arr;
      };

      window.ema20Series.setData(kVal(20));
      window.ema50Series.setData(kVal(50));
      window.ema200Series.setData(kVal(200));
      window.activeIndicators.ema = true;
    }

    // RSI panel
    if (use.has('rsi')) {
      // Eğer chart objesi var ama DOM'da #rsiPanel yoksa yeniden oluştur
      if (window.rsiPanel && !document.getElementById('rsiPanel')) {
        try { window.rsiPanel.remove(); } catch (e) {}
        window.rsiPanel = null;
      }
      if (!window.rsiPanel || !document.getElementById('rsiPanel')) {
        const host = getPanelsContainer();
        // host bulunamazsa overlay moda geç
        if (!host) {
          if (!window.rsiOverlaySeries) {
            window.rsiOverlaySeries = window.chart.addLineSeries({ color: '#22D3EE', lineWidth: 2, priceScaleId: '' });
          }
          const rsiValues = calcRSI(closes, 14).map((v, i) => ({ time: times[i], value: v }));
          window.rsiOverlaySeries.setData(rsiValues);
          window.activeIndicators.rsi = true;
          return;
        }
        const rsiHost = document.createElement('div');
        rsiHost.id = 'rsiPanel';
        rsiHost.style.width = '100%';
        rsiHost.style.height = '120px';
        rsiHost.style.marginTop = '6px';
        host.appendChild(rsiHost);
        window.rsiPanel = LightweightCharts.createChart(rsiHost, {
          layout: { background: { color: '#1e1e2e' }, textColor: '#d1d4dc' },
          grid: { vertLines: { color: '#2a2e39' }, horzLines: { color: '#2a2e39' } },
          rightPriceScale: { borderColor: '#3a3e49' },
          timeScale: { borderColor: '#3a3e49', timeVisible: true, secondsVisible: false },
        });
        window.rsiSeries = window.rsiPanel.addLineSeries({ color: '#22D3EE', lineWidth: 2 });
        window.rsiPanel.addLineSeries({ color: 'rgba(255,255,255,0.15)' }).setData(times.map(t => ({ time: t, value: 30 })));
        window.rsiPanel.addLineSeries({ color: 'rgba(255,255,255,0.15)' }).setData(times.map(t => ({ time: t, value: 70 })));
      }
      const rsiValues = calcRSI(closes, 14).map((v, i) => ({ time: times[i], value: v }));
      if (window.rsiSeries) {
        window.rsiSeries.setData(rsiValues);
        try { window.rsiPanel.timeScale().fitContent(); } catch (e) {}
      }
      window.activeIndicators.rsi = true;
    }

    // MACD panel
    if (use.has('macd')) {
      if (window.macdPanel && !document.getElementById('macdPanel')) {
        try { window.macdPanel.remove(); } catch (e) {}
        window.macdPanel = null;
      }
      if (!window.macdPanel || !document.getElementById('macdPanel')) {
        const host = getPanelsContainer();
        if (!host) return;
        const macdHost = document.createElement('div');
        macdHost.id = 'macdPanel';
        macdHost.style.width = '100%';
        macdHost.style.height = '140px';
        macdHost.style.marginTop = '6px';
        host.appendChild(macdHost);
        window.macdPanel = LightweightCharts.createChart(macdHost, {
          layout: { background: { color: '#1e1e2e' }, textColor: '#d1d4dc' },
          grid: { vertLines: { color: '#2a2e39' }, horzLines: { color: '#2a2e39' } },
          rightPriceScale: { borderColor: '#3a3e49' },
          timeScale: { borderColor: '#3a3e49', timeVisible: true, secondsVisible: false },
        });
        window.macdSeries = window.macdPanel.addLineSeries({ color: '#FB7185', lineWidth: 2 });
        window.macdSignalSeries = window.macdPanel.addLineSeries({ color: '#FDE047', lineWidth: 2 });
        window.macdHistSeries = window.macdPanel.addHistogramSeries({ color: '#94A3B8', priceScaleId: 'right' });
      }
      const macdObj = calcMACD(closes, 12, 26, 9);
      if (window.macdSeries) window.macdSeries.setData(macdObj.macd.map((v, i) => ({ time: times[i], value: v })));
      if (window.macdSignalSeries) window.macdSignalSeries.setData(macdObj.signal.map((v, i) => ({ time: times[i], value: v })));
      if (window.macdHistSeries) window.macdHistSeries.setData(macdObj.hist.map((v, i) => ({ time: times[i], value: v })));
      try { window.macdPanel.timeScale().fitContent(); } catch (e) {}
      window.activeIndicators.macd = true;
    }

    // ------------------------------------------------------------------
    // 4) Bollinger Bands (BB) 20, 2 σ  [ÜST/ORTA/ALT]
    // ------------------------------------------------------------------
    if (use.has('bb')) {
      if (!window.bbUpperSeries) window.bbUpperSeries = window.chart.addLineSeries({ color: '#ef5350', lineWidth: 1 });
      if (!window.bbMiddleSeries) window.bbMiddleSeries = window.chart.addLineSeries({ color: '#cbd5e1', lineWidth: 1 });
      if (!window.bbLowerSeries) window.bbLowerSeries = window.chart.addLineSeries({ color: '#10b981', lineWidth: 1 });

      const period = 20; const mult = 2;
      const sma = [];
      const std = [];
      for (let i = 0; i < closes.length; i++) {
        if (i < period - 1) { sma.push(null); std.push(null); continue; }
        let sum = 0; for (let j = i - period + 1; j <= i; j++) sum += closes[j];
        const mean = sum / period; sma.push(mean);
        let ss = 0; for (let j = i - period + 1; j <= i; j++) ss += Math.pow(closes[j] - mean, 2);
        std.push(Math.sqrt(ss / period));
      }
      const upper = sma.map((m, i) => (m == null ? null : m + mult * std[i]));
      const lower = sma.map((m, i) => (m == null ? null : m - mult * std[i]));
      window.bbUpperSeries.setData(upper.map((v, i) => v == null ? { time: times[i], value: NaN } : { time: times[i], value: v }));
      window.bbMiddleSeries.setData(sma.map((v, i) => v == null ? { time: times[i], value: NaN } : { time: times[i], value: v }));
      window.bbLowerSeries.setData(lower.map((v, i) => v == null ? { time: times[i], value: NaN } : { time: times[i], value: v }));
      window.activeIndicators.bb = true;
    }

    // ------------------------------------------------------------------
    // 5) VWAP (Cumulative Typical Price * Volume / Cumulative Volume)
    // Not: volume verisi window.volumeData üzerinden aktarılır
    // ------------------------------------------------------------------
    if (use.has('vwap')) {
      if (!window.vwapSeries) window.vwapSeries = window.chart.addLineSeries({ color: '#f59e0b', lineWidth: 2 });
      const volMap = new Map();
      if (Array.isArray(window.volumeData)) {
        window.volumeData.forEach(v => volMap.set(v.time, v.value));
      }
      let cumPV = 0, cumV = 0;
      const vwapData = times.map((t, i) => {
        const tp = (candleData[i].high + candleData[i].low + candleData[i].close) / 3;
        const v = volMap.get(t) || 0;
        cumPV += tp * v;
        cumV += v;
        const val = cumV > 0 ? (cumPV / cumV) : tp;
        return { time: t, value: val };
      });
      window.vwapSeries.setData(vwapData);
      window.activeIndicators.vwap = true;
    }

    // ------------------------------------------------------------------
    // 6) SSL HYBRID
    // ------------------------------------------------------------------
    if (use.has('ssl')) {
      const ssl = calcSSLHybrid(candleData);
      
      // Baseline (Kalın gri çizgi)
      if (!window.sslBaselineSeries) {
        window.sslBaselineSeries = window.chart.addLineSeries({ 
          color: '#9CA3AF', 
          lineWidth: 3,
          title: 'SSL Baseline'
        });
      }
      
      // SSL1 (Yeşil çizgi)
      if (!window.sslSSL1Series) {
        window.sslSSL1Series = window.chart.addLineSeries({ 
          color: '#10B981', 
          lineWidth: 2,
          title: 'SSL1'
        });
      }
      
      // SSL2 (Mor çizgi - continuation)
      if (!window.sslSSL2Series) {
        window.sslSSL2Series = window.chart.addLineSeries({ 
          color: '#8B5CF6', 
          lineWidth: 2,
          title: 'SSL2 (Continuation)'
        });
      }
      
      // Exit (Turuncu çizgi)
      if (!window.sslExitSeries) {
        window.sslExitSeries = window.chart.addLineSeries({ 
          color: '#F59E0B', 
          lineWidth: 2,
          title: 'SSL Exit'
        });
      }
      
      // ATR Bands (Beyaz kesikli çizgiler)
      if (!window.sslUpperBandSeries) {
        window.sslUpperBandSeries = window.chart.addLineSeries({ 
          color: 'rgba(255, 255, 255, 0.4)', 
          lineWidth: 1,
          lineStyle: 2, // dashed
          title: 'Upper ATR'
        });
      }
      
      if (!window.sslLowerBandSeries) {
        window.sslLowerBandSeries = window.chart.addLineSeries({ 
          color: 'rgba(255, 255, 255, 0.4)', 
          lineWidth: 1,
          lineStyle: 2, // dashed
          title: 'Lower ATR'
        });
      }
      
      // Keltner Channels (Baseline için)
      if (!window.sslUpperKeltnerSeries) {
        window.sslUpperKeltnerSeries = window.chart.addLineSeries({ 
          color: 'rgba(59, 130, 246, 0.3)', 
          lineWidth: 1,
          lineStyle: 2,
          title: 'Upper Keltner'
        });
      }
      
      if (!window.sslLowerKeltnerSeries) {
        window.sslLowerKeltnerSeries = window.chart.addLineSeries({ 
          color: 'rgba(59, 130, 246, 0.3)', 
          lineWidth: 1,
          lineStyle: 2,
          title: 'Lower Keltner'
        });
      }
      
      // Verileri formatlayıp grafiklere set et
      const formatSSLData = (arr, times) => {
        return arr.map((val, i) => ({
          time: times[i],
          value: val === null || val === undefined || isNaN(val) ? null : val
        })).filter(item => item.value !== null);
      };
      
      window.sslBaselineSeries.setData(formatSSLData(ssl.baseline, ssl.times));
      window.sslSSL1Series.setData(formatSSLData(ssl.ssl1, ssl.times));
      window.sslSSL2Series.setData(formatSSLData(ssl.ssl2, ssl.times));
      window.sslExitSeries.setData(formatSSLData(ssl.exit, ssl.times));
      window.sslUpperBandSeries.setData(formatSSLData(ssl.upperBand, ssl.times));
      window.sslLowerBandSeries.setData(formatSSLData(ssl.lowerBand, ssl.times));
      window.sslUpperKeltnerSeries.setData(formatSSLData(ssl.upperKeltner, ssl.times));
      window.sslLowerKeltnerSeries.setData(formatSSLData(ssl.lowerKeltner, ssl.times));
      
      // ========== SIGNALS (MARKERS) ==========
      const markers = [];
      for (let i = 0; i < ssl.sslCrossBuy.length; i++) {
        if (ssl.sslCrossBuy[i]) {
          markers.push({
            time: ssl.times[i],
            position: 'belowBar',
            color: '#00c3ff',
            shape: 'arrowUp',
            text: 'BUY'
          });
        }
        if (ssl.sslCrossSell[i]) {
          markers.push({
            time: ssl.times[i],
            position: 'aboveBar',
            color: '#ff0062',
            shape: 'arrowDown',
            text: 'SELL'
          });
        }
      }
      
      // Markers'ı candlestick serisine ekle
      if (window.candlestickSeries) {
        try {
          window.candlestickSeries.setMarkers(markers);
          console.log(`✅ SSL Hybrid: ${markers.length} sinyal eklendi (${ssl.sslCrossBuy.filter(x=>x).length} BUY, ${ssl.sslCrossSell.filter(x=>x).length} SELL)`);
        } catch (e) {
          console.error('❌ SSL Hybrid marker hatası:', e);
        }
      }
      
      // ========== GÜNCEL SİNYALİ EKRANDA GÖSTER ==========
      updateSSLSignalDisplay(ssl);
      
      window.activeIndicators.ssl = true;
    }
  };

  window.removeIndicator = function removeIndicator(key) {
    if (key === 'ema') {
      if (window.ema20Series) { try { window.chart.removeSeries(window.ema20Series); } catch (e) {} window.ema20Series = null; }
      if (window.ema50Series) { try { window.chart.removeSeries(window.ema50Series); } catch (e) {} window.ema50Series = null; }
      if (window.ema200Series) { try { window.chart.removeSeries(window.ema200Series); } catch (e) {} window.ema200Series = null; }
      window.activeIndicators.ema = false;
    } else if (key === 'rsi') {
      if (window.rsiPanel) { try { window.rsiPanel.remove(); } catch (e) {} }
      const host = document.getElementById('rsiPanel');
      if (host && host.parentElement) host.parentElement.removeChild(host);
      if (window.rsiOverlaySeries) { try { window.chart.removeSeries(window.rsiOverlaySeries); } catch (e) {} window.rsiOverlaySeries = null; }
      window.rsiPanel = null; window.rsiSeries = null; window.activeIndicators.rsi = false;
    } else if (key === 'macd') {
      if (window.macdPanel) { try { window.macdPanel.remove(); } catch (e) {} }
      const host = document.getElementById('macdPanel');
      if (host && host.parentElement) host.parentElement.removeChild(host);
      window.macdPanel = null; window.macdSeries = null; window.macdSignalSeries = null; window.macdHistSeries = null; window.activeIndicators.macd = false;
    } else if (key === 'bb') {
      if (window.bbUpperSeries) { try { window.chart.removeSeries(window.bbUpperSeries); } catch (e) {} window.bbUpperSeries = null; }
      if (window.bbMiddleSeries) { try { window.chart.removeSeries(window.bbMiddleSeries); } catch (e) {} window.bbMiddleSeries = null; }
      if (window.bbLowerSeries) { try { window.chart.removeSeries(window.bbLowerSeries); } catch (e) {} window.bbLowerSeries = null; }
      window.activeIndicators.bb = false;
    } else if (key === 'vwap') {
      if (window.vwapSeries) { try { window.chart.removeSeries(window.vwapSeries); } catch (e) {} window.vwapSeries = null; }
      window.activeIndicators.vwap = false;
    } else if (key === 'ssl') {
      // SSL Hybrid'i kaldır
      if (window.sslBaselineSeries) { try { window.chart.removeSeries(window.sslBaselineSeries); } catch (e) {} window.sslBaselineSeries = null; }
      if (window.sslSSL1Series) { try { window.chart.removeSeries(window.sslSSL1Series); } catch (e) {} window.sslSSL1Series = null; }
      if (window.sslSSL2Series) { try { window.chart.removeSeries(window.sslSSL2Series); } catch (e) {} window.sslSSL2Series = null; }
      if (window.sslExitSeries) { try { window.chart.removeSeries(window.sslExitSeries); } catch (e) {} window.sslExitSeries = null; }
      if (window.sslUpperBandSeries) { try { window.chart.removeSeries(window.sslUpperBandSeries); } catch (e) {} window.sslUpperBandSeries = null; }
      if (window.sslLowerBandSeries) { try { window.chart.removeSeries(window.sslLowerBandSeries); } catch (e) {} window.sslLowerBandSeries = null; }
      if (window.sslUpperKeltnerSeries) { try { window.chart.removeSeries(window.sslUpperKeltnerSeries); } catch (e) {} window.sslUpperKeltnerSeries = null; }
      if (window.sslLowerKeltnerSeries) { try { window.chart.removeSeries(window.sslLowerKeltnerSeries); } catch (e) {} window.sslLowerKeltnerSeries = null; }
      
      // Marker'ları temizle
      if (window.candlestickSeries) {
        try {
          window.candlestickSeries.setMarkers([]);
        } catch (e) {}
      }
      
      // Sinyal kutusunu gizle
      const signalBox = document.getElementById('sslSignalBox');
      if (signalBox) signalBox.style.display = 'none';
      
      window.activeIndicators.ssl = false;
    }
  };
})();


