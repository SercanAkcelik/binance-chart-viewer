// Chart configuration - TradingView style
const chartConfig = {
    layout: {
        backgroundColor: '#131722',
        textColor: '#d1d4dc',
    },
    grid: {
        vertLines: {
            color: 'rgba(42, 46, 57, 0.5)',
        },
        horzLines: {
            color: 'rgba(42, 46, 57, 0.5)',
        },
    },
    timeScale: {
        borderColor: '#2a2e39',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 12,  // Mumlar için daha geniş boşluk
        minBarSpacing: 6,  // Minimum mum genişliği
        rightOffset: 10,
        fixLeftEdge: false,
    },
    crosshair: {
        mode: LightweightCharts.CrosshairMode.Normal,
        vertLine: {
            color: '#3179f5',
            width: 1,
            style: LightweightCharts.LineStyle.Solid,
            labelVisible: true,
        },
        horzLine: {
            color: '#3179f5',
            width: 1,
            style: LightweightCharts.LineStyle.Solid,
            labelVisible: true,
        },
    },
    localization: {
        locale: 'en-US',
        dateFormat: 'dd MMM \'yy',
    },
    rightPriceScale: {
        borderColor: '#2a2e39',
        borderVisible: false,
        autoScale: true,
    },
    handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
    },
    handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
    },
};

// Create chart
const chartContainer = document.getElementById('chart');
const chart = LightweightCharts.createChart(chartContainer, chartConfig);

// Create candlestick series
const candlestickSeries = chart.addCandlestickSeries({
    upColor: '#00b87d',
    downColor: '#ef5350',
    borderUpColor: '#00b87d',
    borderDownColor: '#ef5350',
    wickUpColor: '#00b87d',
    wickDownColor: '#ef5350',
    priceFormat: {
        type: 'price',
        precision: 8,  // Küçük coinler için 8 decimal
        minMove: 0.00000001,
    },
});

// Create volume series
const volumeSeries = chart.addHistogramSeries({
    color: '#26a69a',
    priceFormat: {
        type: 'volume',
    },
    priceScaleId: '',
    scaleMargins: {
        top: 0.8,
        bottom: 0,
    },
});

// Global variables
let currentPair = 'BTCUSDT';
let currentInterval = '1m';
let refreshInterval;
let websocket;
let chartData = [];
let volumeData = [];

// DOM elements
const pairSelector = document.getElementById('pair-selector');
const timeframeButtons = document.querySelectorAll('.timeframe-btn');
const currentPriceLabel = document.getElementById('current-price');
const pairTitle = document.getElementById('pair-title');
const loadingElement = document.getElementById('loading');
const tooltip = document.getElementById('chart-tooltip');
const tooltipTime = document.getElementById('tooltip-time');
const tooltipOpen = document.getElementById('tooltip-open');
const tooltipHigh = document.getElementById('tooltip-high');
const tooltipLow = document.getElementById('tooltip-low');
const tooltipClose = document.getElementById('tooltip-close');
const tooltipVolume = document.getElementById('tooltip-volume');
const resetZoomButton = document.getElementById('resetZoom');
const toggleFullscreenButton = document.getElementById('toggleFullscreen');

// Format pair name for display
function formatPairName(pair) {
    if (pair.endsWith('USDT')) {
        return pair.slice(0, -4) + '/USDT';
    }
    return pair;
}

// Update chart title
function updateChartTitle() {
    pairTitle.textContent = `${formatPairName(currentPair)} — Live Candlestick Chart`;
}

// Fetch data directly from Binance API
async function fetchCandlestickData(pair, interval, limit = 1000) {
    try {
        const url = `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`;
        const response = await fetch(url);
        const rawData = await response.json();
        
        // Convert data to chart format
        chartData = rawData.map(item => ({
            time: item[0] / 1000, // Convert milliseconds to seconds
            open: parseFloat(item[1]),
            high: parseFloat(item[2]),
            low: parseFloat(item[3]),
            close: parseFloat(item[4]),
        }));
        
        // Volume data
        volumeData = rawData.map(item => ({
            time: item[0] / 1000,
            value: parseFloat(item[5]),
            color: parseFloat(item[4]) >= parseFloat(item[1]) ? 'rgba(0, 184, 125, 0.5)' : 'rgba(239, 83, 80, 0.5)',
        }));
        
        return { chartData, volumeData };
    } catch (error) {
        console.error('Error fetching data:', error);
        return { chartData: [], volumeData: [] };
    }
}

// Update chart with new data
function updateChart(data) {
    candlestickSeries.setData(data.chartData);
    volumeSeries.setData(data.volumeData);
    
    // Update current price
    if (data.chartData.length > 0) {
        const lastCandle = data.chartData[data.chartData.length - 1];
        currentPriceLabel.textContent = `Current: ${lastCandle.close.toFixed(2)}`;
        
        // Add current price line
        const priceLine = {
            price: lastCandle.close,
            color: lastCandle.close >= lastCandle.open ? '#00b87d' : '#ef5350',
            lineWidth: 1,
            lineStyle: LightweightCharts.LineStyle.Solid,
            axisLabelVisible: true,
            title: 'Current',
        };
        
        // Remove existing price lines
        candlestickSeries.priceLines().forEach(line => {
            candlestickSeries.removePriceLine(line);
        });
        
        // Add new price line
        candlestickSeries.createPriceLine(priceLine);
    }
    
    loadingElement.style.display = 'none';
}

