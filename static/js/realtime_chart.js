// Real-Time Binance Chart with Lightweight Charts
// CSP Compliant - No inline scripts

// Global variables
let chart = null;
let volumeChart = null;
let candlestickSeries = null;
let volumeSeries = null;
let currentSymbol = 'BTCUSDT';
// Make currentSymbol globally accessible
window.currentSymbol = currentSymbol;
let currentInterval = '1m';
let lastCandleTime = 0;
let updateInterval = null;
let serverTimeOffset = 0; // Binance server time - local time
let isInitialized = false;
let reconnectAttempts = 0;
let maxReconnectAttempts = 5;
let searchTimeout = null;
let volumeData = []; // Store volume data for tooltip
let watchlistUpdateInterval = null; // Watchlist auto update
let useWebSocket = false; // WebSocket kullan (false yaparsanız eski REST API'ye döner)

// Sinyal gönderme için global değişkenler - DELEGATED TO signal_handler.js
// Bu değişkenler artık signal_handler.js'de tanımlı

let klineWS = null; // Binance kline WebSocket
let klineReconnectDelay = 1000;
let klineMaxReconnectDelay = 30000;
let klineReconnectAttempts = 0;
let watchlistWS = null; // Watchlist için combined ticker WS
let watchlistDelegationSet = false; // click delegation guard
let watchlistReconnectDelay = 1000;
let watchlistReconnectAttempts = 0;
let watchlistMaxReconnectDelay = 30000;
let lastLoadedCandleData = [];
let lastLogicalRange = null;
let rangeSaveTimer = null; // debounce timer for saving visible range
let suppressRangeSave = false; // avoid feedback when we set range programmatically

// Interval mappings (in milliseconds)
const intervalMs = {
    '1m': 60 * 1000,
    '3m': 3 * 60 * 1000,
    '5m': 5 * 60 * 1000,
    '15m': 15 * 60 * 1000,
    '30m': 30 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '4h': 4 * 60 * 60 * 1000,
    '1d': 24 * 60 * 60 * 1000
};

// Chart Manager - Modüler yapı
const ChartManager = {
    // Bar spacing configuration
    getBarSpacing(interval) {
        const spacingMap = {
            '1m': 10, '3m': 12, '5m': 14, '15m': 16,  // Düşük zaman dilimleri için artırıldı (mumlar daha büyük)
            '30m': 18, '1h': 20, '4h': 24, '1d': 28
        };
        return spacingMap[interval] || 12;
    },

    getMinBarSpacing(interval) {
        const minSpacingMap = {
            '1m': 5, '3m': 6, '5m': 7, '15m': 8,  // Minimum mum genişliği artırıldı
            '30m': 9, '1h': 10, '4h': 12, '1d': 14
        };
        return minSpacingMap[interval] || 6;
    },

    // Optimized time formatter
    formatTimeLabel(time, interval) {
        const date = new Date(time * 1000);
        const now = new Date();
        const isToday = date.toDateString() === now.toDateString();
        
        switch (interval) {
            case '1m':
            case '3m':
            case '5m':
                return isToday 
                    ? date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false })
                    : date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' }) + ' ' + 
                      date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false });
            
            case '15m':
            case '30m':
                return isToday
                    ? date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false })
                    : date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' }) + ' ' +
                      date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false });
            
            case '1h':
            case '4h':
                return date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: '2-digit' }) + ' ' +
                       date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false });
            
            default:
                return date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
        }
    },

    // Dynamic scale margins
    getScaleMargins(interval) {
        const isShortInterval = ['1m', '3m', '5m'].includes(interval);
        const isMediumInterval = ['15m', '30m'].includes(interval);
        
        return {
            candlestick: {
                top: 0.1,
                bottom: isShortInterval ? 0.5 : isMediumInterval ? 0.45 : 0.4
            },
            volume: {
                top: isShortInterval ? 0.8 : isMediumInterval ? 0.75 : 0.7,
                bottom: 0.0
            }
        };
    }
};

// Initialize chart
function initChart() {
    const container = document.getElementById('realtimeChart');
    
    chart = LightweightCharts.createChart(container, {
        width: container.clientWidth,
        height: container.clientHeight,
        layout: {
            background: { color: '#1e1e2e' },
            textColor: '#d1d4dc',
        },
        grid: {
            vertLines: { color: '#2a2e39' },
            horzLines: { color: '#2a2e39' },
        },
        crosshair: {
            mode: LightweightCharts.CrosshairMode.Normal,
        },
        rightPriceScale: {
            borderColor: '#3a3e49',
            visible: true,
            autoScale: true,
        },
        timeScale: {
            borderColor: '#3a3e49',
            visible: true,
            timeVisible: true,
            secondsVisible: false,
            rightOffset: 10,
            barSpacing: ChartManager.getBarSpacing(currentInterval),
            minBarSpacing: ChartManager.getMinBarSpacing(currentInterval),
            fixLeftEdge: false,
            lockVisibleTimeRangeOnResize: false,
            rightBarStaysOnScroll: true,
            tickMarkFormatter: (time, tickMarkType, locale) => ChartManager.formatTimeLabel(time, currentInterval)
        },
    });
    // Expose chart to other scripts (indikator.js expects window.chart)
    try { window.chart = chart; } catch (e) {}
    try {
        chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
            if (suppressRangeSave) return;
            clearTimeout(rangeSaveTimer);
            rangeSaveTimer = setTimeout(() => {
                lastLogicalRange = range;
            }, 120);
        });
    } catch (e) {}

    // Get dynamic scale margins
    const margins = ChartManager.getScaleMargins(currentInterval);
    
    // Candlestick series on main price scale
    candlestickSeries = chart.addCandlestickSeries({
        upColor: '#00ff88',
        downColor: '#ff4444',
        borderUpColor: '#00ff88',
        borderDownColor: '#ff4444',
        wickUpColor: '#00ff88',
        wickDownColor: '#ff4444',
        priceScaleId: 'right',
        priceFormat: {
            type: 'price',
            precision: 8,  // Küçük coinler için 8 decimal (0.00000123)
            minMove: 0.00000001,  // En küçük fiyat hareketi
        },
    });
    
    // Expose candlestickSeries to other scripts (indikator.js needs it for markers)
    window.candlestickSeries = candlestickSeries;

    // Volume series on separate scale
    volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
        scaleMargins: margins.volume
    });

    // Configure volume price scale
    chart.priceScale('volume').applyOptions({
        scaleMargins: margins.volume
    });

    // Optimized resize handler - only ResizeObserver
    const resizeHandler = () => {
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (width > 0 && height > 0) {
            chart.applyOptions({ 
                width: width,
                height: height,
                timeScale: {
                    visible: true,
                    timeVisible: true,
                    barSpacing: ChartManager.getBarSpacing(currentInterval),
                    minBarSpacing: ChartManager.getMinBarSpacing(currentInterval)
                }
            });
            
            // Restore last range if exists
            if (lastLogicalRange) {
                suppressRangeSave = true;
                chart.timeScale().setVisibleLogicalRange(lastLogicalRange);
                setTimeout(() => { suppressRangeSave = false; }, 50);
            }
        }
    };

    // Use only ResizeObserver for better performance
    const resizeObserver = new ResizeObserver(resizeHandler);
    resizeObserver.observe(container);

	// Ayrı chart senkronizasyonu kaldırıldı (tek chart kullanıyoruz)


    // Subscribe to crosshair move for tooltip (THROTTLED - 16ms = 60fps)
    const throttledTooltipUpdate = window.rafThrottle ? window.rafThrottle((param) => {
        if (param.time && param.seriesData.size > 0) {
            const data = param.seriesData.get(candlestickSeries);
            if (data) {
                updateTooltip(data, param.point);
            }
        } else {
            hideTooltip();
        }
    }) : (param) => {
        if (param.time && param.seriesData.size > 0) {
            const data = param.seriesData.get(candlestickSeries);
            if (data) {
                updateTooltip(data, param.point);
            }
        } else {
            hideTooltip();
        }
    };
    
    chart.subscribeCrosshairMove(throttledTooltipUpdate);

    // Prevent extreme zoom that breaks layout
    try {
        chart.timeScale().applyOptions({
            visible: true,
            timeVisible: true,
            secondsVisible: false,
            minBarSpacing: 2,
            fixLeftEdge: false,
            lockVisibleTimeRangeOnResize: false,
            shiftVisibleRangeOnNewBar: true,
            rightBarStaysOnScroll: true,
            // Update time formatting when interval changes
            tickMarkFormatter: (time, tickMarkType, locale) => {
                const date = new Date(time * 1000);
                const now = new Date();
                const isToday = date.toDateString() === now.toDateString();
                
                // Format based on current interval
                if (currentInterval === '1m' || currentInterval === '3m' || currentInterval === '5m') {
                    // For short intervals, show time with date if not today
                    if (isToday) {
                        return date.toLocaleTimeString('tr-TR', { 
                            hour: '2-digit', 
                            minute: '2-digit',
                            hour12: false 
                        });
                    } else {
                        return date.toLocaleDateString('tr-TR', { 
                            day: '2-digit', 
                            month: 'short' 
                        }) + ' ' + date.toLocaleTimeString('tr-TR', { 
                            hour: '2-digit', 
                            minute: '2-digit',
                            hour12: false 
                        });
                    }
                } else if (currentInterval === '15m' || currentInterval === '30m') {
                    // For medium intervals, show time with hour markers
                    if (isToday) {
                        return date.toLocaleTimeString('tr-TR', { 
                            hour: '2-digit', 
                            minute: '2-digit',
                            hour12: false 
                        });
                    } else {
                        return date.toLocaleDateString('tr-TR', { 
                            day: '2-digit', 
                            month: 'short' 
                        }) + ' ' + date.toLocaleTimeString('tr-TR', { 
                            hour: '2-digit', 
                            minute: '2-digit',
                            hour12: false 
                        });
                    }
                } else if (currentInterval === '1h' || currentInterval === '4h') {
                    // For hourly intervals, show date and time
                    return date.toLocaleDateString('tr-TR', { 
                        day: '2-digit', 
                        month: 'short',
                        year: '2-digit'
                    }) + ' ' + date.toLocaleTimeString('tr-TR', { 
                        hour: '2-digit', 
                        minute: '2-digit',
                        hour12: false 
                    });
                } else {
                    // For daily and higher intervals, show full date
                    return date.toLocaleDateString('tr-TR', { 
                        day: '2-digit', 
                        month: 'short',
                        year: 'numeric'
                    });
                }
            }
        });
    } catch (e) {}

    console.log('[OK] Grafik baslatildi');
}

// Sync with Binance server time
async function syncServerTime() {
    try {
        const response = await fetch('/api/server_time');
        const data = await response.json();
        
        if (data.serverTime) {
            const localTime = Date.now();
            serverTimeOffset = data.serverTime - localTime;
            console.log(`[TIME] Sunucu zamani senkronize edildi. Fark: ${serverTimeOffset}ms`);
            return true;
        }
    } catch (error) {
        console.error('❌ Sunucu zamanı senkronize edilemedi:', error);
    }
    return false;
}

// Get current Binance server time
function getServerTime() {
    return Date.now() + serverTimeOffset;
}

// Load initial 1000 candles
async function loadInitialCandles() {
    updateStatus('loading', '1000 mum yükleniyor...');
    
    try {
        const url = `/api/klines?symbol=${currentSymbol}&interval=${currentInterval}&limit=1000`;
        console.log(`📥 İlk veri alınıyor: ${url}`);
        
        const response = await fetch(url);
        
        // Detaylı hata kontrolü
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            
            // Geçersiz sembol hatası
            if (response.status === 400 && errorData.error) {
                const errorMsg = `❌ ${errorData.error}`;
                console.error(errorMsg, errorData.detail || '');
                updateStatus('disconnected', errorData.error);
                
                // Kullanıcıya bildirim göster
                if (typeof showNotification === 'function') {
                    showNotification('error', errorData.error, errorData.detail);
                }
                
                throw new Error(errorData.error);
            }
            
            // Veri bulunamadı hatası
            if (response.status === 404 && errorData.error) {
                console.error(`❌ ${errorData.error}`);
                updateStatus('disconnected', errorData.error);
                throw new Error(errorData.error);
            }
            
            // Diğer hatalar
            const errorMsg = errorData.error || `HTTP ${response.status}: ${response.statusText}`;
            console.error(`❌ API Hatası:`, errorMsg);
            throw new Error(errorMsg);
        }
        
        const klines = await response.json();
        
        // Hata nesnesi döndü mü kontrol et
        if (klines.error) {
            throw new Error(klines.error);
        }
        
        if (!klines || klines.length === 0) {
            throw new Error(`${currentSymbol} için veri bulunamadı`);
        }
        
        console.log(`✅ [OK] ${klines.length} mum yüklendi`);
        
        // Process and display candles
        const candleData = [];
        volumeData = []; // Reset global volume data
        
        klines.forEach(k => {
            const time = Math.floor(k[0] / 1000); // Convert to seconds
            const open = parseFloat(k[1]);
            const high = parseFloat(k[2]);
            const low = parseFloat(k[3]);
            const close = parseFloat(k[4]);
            const volume = parseFloat(k[5]);
            
            candleData.push({
                time: time,
                open: open,
                high: high,
                low: low,
                close: close
            });
            
            volumeData.push({
                time: time,
                value: volume,
                color: close >= open ? 'rgba(0, 255, 136, 0.5)' : 'rgba(255, 68, 68, 0.5)'
            });
        });
        
        // Set data to chart
        candlestickSeries.setData(candleData);
        volumeSeries.setData(volumeData);

        // Store for on-demand indicators (default: off)
        try { lastLoadedCandleData = candleData; } catch (e) {}
        
        // Store last candle time
        lastCandleTime = klines[klines.length - 1][0];
        
        // Update stats with 24h ticker data
        await updateStatsWithTicker();
        
        // Fit content
        chart.timeScale().fitContent();
        
        updateStatus('connected', 'Canlı');
        isInitialized = true;
        reconnectAttempts = 0;
        
        return true;
    } catch (error) {
        console.error('❌ İlk mumlar yüklenemedi:', error);
        updateStatus('disconnected', `Hata: ${error.message}`);
        return false;
    }
}

// Update chart with new/updated candle
async function updateChart() {
    if (!isInitialized) {
        console.log('⏸️ Grafik henüz başlatılmadı');
        return;
    }
    
    try {
        // ÖNCE stats'ı güncelle (her zaman)
        await updateStatsWithTicker();
        
        // Calculate start time for the next candle
        const startTime = lastCandleTime + 1;
        
        const url = `/api/klines?symbol=${currentSymbol}&interval=${currentInterval}&limit=2&startTime=${startTime}`;
        
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const klines = await response.json();
        
        if (!klines || klines.length === 0) {
            // No new data yet, but stats already updated
            return;
        }
        
        console.log(`📊 Received ${klines.length} candle(s)`);
        
        // Process each candle
        klines.forEach(k => {
            const time = Math.floor(k[0] / 1000);
            const open = parseFloat(k[1]);
            const high = parseFloat(k[2]);
            const low = parseFloat(k[3]);
            const close = parseFloat(k[4]);
            const volume = parseFloat(k[5]);
            
            const candleData = {
                time: time,
                open: open,
                high: high,
                low: low,
                close: close
            };
            
            const volumeDataPoint = {
                time: time,
                value: volume,
                color: close >= open ? 'rgba(0, 255, 136, 0.5)' : 'rgba(255, 68, 68, 0.5)'
            };
            
            // Update or append
            candlestickSeries.update(candleData);
            volumeSeries.update(volumeDataPoint);
            
            // Update global volume data
            const existingIndex = volumeData.findIndex(v => v.time === time);
            if (existingIndex !== -1) {
                volumeData[existingIndex] = volumeDataPoint;
            } else {
                volumeData.push(volumeDataPoint);
            }
            
            // Update last candle time
            if (k[0] > lastCandleTime) {
                lastCandleTime = k[0];
            }
        });
        
        // Reset reconnect attempts on success
        reconnectAttempts = 0;
        
        // Real-time update of indicators (recompute last N only)
        // Göstergeler açık değilse otomatik güncellemeyelim; sadece veriyi saklayalım
        try { 
            lastLoadedCandleData = (lastLoadedCandleData && lastLoadedCandleData.length) ? lastLoadedCandleData : []; 
            
            // Yeni mum verilerini lastLoadedCandleData'ya ekle
            klines.forEach(k => {
                const time = Math.floor(k[0] / 1000);
                const open = parseFloat(k[1]);
                const high = parseFloat(k[2]);
                const low = parseFloat(k[3]);
                const close = parseFloat(k[4]);
                const volume = parseFloat(k[5]);
                
                const candleData = {
                    time: time,
                    open: open,
                    high: high,
                    low: low,
                    close: close,
                    volume: volume
                };
                
                // Mevcut veriyi güncelle veya yeni ekle
                const existingIndex = lastLoadedCandleData.findIndex(c => c.time === time);
                if (existingIndex !== -1) {
                    lastLoadedCandleData[existingIndex] = candleData;
                } else {
                    lastLoadedCandleData.push(candleData);
                }
            });
            
            // Aktif göstergeleri güncelle
            if (window.activeIndicators) {
                const keys = Object.entries(window.activeIndicators).filter(([k,v]) => v).map(([k]) => k);
                if (keys.length && typeof window.buildOrUpdateIndicators === 'function') {
                    window.buildOrUpdateIndicators(lastLoadedCandleData, keys);
                }
            }
        } catch (e) {
            console.error('Indicator update error:', e);
        }
        
    } catch (error) {
        console.error('❌ Update failed:', error);
        handleUpdateError();
    }
}

// Handle update errors with reconnection logic
function handleUpdateError() {
    reconnectAttempts++;
    
    if (reconnectAttempts >= maxReconnectAttempts) {
        updateStatus('disconnected', `Bağlantı kesildi. Yeniden bağlanılıyor...`);
        
        // Stop current updates
        if (updateInterval) {
            clearInterval(updateInterval);
            updateInterval = null;
        }
        
        // Try to reinitialize after 5 seconds
        setTimeout(async () => {
            console.log('🔄 Yeniden bağlanmaya çalışılıyor...');
            reconnectAttempts = 0;
            await syncServerTime();
            const success = await loadInitialCandles();
            if (success) {
                startRealTimeUpdates();
            }
        }, 5000);
    }
}