// Connect to Binance WebSocket for real-time updates
function connectWebSocket() {
    // Close existing WebSocket connection if any
    if (websocket) {
        websocket.close();
    }
    
    // Create new WebSocket connection
    const wsUrl = `wss://stream.binance.com:9443/ws/${currentPair.toLowerCase()}@kline_${currentInterval}`;
    websocket = new WebSocket(wsUrl);
    
    websocket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        const k = msg.k;
        
        // Update the latest candle
        const candleData = {
            time: k.t / 1000,
            open: parseFloat(k.o),
            high: parseFloat(k.h),
            low: parseFloat(k.l),
            close: parseFloat(k.c)
        };
        
        // Update volume data
        const volumeDataPoint = {
            time: k.t / 1000,
            value: parseFloat(k.v),
            color: parseFloat(k.c) >= parseFloat(k.o) ? 'rgba(0, 184, 125, 0.5)' : 'rgba(239, 83, 80, 0.5)'
        };
        
        candlestickSeries.update(candleData);
        volumeSeries.update(volumeDataPoint);
        
        // Update current price label
        currentPriceLabel.textContent = `Current: ${parseFloat(k.c).toFixed(2)}`;
        
        // Update price line
        const priceLine = {
            price: parseFloat(k.c),
            color: parseFloat(k.c) >= parseFloat(k.o) ? '#00b87d' : '#ef5350',
            lineWidth: 1,
            lineStyle: LightweightCharts.LineStyle.Solid,
            axisLabelVisible: true,
            title: 'Current',
        };
        
        // Remove existing price lines and add new one
        candlestickSeries.priceLines().forEach(line => {
            candlestickSeries.removePriceLine(line);
        });
        candlestickSeries.createPriceLine(priceLine);
    };
    
    websocket.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

// Load and display chart data
async function loadChartData() {
    loadingElement.style.display = 'block';
    const data = await fetchCandlestickData(currentPair, currentInterval);
    updateChart(data);
    connectWebSocket(); // Connect to WebSocket for real-time updates
}

// Change trading pair
function changePair(pair) {
    // Sembol formatını düzelt: Eğer USDT ile bitmiyorsa, otomatik ekle
    pair = pair.toUpperCase().trim();
    if (!pair.endsWith('USDT') && !pair.endsWith('BUSD') && !pair.endsWith('BTC') && !pair.endsWith('ETH')) {
        pair = pair + 'USDT';
        console.log(`✅ Sembol formatı düzeltildi: ${pair}`);
    }
    
    currentPair = pair;
    updateChartTitle();
    loadChartData();
}

// Change timeframe
function changeTimeframe(interval) {
    currentInterval = interval;
    
    // Update active button
    timeframeButtons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.interval === interval);
    });
    
    loadChartData();
}

// Reset zoom
function resetZoom() {
    chart.timeScale().fitContent();
}

// Toggle fullscreen
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        chartContainer.requestFullscreen().catch(err => {
            console.error(`Error attempting to enable fullscreen: ${err.message}`);
        });
    } else {
        document.exitFullscreen();
    }
}

// Set up event listeners
pairSelector.addEventListener('change', (e) => {
    changePair(e.target.value);
});

timeframeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        changeTimeframe(btn.dataset.interval);
    });
});

resetZoomButton.addEventListener('click', resetZoom);
toggleFullscreenButton.addEventListener('click', toggleFullscreen);

// Set up chart interactions
chart.subscribeCrosshairMove(param => {
    if (param.time && param.seriesData.size > 0) {
        const data = param.seriesData.get(candlestickSeries);
        if (data) {
            // Use local time instead of UTC
            const time = new Date(data.time * 1000);
            tooltipTime.textContent = time.toLocaleString();
            
            tooltipOpen.textContent = data.open.toFixed(2);
            tooltipOpen.className = 'tooltip-value';
            
            tooltipHigh.textContent = data.high.toFixed(2);
            tooltipHigh.className = 'tooltip-value';
            
            tooltipLow.textContent = data.low.toFixed(2);
            tooltipLow.className = 'tooltip-value';
            
            tooltipClose.textContent = data.close.toFixed(2);
            tooltipClose.className = data.close >= data.open ? 'tooltip-value up' : 'tooltip-value down';
            
            // Find volume for this time
            const volumeItem = volumeData.find(v => Math.abs(v.time - data.time) < 60);
            if (volumeItem) {
                tooltipVolume.textContent = volumeItem.value.toLocaleString();
            } else {
                tooltipVolume.textContent = '--';
            }
            
            // Position tooltip near mouse cursor
            tooltip.style.display = 'block';
            tooltip.style.transform = `translate(${param.point.x + 20}px, ${param.point.y - 80}px)`;
        }
    } else {
        tooltip.style.display = 'none';
    }
});

// Initialize chart
updateChartTitle();
loadChartData();

// Set up auto-refresh as fallback (every 30 seconds)
function setAutoRefresh() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
    }
    
    refreshInterval = setInterval(loadChartData, 30000);
}

// Set initial auto-refresh
setAutoRefresh();

// Handle window resize
window.addEventListener('resize', () => {
    chart.applyOptions({ width: chartContainer.clientWidth });
});

// Handle fullscreen change
document.addEventListener('fullscreenchange', () => {
    chart.applyOptions({ width: chartContainer.clientWidth, height: chartContainer.clientHeight });
});