// Start real-time updates (every 1 second or WebSocket)
function startRealTimeUpdates() {
    // WebSocket'ler manuel olarak başlatılıyor (DOMContentLoaded veya selectSymbol'de)
    // Burada sadece periyodik stats güncelleme yapıyoruz
    console.log('🚀 Real-time updates aktif (WS dışarıdan yönetiliyor)');
        
    // Clear any existing interval
    if (updateInterval) {
        clearInterval(updateInterval);
    }
        
    // 24s stats'ı periyodik güncelle (THROTTLED - max 1 update/10s)
    const throttledStatsUpdate = window.throttle ? window.throttle(() => {
        updateStatsWithTicker();
    }, 10000) : updateStatsWithTicker;
    
    updateInterval = setInterval(throttledStatsUpdate, 10000);
}

// Format price with dynamic precision based on value
function formatPrice(price) {
    // Input validation
    if (price === null || price === undefined || isNaN(price)) {
        return '0.00';
    }
    
    price = parseFloat(price);
    if (isNaN(price)) return '0.00';
    
    // Very small coins (SHIB, PEPE, etc.)
    if (price < 0.0000001) {
        return price.toFixed(10);  // 0.0000000123
    } else if (price < 0.000001) {
        return price.toFixed(9);   // 0.000000123
    } else if (price < 0.00001) {
        return price.toFixed(8);   // 0.00000123
    } else if (price < 0.001) {
        return price.toFixed(6);   // 0.000123
    } else if (price < 1) {
        return price.toFixed(4);   // 0.1234
    } else if (price < 100) {
        return price.toFixed(2);   // 12.34
    } else {
        return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // 1,234.56
    }
}

// Update stats display with real 24h ticker data
async function updateStatsWithTicker() {
    try {
        // İki endpoint'i paralel çağır: güncel fiyat + 24h stats
        const [priceResponse, tickerResponse] = await Promise.all([
            fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${currentSymbol}`),
            fetch(`/api/ticker?symbol=${currentSymbol}`)
        ]);
        
        // Hata kontrolü
        if (!priceResponse.ok) {
            const errorData = await priceResponse.json().catch(() => ({}));
            console.error(`❌ Price API hatası: ${currentSymbol}`, errorData.error || priceResponse.statusText);
            return;
        }
        
        if (!tickerResponse.ok) {
            const errorData = await tickerResponse.json().catch(() => ({}));
            console.error(`❌ Ticker API hatası: ${currentSymbol}`, errorData.error || tickerResponse.statusText);
            // Geçersiz sembol ise grafiği kapat
            if (tickerResponse.status === 400 && errorData.error) {
                updateStatus('disconnected', errorData.error);
            }
            return;
        }
        
        const priceData = await priceResponse.json();
        const ticker = await tickerResponse.json();
        
        // Hata nesnesi kontrolü
        if (priceData.error || ticker.error) {
            console.error('❌ Stats verisi hatalı:', priceData.error || ticker.error);
            return;
        }
    
        // Current price gösterimi - Dinamik precision ile
        if (!window.priceWS || !window.priceWS.isConnected) {
            const currentPrice = parseFloat(priceData.price);
            document.getElementById('currentPrice').textContent = formatPrice(currentPrice);
        }
    
        // 24h change
        const changePercent = parseFloat(ticker.priceChangePercent);
        const changeElement = document.getElementById('priceChange');
        changeElement.textContent = `${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`;
        changeElement.className = `stat-value ${changePercent >= 0 ? 'positive' : 'negative'}`;
        
        // 24h High/Low - Dinamik precision ile
        document.getElementById('highPrice').textContent = formatPrice(ticker.highPrice);
        document.getElementById('lowPrice').textContent = formatPrice(ticker.lowPrice);
        
        // 24h Volume
        const volume = parseFloat(ticker.volume);
        const volumeFormatted = volume >= 1000000 
            ? (volume / 1000000).toFixed(1) + 'M' 
            : volume >= 1000 
                ? (volume / 1000).toFixed(1) + 'K' 
                : volume.toFixed(0);
        document.getElementById('volume').textContent = volumeFormatted;
        
    } catch (error) {
        console.error('❌ Stats güncelleme hatası:', error);
    }
}

// Old updateStats function (kept for backward compatibility)
function updateStats(kline) {
    const close = parseFloat(kline[4]);
    document.getElementById('currentPrice').textContent = formatPrice(close);
}

// Update status indicator
function updateStatus(status, text) {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    
    statusDot.className = `status-dot ${status}`;
    statusText.textContent = text;
}

// Kripto önerileri göster (index.js ile aynı)
function showSymbolSuggestions(symbols) {
    const suggestionsDiv = document.getElementById('symbolSuggestions');
    
    if (symbols.length === 0) {
        hideSymbolSuggestions();
        return;
    }
    
    // Önerileri temizle
    suggestionsDiv.innerHTML = '';
    
    // Önerileri ekle
    symbols.forEach(symbol => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `<span class="symbol-badge">${symbol}</span>`;
        item.addEventListener('click', () => {
            selectSymbol(symbol);
        });
        suggestionsDiv.appendChild(item);
    });
    
    // Önerileri göster
    suggestionsDiv.classList.remove('d-none');
}

// Kripto önerileri gizle
function hideSymbolSuggestions() {
    const suggestionsDiv = document.getElementById('symbolSuggestions');
    suggestionsDiv.classList.add('d-none');
    suggestionsDiv.innerHTML = '';
}

// Select a symbol from suggestions
async function selectSymbol(symbol) {
    // Sembol formatını düzelt: Eğer USDT ile bitmiyorsa, otomatik ekle
    symbol = symbol.toUpperCase().trim();
    if (!symbol.endsWith('USDT') && !symbol.endsWith('BUSD') && !symbol.endsWith('BTC') && !symbol.endsWith('ETH')) {
        symbol = symbol + 'USDT';
        console.log(`✅ Sembol formatı düzeltildi: ${symbol}`);
    }
    
    document.getElementById('symbolSearch').value = symbol;
    hideSymbolSuggestions();
    
    if (symbol === currentSymbol) return;
    
    console.log(`🔄 Sembol değiştiriliyor: ${symbol}`);
    currentSymbol = symbol;
    // Update global currentSymbol
    window.currentSymbol = currentSymbol;
    
    // Stop updates
    if (updateInterval) {
        clearInterval(updateInterval);
        updateInterval = null;
    }
    
    // Reset state
    isInitialized = false;
    lastCandleTime = 0;
    reconnectAttempts = 0;
    
    // Önce tüm WS'leri kapat
    console.log('🛑 Tüm WebSocket\'ler kapatılıyor...');
    
    // Price WebSocket'i kapat
    if (window.priceWS) {
        try {
            console.log('🛑 Price WebSocket kapatılıyor...');
            window.priceWS.disconnect();
        } catch (e) {
            console.warn('Price WS disconnect error:', e);
        }
    }
    
    // Kline WebSocket'i kapat
    if (klineWS) {
        try {
            console.log('🛑 Kline WebSocket kapatılıyor...');
            // Remove all event listeners first
            klineWS.onopen = null;
            klineWS.onmessage = null;
            klineWS.onerror = null;
            klineWS.onclose = null;
            
            // Only close if WebSocket is in a valid state
            if (klineWS.readyState === WebSocket.OPEN || klineWS.readyState === WebSocket.CONNECTING) {
                klineWS.close();
            }
        } catch (e) {
            console.warn('Kline WS close error:', e);
        } finally {
            klineWS = null;
        }
    }
    
    // Watchlist WebSocket'i de kapat
    if (window.watchlistWS) {
        try {
            console.log('🛑 Watchlist WebSocket kapatılıyor...');
            window.watchlistWS.close();
            window.watchlistWS = null;
        } catch (e) {
            console.warn('Watchlist WS close error:', e);
        }
    }
    
    // WebSocket'lerin tamamen kapanması için bekle
    console.log('⏳ WebSocket\'lerin kapanması bekleniyor...');
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Reload data first
    await initialize();
    
    // Sonra WS'leri yeni sembole bağla (güvenli şekilde)
    console.log('🔄 Yeni sembol için WebSocket\'ler başlatılıyor...');
    
    // Price WebSocket'i başlat
    setTimeout(async () => {
        if (window.priceWS) {
            try {
                console.log('🔄 Price WebSocket bağlanıyor...');
                await window.priceWS.connect(symbol);
                console.log('✅ Price WebSocket bağlandı');
            } catch (e) {
                console.warn('Price WS connect error:', e);
            }
        }
    }, 500);
    
    // Kline WebSocket'i başlat
    setTimeout(() => {
        try {
            console.log('🔄 Kline WebSocket bağlanıyor...');
            connectKlineWebSocket(symbol, currentInterval);
        } catch (e) {
            console.warn('Kline WS connect error:', e);
        }
    }, 800);
    
    // Watchlist WebSocket'i yeniden başlat
    setTimeout(() => {
        try {
            console.log('🔄 Watchlist WebSocket bağlanıyor...');
            if (typeof window.connectWatchlistWebSocket === 'function') {
                window.connectWatchlistWebSocket();
            }
        } catch (e) {
            console.warn('Watchlist WS connect error:', e);
        }
    }, 1200);
    // Rebuild active indicators after new data load
    try {
        if (window.activeIndicators) {
            const keys = Object.entries(window.activeIndicators).filter(([k,v]) => v).map(([k]) => k);
            if (keys.length && typeof window.buildOrUpdateIndicators === 'function') {
                window.buildOrUpdateIndicators(lastLoadedCandleData, keys);
            }
        }
    } catch (e) {}
}

// Handle interval change
async function handleIntervalChange() {
    const newInterval = document.getElementById('intervalSelect').value;
    
    if (newInterval === currentInterval) return;
    
    console.log(`🔄 Zaman dilimi değiştiriliyor: ${newInterval}`);
    currentInterval = newInterval;
    
    // Stop updates
    if (updateInterval) {
        clearInterval(updateInterval);
        updateInterval = null;
    }
    
    // Reset state
    isInitialized = false;
    lastCandleTime = 0;
    reconnectAttempts = 0;
    
    // Kline WS'i düzgünce kapat
    if (klineWS) {
        try {
            klineWS.onopen = null;
            klineWS.onmessage = null;
            klineWS.onerror = null;
            klineWS.onclose = null;
            klineWS.close();
        } catch (e) {}
        klineWS = null;
    }

    updateStatus('loading', `${currentInterval} verileri yükleniyor...`);
    // Yeni zaman dilimi için 1000 mum REST'ten yükle, sonra WS'e geç
    const success = await loadInitialCandles();
    if (success) {
        // Update chart configuration for new interval
        const margins = ChartManager.getScaleMargins(currentInterval);
        
        chart.timeScale().applyOptions({
            tickMarkFormatter: (time, tickMarkType, locale) => ChartManager.formatTimeLabel(time, currentInterval),
            barSpacing: ChartManager.getBarSpacing(currentInterval),
            minBarSpacing: ChartManager.getMinBarSpacing(currentInterval)
        });
        
        // Update series margins
        candlestickSeries.applyOptions({ scaleMargins: margins.candlestick });
        volumeSeries.applyOptions({ scaleMargins: margins.volume });
        chart.priceScale('volume').applyOptions({ scaleMargins: margins.volume });
        
        connectKlineWebSocket(currentSymbol, currentInterval);
        updateStatus('connected', 'Canlı');
        try {
            if (window.activeIndicators) {
                const keys = Object.entries(window.activeIndicators).filter(([k,v]) => v).map(([k]) => k);
                if (keys.length && typeof window.buildOrUpdateIndicators === 'function') {
                    window.buildOrUpdateIndicators(lastLoadedCandleData, keys);
                }
            }
        } catch (e) {}
    }
}

// Main initialization
async function initialize() {
    updateStatus('loading', 'Yükleniyor...');
    
    // Sync server time
    await syncServerTime();
    
    // Load initial data
    const success = await loadInitialCandles();
    
    if (success) {
        // Start real-time updates
        startRealTimeUpdates();
        
        // WebSocket'ler selectSymbol veya ilk yükleme tarafından açılır, burada açmaya gerek yok
        // Rebuild indicators if some were active previously
        try {
            if (window.activeIndicators) {
                const keys = Object.entries(window.activeIndicators).filter(([k,v]) => v).map(([k]) => k);
            if (keys.length && typeof window.buildOrUpdateIndicators === 'function') {
                window.buildOrUpdateIndicators(lastLoadedCandleData, keys);
                if (lastLogicalRange) {
                    try {
                        suppressRangeSave = true;
                        chart.timeScale().setVisibleLogicalRange(lastLogicalRange);
                    } finally {
                        setTimeout(() => { suppressRangeSave = false; }, 50);
                    }
                }
            }
            }
        } catch (e) {}
    } else {
        // Retry after 3 seconds
        setTimeout(initialize, 3000);
    }
}

// Setup event listeners
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 Detaylı Grafik Uygulaması Başlatılıyor...');
    
    // Initialize chart
    initChart();
    
    // Setup controls
    const symbolSearch = document.getElementById('symbolSearch');
    const symbolSuggestions = document.getElementById('symbolSuggestions');
    
    // Kripto yazmaya başladığında önerileri getir (index.js ile aynı)
    symbolSearch.addEventListener('input', function() {
        const prefix = this.value.trim();
        
        // Önceki zaman aşımını temizle
        clearTimeout(searchTimeout);
        
        // Yeni zaman aşımı ayarla (yazmayı durdurduktan 150ms sonra)
        searchTimeout = setTimeout(() => {
            if (prefix.length > 0) {
                fetch(`/api/search_symbols?prefix=${encodeURIComponent(prefix)}&type=crypto`)
                    .then(response => response.json())
                    .then(symbols => {
                        showSymbolSuggestions(symbols);
                    })
                    .catch(error => {
                        console.error('Kripto öneri hatası:', error);
                        hideSymbolSuggestions();
                    });
            } else {
                hideSymbolSuggestions();
            }
        }, 150);
    });
    
    // Enter ile sembolü uygula (yazıp Enter'a basınca hemen geçiş)
    symbolSearch.addEventListener('keydown', async function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const value = symbolSearch.value.trim().toUpperCase();
            if (value) {
                await selectSymbol(value);
            }
        }
    });
    
    // Input dışına tıklandığında önerileri gizle (index.js ile aynı)
    document.addEventListener('click', function(e) {
        if (!symbolSearch.contains(e.target) && !symbolSuggestions.contains(e.target)) {
            hideSymbolSuggestions();
        }
    });
    
    // Set initial value
    symbolSearch.value = currentSymbol;
    
    // Interval change
    document.getElementById('intervalSelect').addEventListener('change', handleIntervalChange);
    
    // Watchlist refresh button
    const refreshBtn = document.getElementById('refreshWatchlist');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            loadWatchlist();
        });
    }
    
    // Start chart and watchlist
    initialize().then(() => {
        // İlk yükleme bitince WS'leri başlat
        if (window.priceWS) {
            window.priceWS.connect(currentSymbol);
            console.log('💰 Combined Price+Stats WS başlatıldı');
        }
        connectKlineWebSocket(currentSymbol, currentInterval);
    });
    loadWatchlist();
    startWatchlistUpdates();
    
    // Sinyal kartı güncelleme kaldırıldı - sadece SSL Hybrid görüntüleme

    // Initialize drawing manager (overlay)
    try {
        const host = document.getElementById('realtimeChart'); // overlay tam grafiğin üzerinde olmalı
        // Pass candlestickSeries (it has series-level converters)
        if (typeof window.__initDrawingManager === 'function') {
            window.drawingManager = window.__initDrawingManager(window.chart, candlestickSeries, host);
        } else {
            console.warn('Drawing manager not available - __initDrawingManager function not found');
        }
    } catch (e) { console.warn('Drawing manager init failed', e); }


    // Smart position toolbar so it doesn't cover chart/price
    function positionToolbar() {
        const tb = document.getElementById('drawingToolbar');
        const chartEl = document.getElementById('realtimeChart');
        if (!tb || !chartEl) return;
        const r = chartEl.getBoundingClientRect();
        const tw = tb.offsetWidth || 56;
        let left = r.left - tw - 12; // try to keep outside the plot area
        if (left < 8) left = r.left + 8; // if not enough space, put inside with padding
        let top = r.top + 16;
        if (top < 80) top = 80; // keep below top header
        tb.style.position = 'fixed';
        tb.style.left = Math.round(left) + 'px';
        tb.style.top = Math.round(top) + 'px';
        tb.style.zIndex = 3000;
    }
    positionToolbar();
    window.addEventListener('resize', positionToolbar);
    window.addEventListener('scroll', positionToolbar, { passive: true });

    // Toggle drawing tools like modal
    try {
        const toggleBtn = document.getElementById('toggleDrawTools');
        const toolbar = document.getElementById('drawingToolbar');
        const openToolbar = () => { toolbar.style.opacity = '1'; toolbar.style.transform = 'translateY(0)'; toolbar.style.pointerEvents = 'auto'; toggleBtn.classList.add('active'); positionToolbar(); };
        const closeToolbar = () => { toolbar.style.opacity = '0'; toolbar.style.transform = 'translateY(6px)'; toolbar.style.pointerEvents = 'none'; toggleBtn.classList.remove('active'); };
        if (toggleBtn && toolbar) {
            closeToolbar();
            toggleBtn.addEventListener('click', () => {
                const isOpen = toolbar.style.opacity === '1';
                isOpen ? closeToolbar() : openToolbar();
            });
            window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeToolbar(); });
        }
    } catch (e) {}

    // Indicators modal logic
    const openBtn = document.getElementById('openIndicators');
    const modal = document.getElementById('indicatorsModal');
    const closeBtn = document.getElementById('closeIndicators');
    const list = document.getElementById('indicatorsList');
    const search = document.getElementById('indicatorSearch');
    
    // Active indicators state
    const activeIndicators = window.activeIndicators || {};

    const AVAILABLE = [
        { key: 'ema', title: 'EMA 20/50/200', desc: 'Üstel Hareketli Ortalama' },
        { key: 'rsi', title: 'RSI 14', desc: 'Göreceli Güç Endeksi' },
        { key: 'macd', title: 'MACD 12/26/9', desc: 'Hareketli Ortalama Yakınsama Iraksama' },
        { key: 'bb', title: 'Bollinger Bands', desc: 'Volatilite bantları (20, 2σ)' },
        { key: 'vwap', title: 'VWAP', desc: 'Ağırlıklı Ortalama Fiyat (intraday)' },
        { key: 'ssl', title: 'SSL Hybrid', desc: 'SSL Hybrid - Baseline, SSL1/2, Exit (NNFX)' }
    ];

    function renderIndicators(filter = '') {
        if (!list) return;
        const q = filter.trim().toLowerCase();
        list.innerHTML = '';
        const items = AVAILABLE.filter(i => i.title.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q));
        items.forEach(i => {
            const row = document.createElement('div');
            row.style.display = 'flex';
            row.style.alignItems = 'center';
            row.style.justifyContent = 'space-between';
            row.style.padding = '12px 16px';
            row.style.borderBottom = '1px solid #2a2e39';
            const isOn = activeIndicators[i.key] === true;
            row.innerHTML = `
                <div>
                    <div style="color:#d1d4dc; font-weight:600;">${i.title}</div>
                    <div style="color:#868993; font-size:12px;">${i.desc}</div>
                </div>
                <div>
                    ${isOn
                        ? `<button data-key="${i.key}" class="indicator-remove" style="background:#ef5350; border:1px solid #ef5350; color:#fff; padding:6px 10px; border-radius:6px; cursor:pointer;">Kaldır</button>`
                        : `<button data-key="${i.key}" class="indicator-add" style="background:#3179f5; border:1px solid #3179f5; color:#fff; padding:6px 10px; border-radius:6px; cursor:pointer;">Ekle</button>`}
                </div>
            `;
            list.appendChild(row);
        });
        list.querySelectorAll('.indicator-add').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-key');
                if (key === 'ema' || key === 'rsi' || key === 'macd' || key === 'ssl') {
                    if (lastLoadedCandleData && lastLoadedCandleData.length) {
                        buildOrUpdateIndicators(lastLoadedCandleData, [key]);
                        activeIndicators[key] = true;
                        renderIndicators(search ? search.value : '');
                    } else {
                        alert('Veri hazırlanıyor, birkaç saniye sonra tekrar deneyin.');
                    }
                } else {
                    alert('Bu gösterge yakında eklenecek.');
                }
            });
        });
        list.querySelectorAll('.indicator-remove').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-key');
                removeIndicator(key);
                activeIndicators[key] = false;
                renderIndicators(search ? search.value : '');
            });
        });
    }

    // göstergeler default olarak kapalı; veri sadece saklanır

    if (openBtn && modal && closeBtn) {
        openBtn.addEventListener('click', () => {
            modal.style.display = 'block';
            renderIndicators('');
            if (search) search.value = '';
        });
        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });
        if (search) {
            search.addEventListener('input', () => renderIndicators(search.value));
        }
    }
});

// ================= INDICATORS =================
// moved to indikator.js

function calcRSI(values, period) {
    if (values.length === 0) return [];
    const r = new Array(values.length).fill(50);
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const change = values[i] - values[i - 1];
        if (change >= 0) gains += change; else losses -= change;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    for (let i = period; i < values.length; i++) {
        const change = values[i] - values[i - 1];
        const gain = Math.max(change, 0);
        const loss = Math.max(-change, 0);
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        r[i] = 100 - (100 / (1 + rs));
    }
    return r;
}

function calcMACD(values, fast = 12, slow = 26, signal = 9) {
    const emaArr = (vals, p) => {
        const k = 2 / (p + 1);
        const out = [];
        let prev = vals[0];
        for (let i = 0; i < vals.length; i++) {
            const val = i === 0 ? vals[i] : (vals[i] - prev) * k + prev;
            out.push(val); prev = val;
        }
        return out;
    };
    const emaFast = emaArr(values, fast);
    const emaSlow = emaArr(values, slow);
    const macd = values.map((_, i) => (emaFast[i] ?? 0) - (emaSlow[i] ?? 0));
    const signalLine = emaArr(macd, signal);
    const hist = macd.map((v, i) => v - (signalLine[i] ?? 0));
    return { macd, signal: signalLine, hist };
}

function collectCandleDataFromSeries(limit) {
    // Lightweight Charts'ta mevcut seriden veri çekmek için state tutuyoruz (simplified)
    // Burada yeniden hesap için candleData'yı globalden türetmek daha güvenli;
    // ancak örnek akışta son hesap için volumeData/time kullanılabilir.
    // Basitçe: son "limit" barı chart'tan tekrar almayı denemeden önce
    // initte oluşturduğumuz candleData'yı gösterge fonksiyonuna geçiriyoruz.
    // Bu placeholder fonksiyon, buildOrUpdateIndicators çağrısındaki data ile zaten doluyor.
    return []; // Gerekmiyor; buildOrUpdateIndicators çağrısı data'yı direkt alıyor.
}

function removeIndicator(key) {
    if (key === 'ema') {
        if (ema20Series) { try { chart.removeSeries(ema20Series); } catch (e) {} ema20Series = null; }
        if (ema50Series) { try { chart.removeSeries(ema50Series); } catch (e) {} ema50Series = null; }
        if (ema200Series) { try { chart.removeSeries(ema200Series); } catch (e) {} ema200Series = null; }
    } else if (key === 'rsi') {
        if (rsiPanel) {
            try { rsiPanel.remove(); } catch (e) {}
            const host = document.getElementById('rsiPanel');
            if (host && host.parentElement) host.parentElement.removeChild(host);
        }
        rsiPanel = null; rsiSeries = null;
    } else if (key === 'macd') {
        if (macdPanel) {
            try { macdPanel.remove(); } catch (e) {}
            const host = document.getElementById('macdPanel');
            if (host && host.parentElement) host.parentElement.removeChild(host);
        }
        macdPanel = null; macdSeries = null; macdSignalSeries = null; macdHistSeries = null;
    }
}
// Tooltip update function
function updateTooltip(data, point) {
    const tooltip = document.getElementById('chart-tooltip');
    const tooltipTime = document.getElementById('tooltip-time');
    const tooltipOpen = document.getElementById('tooltip-open');
    const tooltipHigh = document.getElementById('tooltip-high');
    const tooltipLow = document.getElementById('tooltip-low');
    const tooltipClose = document.getElementById('tooltip-close');
    const tooltipVolume = document.getElementById('tooltip-volume');
    
    if (tooltip && tooltipTime && tooltipOpen && tooltipHigh && tooltipLow && tooltipClose && tooltipVolume) {
        const time = new Date(data.time * 1000);
        tooltipTime.textContent = time.toLocaleString('tr-TR');
        
        tooltipOpen.textContent = formatPrice(data.open);
        tooltipHigh.textContent = formatPrice(data.high);
        tooltipLow.textContent = formatPrice(data.low);
        tooltipClose.textContent = formatPrice(data.close);
        tooltipClose.className = data.close >= data.open ? 'tooltip-value up' : 'tooltip-value down';
        
        // Find volume data for this time
        const volumeItem = volumeData.find(v => Math.abs(v.time - data.time) < 60);
        if (volumeItem) {
            const volumeFormatted = volumeItem.value >= 1000000 
                ? (volumeItem.value / 1000000).toFixed(1) + 'M' 
                : volumeItem.value >= 1000 
                    ? (volumeItem.value / 1000).toFixed(1) + 'K' 
                    : volumeItem.value.toFixed(0);
            tooltipVolume.textContent = volumeFormatted;
        } else {
            tooltipVolume.textContent = '--';
        }
        
        // Position tooltip
        tooltip.style.display = 'block';
        tooltip.style.left = (point.x + 20) + 'px';
        tooltip.style.top = (point.y - 80) + 'px';
    }
}

// Tooltip hide function
function hideTooltip() {
    const tooltip = document.getElementById('chart-tooltip');
    if (tooltip) {
        tooltip.style.display = 'none';
    }
}

// Watchlist Functions
async function loadWatchlist() {
    try {
        console.log('📋 Watchlist yükleniyor...');
        const response = await fetch('/api/watchlist');
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (data.error) {
            console.error('❌ Watchlist error:', data.error);
            showWatchlistError(data.error);
            return;
        }
        
        console.log('[OK] Watchlist yuklendi:', data);
        displayWatchlist(data);
        // İlk yükleme REST, sonra WS ile canlı güncelleme
        const symbols = extractSymbolsFromWatchlist(data);
        if (symbols.length > 0) {
            connectWatchlistWebSocket(symbols);
        }
    } catch (error) {
        console.error('❌ Failed to load watchlist:', error);
        showWatchlistError(error.message);
    }
}

function showWatchlistError(message) {
    const content = document.getElementById('watchlistContent');
    if (!content) return;
    
    content.innerHTML = `
        <div style="padding: 20px; text-align: center; color: #ff4444;">
            <div style="font-size: 30px; margin-bottom: 10px;">⚠️</div>
            <div style="font-weight: 600; margin-bottom: 5px;">Yükleme Hatası</div>
            <div style="font-size: 13px; color: #868993;">${message}</div>
            <button onclick="loadWatchlist()" style="margin-top: 15px; padding: 8px 16px; background: rgba(49, 121, 245, 0.2); border: 1px solid #3179f5; border-radius: 6px; color: #3179f5; cursor: pointer;">
                Tekrar Dene
            </button>
        </div>
    `;
}

function displayWatchlist(data) {
    const content = document.getElementById('watchlistContent');
    if (!content) {
        console.error('❌ watchlistContent element bulunamadı!');
        return;
    }
    
    let html = '';
    let totalItems = 0;
    
    // Category order and icons
    const categoryConfig = {
        'CRYPTO': { name: 'KRİPTO', icon: '₿' },
        'FOREX': { name: 'DÖVİZ', icon: '💱' },
        'PAIRS': { name: 'ÇİFTLER', icon: '📊' }
    };
    
    for (const [category, config] of Object.entries(categoryConfig)) {
        if (data[category] && data[category].length > 0) {
            html += `
                <div class="watchlist-category">
                    <div class="watchlist-category-header">
                        <span class="category-icon">${config.icon}</span>
                        <span>${config.name}</span>
                    </div>
            `;
            
            data[category].forEach(item => {
                totalItems++;
                const isPositive = item.changePercent >= 0;
                const changeClass = isPositive ? 'positive' : 'negative';
                const selectedClass = item.symbol === currentSymbol ? 'selected' : '';
                
                // Get icon for symbol
                const icon = getSymbolIcon(item.symbol);
                
                html += `
                    <div class="watchlist-item ${selectedClass}" data-symbol="${item.symbol}">
                        <div class="watchlist-symbol">
                            <div class="symbol-icon">${icon}</div>
                            <span>${formatSymbolName(item.symbol)}</span>
                        </div>
                        <div class="watchlist-price">${formatPrice(item.price)}</div>
                        <div class="watchlist-change ${changeClass}">${formatChange(item.change)}</div>
                        <div class="watchlist-percent ${changeClass}">${isPositive ? '+' : ''}${item.changePercent.toFixed(2)}%</div>
                    </div>
                `;
            });
            
            html += `</div>`;
        }
    }
    
    // Eğer hiç veri yoksa
    if (totalItems === 0) {
        html = `
            <div style="padding: 40px 20px; text-align: center; color: #868993;">
                <div style="font-size: 40px; margin-bottom: 15px;">📊</div>
                <div style="font-weight: 600; margin-bottom: 5px;">Veri Yok</div>
                <div style="font-size: 13px;">İzleme listesi boş</div>
            </div>
        `;
    }
    
    content.innerHTML = html;
    console.log(`[OK] ${totalItems} item goruntulendi`);
    
    // Use event delegation once to avoid losing handlers during re-renders
    if (!watchlistDelegationSet) {
        content.addEventListener('click', (e) => {
            const item = e.target.closest('.watchlist-item');
            if (!item) return;
            const symbol = item.getAttribute('data-symbol');
            if (symbol) selectSymbol(symbol);
        });
        watchlistDelegationSet = true;
    }
}

// Watchlist'teki tüm sembolleri tek bir diziye çıkar
function extractSymbolsFromWatchlist(watchlistData) {
    const symbols = [];
    for (const category of Object.keys(watchlistData)) {
        const items = watchlistData[category] || [];
        items.forEach(it => {
            if (it.symbol) symbols.push(it.symbol);
        });
    }
    return symbols;
}

// Combined stream ile watchlist canlı güncelleme
function connectWatchlistWebSocket(symbols) {
    // Eski WS varsa kapat
    if (watchlistWS) {
        try { watchlistWS.close(); } catch (e) {}
        watchlistWS = null;
    }
    if (!symbols || symbols.length === 0) return;
    // Binance combined stream: /stream?streams=symbol1@ticker/symbol2@ticker/...
    const streamPath = symbols.map(s => `${s.toLowerCase()}@ticker`).join('/');
    const url = `wss://stream.binance.com:9443/stream?streams=${streamPath}`;
    console.log(`📡 Watchlist WS bağlanıyor (${symbols.length} sembol): ${url}`);
    try {
        watchlistWS = new WebSocket(url);
        watchlistWS.onopen = () => {
            console.log('[OK] Watchlist WS baglandi');
            watchlistReconnectDelay = 1000;
            watchlistReconnectAttempts = 0; // Başarılı bağlantıda sayaç sıfırla
        };
        watchlistWS.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                const ticker = payload && payload.data ? payload.data : null;
                if (!ticker) return;
                // Ticker alanları: s (symbol), c (last), p (priceChange), P (priceChangePercent), h (high), l (low), v (volume)
                const symbol = ticker.s;
                const price = parseFloat(ticker.c);
                const change = parseFloat(ticker.p);
                const changePercent = parseFloat(ticker.P);
                const high = parseFloat(ticker.h);
                const low = parseFloat(ticker.l);
                const volume = parseFloat(ticker.v);

                // DOM'da item'i bul ve alanları güncelle
                const itemEl = document.querySelector(`.watchlist-item[data-symbol="${symbol}"]`);
                if (itemEl) {
                    const priceEl = itemEl.querySelector('.watchlist-price');
                    const changeEl = itemEl.querySelector('.watchlist-change');
                    const percentEl = itemEl.querySelector('.watchlist-percent');
                    if (priceEl && !Number.isNaN(price)) priceEl.textContent = formatPrice(price);
                    if (changeEl && !Number.isNaN(change)) changeEl.textContent = formatChange(change);
                    if (percentEl && !Number.isNaN(changePercent)) {
                        const isPositive = changePercent >= 0;
                        percentEl.textContent = `${isPositive ? '+' : ''}${changePercent.toFixed(2)}%`;
                        percentEl.classList.toggle('positive', isPositive);
                        percentEl.classList.toggle('negative', !isPositive);
                    }
                }
            } catch (e) {
                console.error('❌ Watchlist WS mesaj parse hatası:', e);
            }
        };
        watchlistWS.onerror = (err) => {
            console.error('❌ Watchlist WS hatası:', err);
        };
        watchlistWS.onclose = (event) => {
            if (event.code !== 1000 && watchlistReconnectAttempts < maxReconnectAttempts) { // Normal kapanma değilse
                watchlistReconnectAttempts++;
                console.warn(`🔴 Watchlist WS kapandı, yeniden bağlanılıyor... (${watchlistReconnectAttempts}/${maxReconnectAttempts})`);
                setTimeout(() => {
                    watchlistReconnectDelay = Math.min(watchlistReconnectDelay * 2, watchlistMaxReconnectDelay);
                    connectWatchlistWebSocket(symbols);
                }, watchlistReconnectDelay);
            } else if (watchlistReconnectAttempts >= maxReconnectAttempts) {
                console.error('❌ Watchlist WS maksimum yeniden bağlanma denemesi aşıldı');
            }
        };
    } catch (e) {
        console.error('❌ Watchlist WS bağlantı hatası:', e);
    }
}

function getSymbolIcon(symbol) {
    // Return appropriate icon based on symbol
    if (symbol.includes('BTC')) return '₿';
    if (symbol.includes('ETH')) return '⟠';
    if (symbol.includes('BNB')) return '🔶';
    if (symbol.includes('SOL')) return '◎';
    if (symbol.includes('ADA')) return '₳';
    if (symbol.includes('XRP')) return 'ⓧ';
    if (symbol.includes('DOT')) return '●';
    if (symbol.includes('DOGE')) return 'Ð';
    if (symbol.includes('MATIC')) return '⬡';
    if (symbol.includes('LTC')) return 'Ł';
    if (symbol.includes('AVAX')) return '🔺';
    if (symbol.includes('LINK')) return '🔗';
    if (symbol.includes('UNI')) return '🦄';
    if (symbol.includes('ATOM')) return '⚛';
    if (symbol.includes('ETC')) return 'Ξ';
    if (symbol.includes('EUR')) return '€';
    if (symbol.includes('GBP')) return '£';
    if (symbol.includes('JPY')) return '¥';
    if (symbol.includes('AUD')) return '$';
    return '●';
}

function formatSymbolName(symbol) {
    // Format symbol name for display
    if (symbol.endsWith('USDT')) {
        return symbol.replace('USDT', '/USDT');
    }
    if (symbol.endsWith('BUSD')) {
        return symbol.replace('BUSD', '/BUSD');
    }
    if (symbol.endsWith('BTC')) {
        return symbol.replace('BTC', '/BTC');
    }
    if (symbol.endsWith('ETH')) {
        return symbol.replace('ETH', '/ETH');
    }
    return symbol;
}

function formatChange(change) {
    const absChange = Math.abs(change);
    if (absChange >= 1000) {
        return (change >= 0 ? '+' : '') + absChange.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } else if (absChange >= 1) {
        return (change >= 0 ? '+' : '') + change.toFixed(2);
    } else {
        return (change >= 0 ? '+' : '') + change.toFixed(4);
    }
}

function startWatchlistUpdates() {
    // WS ile canlı güncelleme kullanıyoruz; periyodik REST yok
    if (watchlistUpdateInterval) {
        clearInterval(watchlistUpdateInterval);
        watchlistUpdateInterval = null;
    }
    console.log('📡 Watchlist WS modunda (REST sadece ilk yükleme)');
}

function stopWatchlistUpdates() {
    if (watchlistUpdateInterval) {
        clearInterval(watchlistUpdateInterval);
        watchlistUpdateInterval = null;
    }
}

// WebSocket'ten gelen kline verisini işle
function handleWebSocketKline(data) {
    if (!isInitialized || !candlestickSeries || !volumeSeries) {
        console.warn('⚠️ Grafik henüz hazır değil');
        return;
    }
    
    // data.data = REST API ile aynı format!
    // [timestamp, open, high, low, close, volume, closeTime, quoteVolume, trades, takerBuyBase, takerBuyQuote, ignore]
    const kline = data.data;
    const time = Math.floor(kline[0] / 1000); // seconds
    
    const open = parseFloat(kline[1]);
    const high = parseFloat(kline[2]);
    const low = parseFloat(kline[3]);
    const close = parseFloat(kline[4]);
    const volume = parseFloat(kline[5]);
    
    const candleData = {
        time: time,
        open: open,
        high: high,
        low: low,
        close: close
    };
    
    const volumeDataPoint = {
        time: time,
        value: volume,
        color: close >= open ? 'rgba(0, 255, 136, 0.5)' : 'rgba(255, 68, 68, 0.5)'
    };
    
    // Grafiği güncelle (LightweightCharts otomatik son mummu update eder)
    candlestickSeries.update(candleData);
    volumeSeries.update(volumeDataPoint);
    
    // Volume data array'i güncelle (tooltip için)
    const existingIndex = volumeData.findIndex(v => v.time === time);
    if (existingIndex !== -1) {
        volumeData[existingIndex] = volumeDataPoint;
    } else {
        volumeData.push(volumeDataPoint);
    }
    
    // ⚡ Güncel fiyatı yalnızca WS ticker yoksa kline WS'ten güncelle (tercih: price_websocket.js)
    if (!window.priceWS || !window.priceWS.isConnected) {
    const currentPrice = candleData.close;
    document.getElementById('currentPrice').textContent = formatPrice(currentPrice);
    }
    
    // Göstergeleri güncelle
    try {
        // lastLoadedCandleData'ya yeni veriyi ekle
        if (!lastLoadedCandleData) lastLoadedCandleData = [];
        
        const existingIndex = lastLoadedCandleData.findIndex(c => c.time === time);
        if (existingIndex !== -1) {
            lastLoadedCandleData[existingIndex] = candleData;
        } else {
            lastLoadedCandleData.push(candleData);
        }
        
        // Aktif göstergeleri güncelle
        if (window.activeIndicators) {
            const keys = Object.entries(window.activeIndicators).filter(([k,v]) => v).map(([k]) => k);
            if (keys.length && typeof window.buildOrUpdateIndicators === 'function') {
                window.buildOrUpdateIndicators(lastLoadedCandleData, keys);
            }
        }
    } catch (e) {
        console.error('WebSocket indicator update error:', e);
    }
    
    // Log
    const status = data.is_final ? '✅ FINAL' : '⚡ LIVE';
    console.log(`${status} | ${data.symbol} | ${formatPrice(candleData.close)}`);
    
    // Eğer mum tamamlandıysa lastCandleTime'ı güncelle
    if (data.is_final) {
        lastCandleTime = kline[0];
        console.log(`🆕 Yeni mum tamamlandı: ${new Date(kline[0]).toLocaleTimeString()}`);
        
        // Mum kapanışı algılandı - sadece log
        console.log("🕒 Mum kapanışı algılandı");
    }
}

// Binance KLINE WebSocket bağlantısı ve dinleme
function connectKlineWebSocket(symbol, interval) {
    // Eski WS varsa düzgünce kapat
    if (klineWS) {
        try {
            klineWS.onopen = null;
            klineWS.onmessage = null;
            klineWS.onerror = null;
            klineWS.onclose = null;
            if (klineWS.readyState === WebSocket.OPEN || klineWS.readyState === WebSocket.CONNECTING) {
                console.log('🛑 Eski Kline WebSocket kapatılıyor...');
                // Add a small delay to prevent race condition
                setTimeout(() => {
                    try {
                        if (klineWS && (klineWS.readyState === WebSocket.OPEN || klineWS.readyState === WebSocket.CONNECTING)) {
                            klineWS.close();
                        }
                    } catch (e) {
                        console.warn('Delayed close error:', e);
                    }
                }, 50);
            }
        } catch (e) {
            console.warn('Kline WS close error:', e);
        }
        klineWS = null;
    }
    const url = `wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@kline_${interval}`;
    console.log(`📡 Kline WS bağlanıyor: ${url}`);
    
    // Add a small delay before creating new WebSocket to prevent race condition
    setTimeout(() => {
        try {
            klineWS = new WebSocket(url);
            klineWS.onopen = () => {
                console.log(`[OK] Kline WS baglandi: ${symbol} @ ${interval}`);
                klineReconnectDelay = 1000;
                klineReconnectAttempts = 0; // Başarılı bağlantıda sayaç sıfırla
            };
            klineWS.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg && msg.k) {
                    const k = msg.k;
                    const formatted = {
                        data: [
                            parseInt(k.t),
                            String(k.o),
                            String(k.h),
                            String(k.l),
                            String(k.c),
                            String(k.v),
                            parseInt(k.T),
                            String(k.q),
                            parseInt(k.n),
                            String(k.V),
                            String(k.Q),
                            '0'
                        ],
                        is_final: k.x,
                        symbol: k.s,
                        interval: k.i
                    };
                    handleWebSocketKline(formatted);
                }
            } catch (e) {
                console.error('❌ Kline WS mesaj parse hatası:', e);
            }
        };
        klineWS.onerror = (err) => {
            console.error('❌ Kline WS hatası:', err);
        };
        klineWS.onclose = (event) => {
            if (event.code !== 1000 && klineReconnectAttempts < maxReconnectAttempts) { // Normal kapanma değilse
                klineReconnectAttempts++;
                console.warn(`🔴 Kline WS kapandı, yeniden bağlanılıyor... (${klineReconnectAttempts}/${maxReconnectAttempts})`);
                setTimeout(() => {
                    klineReconnectDelay = Math.min(klineReconnectDelay * 2, klineMaxReconnectDelay);
                    connectKlineWebSocket(currentSymbol, currentInterval);
                }, klineReconnectDelay);
            } else if (klineReconnectAttempts >= maxReconnectAttempts) {
                console.error('❌ Kline WS maksimum yeniden bağlanma denemesi aşıldı');
            }
        };
        } catch (e) {
            console.error('❌ Kline WS bağlantı hatası:', e);
        }
    }, 100); // 100ms delay to prevent race condition
}

// Make loadWatchlist globally accessible for error button
window.loadWatchlist = loadWatchlist;


// Cleanup function for memory management
function cleanupChart() {
    // Clear intervals
    if (updateInterval) clearInterval(updateInterval);
    if (watchlistUpdateInterval) clearInterval(watchlistUpdateInterval);
    if (rangeSaveTimer) clearTimeout(rangeSaveTimer);
    if (signalStatusInterval) clearInterval(signalStatusInterval);
    
    // Close WebSockets
    if (window.priceWS) window.priceWS.disconnect();
    if (watchlistWS) {
        watchlistWS.close();
        watchlistWS = null;
    }
    if (window.statsWS) window.statsWS.disconnect();
    if (klineWS) {
        klineWS.close();
        klineWS = null;
    }
    
    // Remove chart
    if (chart) {
        chart.remove();
        chart = null;
    }
    
    // Clear global variables
    candlestickSeries = null;
    volumeSeries = null;
    lastLoadedCandleData = [];
    lastLogicalRange = null;
}

// Cleanup on page unload
window.addEventListener('beforeunload', cleanupChart);

// ==================== TAB CONTROL FUNCTIONS ====================

// Tab control functionality
document.addEventListener('DOMContentLoaded', function() {
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabPanels = document.querySelectorAll('.tab-panel');
    
    tabButtons.forEach(button => {
        button.addEventListener('click', function() {
            const targetTab = this.getAttribute('data-tab');
            
            // Remove active class from all buttons and panels
            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabPanels.forEach(panel => panel.classList.remove('active'));
            
            // Add active class to clicked button and corresponding panel
            this.classList.add('active');
            document.getElementById(targetTab + '-tab').classList.add('active');
            
            // Load data for the active tab
            loadTabData(targetTab);
        });
    });
    
    // Initialize with watchlist tab
    loadTabData('watchlist');
});

// Load data for specific tab
function loadTabData(tabName) {
    switch(tabName) {
        case 'watchlist':
            // Watchlist is already loaded by default
            break;
        case 'balance':
            loadBalanceData();
            break;
        case 'portfolio':
            loadPortfolioData();
            break;
        case 'orders':
            loadOrdersData();
            break;
    }
}

// Load portfolio data
function loadPortfolioData() {
    const portfolioTableBody = document.getElementById('portfolioTableBody');
    
    // Demo portfolio data
    const portfolioData = [
        { asset: 'BTC', amount: '0.05', value: '$2,250.00', change: '+$125.50 (+5.9%)' },
        { asset: 'USDT', amount: '5000.0', value: '$5,000.00', change: '$0.00 (0.0%)' },
        { asset: 'ETH', amount: '2.5', value: '$4,875.00', change: '+$250.00 (+5.4%)' },
        { asset: 'BNB', amount: '10.0', value: '$2,100.00', change: '+$50.00 (+2.4%)' }
    ];
    
    // Update summary
    document.getElementById('totalValue').textContent = '$14,225.00';
    document.getElementById('dailyChange').textContent = '+$425.50 (+3.1%)';
    
    // Update table
    portfolioTableBody.innerHTML = '';
    portfolioData.forEach(item => {
        const row = document.createElement('div');
        row.className = 'portfolio-item';
        row.style.cssText = `
            display: grid;
            grid-template-columns: 1fr 1fr 1fr 1fr;
            padding: 10px 15px;
            border-bottom: 1px solid var(--border-strong);
            color: #ecf0f1;
            font-size: 12px;
        `;
        
        const changeColor = item.change.startsWith('+') ? '#27ae60' : item.change.startsWith('-') ? '#e74c3c' : '#bdc3c7';
        
        row.innerHTML = `
            <div style="font-weight: 600;">${item.asset}</div>
            <div>${item.amount}</div>
            <div style="font-weight: 600;">${item.value}</div>
            <div style="color: ${changeColor};">${item.change}</div>
        `;
        
        portfolioTableBody.appendChild(row);
    });
}

// Load orders data
function loadOrdersData() {
    const ordersTableBody = document.getElementById('ordersTableBody');
    
    // Demo orders data
    const ordersData = [
        { symbol: 'BTCUSDT', type: 'BUY', amount: '0.01', price: '$45,000', status: 'FILLED' },
        { symbol: 'ETHUSDT', type: 'SELL', amount: '0.5', price: '$1,950', status: 'OPEN' },
        { symbol: 'BNBUSDT', type: 'BUY', amount: '5.0', price: '$210', status: 'FILLED' }
    ];
    
    // Update table
    ordersTableBody.innerHTML = '';
    ordersData.forEach(order => {
        const row = document.createElement('div');
        row.className = 'order-item';
        row.style.cssText = `
            display: grid;
            grid-template-columns: 1fr 1fr 1fr 1fr 1fr;
            padding: 10px 15px;
            border-bottom: 1px solid var(--border-strong);
            color: #ecf0f1;
            font-size: 12px;
        `;
        
        const typeColor = order.type === 'BUY' ? '#27ae60' : '#e74c3c';
        const statusColor = order.status === 'FILLED' ? '#27ae60' : order.status === 'OPEN' ? '#f39c12' : '#e74c3c';
        
        row.innerHTML = `
            <div style="font-weight: 600;">${order.symbol}</div>
            <div style="color: ${typeColor}; font-weight: 600;">${order.type}</div>
            <div>${order.amount}</div>
            <div>${order.price}</div>
            <div style="color: ${statusColor}; font-weight: 600;">${order.status}</div>
        `;
        
        ordersTableBody.appendChild(row);
    });
}

// Filter buttons for orders

// Sinyal gönderme fonksiyonu kaldırıldı - sadece görüntüleme

// Otomatik sinyal takibi kaldırıldı - sadece görüntüleme

// Sinyal kontrolü kaldırıldı - sadece görüntüleme

// Toast bildirim fonksiyonu - DUPLICATE ÖNLEME
let lastToastMessage = '';
let toastTimeout = null;

function showToast(message, type = 'info') {
    // Aynı mesaj tekrar gönderilirse önle
    if (lastToastMessage === message) {
        return;
    }
    
    // Mevcut toast'ları temizle
    const existingToasts = document.querySelectorAll('.toast-notification');
    existingToasts.forEach(toast => toast.remove());
    
    // Önceki timeout'u temizle
    if (toastTimeout) {
        clearTimeout(toastTimeout);
    }
    
    // Toast elementi oluştur
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? '#2ed573' : type === 'error' ? '#ff4757' : '#00d4ff'};
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        z-index: 10000;
        font-weight: 600;
        max-width: 300px;
        animation: slideInRight 0.3s ease;
    `;
    
    toast.textContent = message;
    document.body.appendChild(toast);
    
    // Son mesajı kaydet
    lastToastMessage = message;
    
    // 3 saniye sonra kaldır
    toastTimeout = setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => {
            toast.remove();
            lastToastMessage = ''; // Mesajı temizle
        }, 300);
    }, 3000);
}

// CSS animasyonları ekle
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOutRight {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);

// Event listener'ları ekle
document.addEventListener('DOMContentLoaded', function() {
    const filterButtons = document.querySelectorAll('.filter-btn');
    
    filterButtons.forEach(button => {
        button.addEventListener('click', function() {
            const filter = this.getAttribute('data-filter');
            
            // Update active filter button
            filterButtons.forEach(btn => btn.classList.remove('active'));
            this.classList.add('active');
            
            // Filter orders (demo implementation)
            console.log('Filtering orders by:', filter);
            // In real implementation, this would filter the orders data
        });
    });
    
    // Sinyal gönderme butonu kaldırıldı - sadece görüntüleme
});

// ===== Bakiye Fonksiyonları =====

// Load balance data from API
function loadBalanceData() {
    const balanceContent = document.getElementById('balanceContent');
    
    // Show loading spinner
    balanceContent.innerHTML = `
        <div class="watchlist-loading">
            <div class="spinner"></div>
            <p>Bakiye yükleniyor...</p>
        </div>
    `;
    
    // Fetch balance from API
    fetch('/api/balance')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayBalanceData(data.balances);
            } else {
                showBalanceError(data.error || 'Bakiye bilgisi alınamadı');
            }
        })
        .catch(error => {
            console.error('Bakiye yükleme hatası:', error);
            showBalanceError('Bakiye bilgisi alınırken bir hata oluştu: ' + error.message);
        });
}

// Display balance data
function displayBalanceData(balances) {
    const balanceContent = document.getElementById('balanceContent');
    
    if (!balances || Object.keys(balances).length === 0) {
        balanceContent.innerHTML = `
            <div style="padding: 20px; text-align: center; color: var(--muted);">
                <i class="bi bi-wallet2" style="font-size: 48px; opacity: 0.5;"></i>
                <p style="margin-top: 15px;">Bakiye bulunamadı</p>
            </div>
        `;
        return;
    }
    
    // Sort balances by total value (free + locked)
    const sortedBalances = Object.entries(balances).sort((a, b) => {
        const totalA = a[1].free + a[1].locked;
        const totalB = b[1].free + b[1].locked;
        return totalB - totalA;
    });
    
    let html = '<div style="padding: 10px;">';
    
    sortedBalances.forEach(([asset, balance]) => {
        const total = balance.free + balance.locked;
        const lockedPercent = total > 0 ? ((balance.locked / total) * 100).toFixed(1) : 0;
        
        html += `
            <div class="balance-item" style="
                background: var(--panel-2);
                border-radius: 8px;
                padding: 12px;
                margin-bottom: 10px;
                border: 1px solid var(--border-strong);
            ">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="
                            background: linear-gradient(135deg, #3498db, #2980b9);
                            padding: 4px 10px;
                            border-radius: 6px;
                            font-weight: 600;
                            font-size: 13px;
                        ">${asset}</span>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 16px; font-weight: 600; color: var(--text);">
                            ${total.toFixed(8)}
                        </div>
                    </div>
                </div>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px;">
                    <div>
                        <span style="color: var(--muted);">Kullanılabilir:</span>
                        <div style="color: var(--positive); font-weight: 500;">${balance.free.toFixed(8)}</div>
                    </div>
                    <div>
                        <span style="color: var(--muted);">Kilitli:</span>
                        <div style="color: ${balance.locked > 0 ? 'var(--negative)' : 'var(--muted)'}; font-weight: 500;">
                            ${balance.locked.toFixed(8)}
                            ${balance.locked > 0 ? ` (${lockedPercent}%)` : ''}
                        </div>
                    </div>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    balanceContent.innerHTML = html;
}

// Show balance error
function showBalanceError(errorMessage) {
    const balanceContent = document.getElementById('balanceContent');
    balanceContent.innerHTML = `
        <div style="padding: 20px; text-align: center;">
            <div style="
                background: rgba(239, 83, 80, 0.1);
                border: 1px solid var(--negative);
                border-radius: 8px;
                padding: 15px;
                color: var(--negative);
            ">
                <i class="bi bi-exclamation-triangle" style="font-size: 32px; margin-bottom: 10px;"></i>
                <p style="margin: 0; font-weight: 500;">HATA</p>
                <p style="margin: 5px 0 0 0; font-size: 13px;">${errorMessage}</p>
            </div>
        </div>
    `;
}

// Refresh balance (called from button)
function refreshBalance() {
    console.log('Bakiye yenileniyor...');
    loadBalanceData();
}

// Make refreshBalance globally accessible
window.refreshBalance = refreshBalance;

// ==================== SIGNAL STATUS UPDATES ====================
// Bot signal status kodları kaldırıldı - sadece SSL Hybrid görüntüleme

