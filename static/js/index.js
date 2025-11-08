// Kripto önerileri için değişkenler
let cryptoSuggestionTimeout;
const cryptoInput = document.getElementById('cryptoInput');
const cryptoSuggestionsDiv = document.getElementById('cryptoSuggestions');

// LightweightCharts için değişkenler
let priceChart = null;
let candlestickSeries = null;
let volumeSeries = null;
let chartData = [];
let volumeData = [];
let currentTimeframe = '1h'; // Varsayılan zaman dilimi

// Format price with dynamic precision for very small coins
function formatPrice(price) {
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

// Kripto yazmaya başladığında önerileri getir
cryptoInput.addEventListener('input', function() {
    const prefix = this.value.trim();
    
    // Önceki zaman aşımını temizle
    clearTimeout(cryptoSuggestionTimeout);
    
    // Yeni zaman aşımı ayarla (yazmayı durdurduktan 150ms sonra)
    cryptoSuggestionTimeout = setTimeout(() => {
        if (prefix.length > 0) {
            fetch(`/api/search_symbols?prefix=${encodeURIComponent(prefix)}&type=crypto`)
                .then(response => response.json())
                .then(symbols => {
                    showCryptoSuggestions(symbols);
                })
                .catch(error => {
                    console.error('Kripto öneri hatası:', error);
                    hideCryptoSuggestions();
                });
        } else {
            hideCryptoSuggestions();
        }
    }, 150);
});

// Kripto önerileri göster
function showCryptoSuggestions(symbols) {
    if (symbols.length === 0) {
        hideCryptoSuggestions();
        return;
    }
    
    // Önerileri temizle
    cryptoSuggestionsDiv.innerHTML = '';
    
    // Önerileri ekle
    symbols.forEach(symbol => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `<span class="symbol-badge">${symbol}</span>`;
        item.addEventListener('click', () => {
            cryptoInput.value = symbol;
            hideCryptoSuggestions();
            // Fiyatı otomatik olarak getir
            document.getElementById('cryptoForm').dispatchEvent(new Event('submit'));
        });
        cryptoSuggestionsDiv.appendChild(item);
    });
    
    // Önerileri göster
    cryptoSuggestionsDiv.classList.remove('d-none');
}

// Kripto önerileri gizle
function hideCryptoSuggestions() {
    cryptoSuggestionsDiv.classList.add('d-none');
    cryptoSuggestionsDiv.innerHTML = '';
}

// Input dışına tıklandığında önerileri gizle
document.addEventListener('click', function(e) {
    if (!cryptoInput.contains(e.target) && !cryptoSuggestionsDiv.contains(e.target)) {
        hideCryptoSuggestions();
    }
});

// Zaman dilimi değişikliği artık sadece grafik başlığındaki dropdown'dan yapılıyor

// Fiyat verilerini görüntüleme fonksiyonu
function displayPriceData(data) {
    const priceResult = document.getElementById('priceResult');
    
    // Fiyat değişimine göre sınıf belirle
    const changeClass = data.price_change_percent >= 0 ? 'positive-change' : 'negative-change';
    const changeSymbol = data.price_change_percent >= 0 ? '<i class="bi bi-arrow-up"></i>' : '<i class="bi bi-arrow-down"></i>';
    
    // Kline verilerinden son 3 saati al
    let klineInfo = '';
    if (data.klines && data.klines.length > 0) {
        const lastKlines = data.klines.slice(-3);
        klineInfo = `
            <div class="mt-3">
                <h6 class="mb-2"><i class="bi bi-graph-up"></i> Son 3 Saatlik Fiyatlar</h6>
                <div class="row small">
                    ${lastKlines.map(k => {
                        const openTime = new Date(k[0]).toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'});
                        return `
                            <div class="col-4">
                                <div class="glass-effect p-2 text-center">
                                    <div class="fw-bold">${openTime}</div>
                                    <div>${parseFloat(k[4]).toFixed(data.symbol.endsWith('TRY') ? 2 : 6)}</div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }
    
    // Sembol bilgileri
    let symbolInfo = '';
    if (data.symbol_info) {
        const info = data.symbol_info;
        symbolInfo = `
            <div class="mt-3">
                <h6 class="mb-2"><i class="bi bi-info-circle"></i> Sembol Bilgileri</h6>
                <div class="row small">
                    <div class="col-6">Durum:</div>
                    <div class="col-6">${info.status}</div>
                    <div class="col-6">Taban Varlık:</div>
                    <div class="col-6">${info.baseAsset}</div>
                    <div class="col-6">Karşı Varlık:</div>
                    <div class="col-6">${info.quoteAsset}</div>
                </div>
            </div>
        `;
    }
    
    // Zaman dilimi etiketi
    const timeframeLabels = {
        "1m": "1 Dakika",
        "5m": "5 Dakika", 
        "15m": "15 Dakika",
        "30m": "30 Dakika",
        "1h": "1 Saat",
        "4h": "4 Saat",
        "1d": "1 Gün",
        "1w": "1 Hafta",
        "1M": "1 Ay"
    };
    
    const currentTimeframeLabel = timeframeLabels[data.timeframe] || "1 Saat";
    
    // Mum (candlestick) grafiği için container
    const chartContainer = `
        <div class="mt-4">
            <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="mb-0"><i class="bi bi-bar-chart-line"></i> Fiyat Grafiği</h6>
                <select class="form-select search-box" id="chartTimeframeSelect" style="width: auto; min-width: 120px;">
                    <option value="1m" ${data.timeframe === '1m' ? 'selected' : ''}>1 Dakika</option>
                    <option value="5m" ${data.timeframe === '5m' ? 'selected' : ''}>5 Dakika</option>
                    <option value="15m" ${data.timeframe === '15m' ? 'selected' : ''}>15 Dakika</option>
                    <option value="30m" ${data.timeframe === '30m' ? 'selected' : ''}>30 Dakika</option>
                    <option value="1h" ${data.timeframe === '1h' ? 'selected' : ''}>1 Saat</option>
                    <option value="4h" ${data.timeframe === '4h' ? 'selected' : ''}>4 Saat</option>
                    <option value="1d" ${data.timeframe === '1d' ? 'selected' : ''}>1 Gün</option>
                    <option value="1w" ${data.timeframe === '1w' ? 'selected' : ''}>1 Hafta</option>
                    <option value="1M" ${data.timeframe === '1M' ? 'selected' : ''}>1 Ay</option>
                </select>
            </div>
            <div class="chart-container">
                <div id="priceChart"></div>
                <div class="chart-tooltip" id="chart-tooltip">
                    <div class="tooltip-header" id="tooltip-time">--:--:--</div>
                    <div class="tooltip-row">
                        <span class="tooltip-label">Açılış:</span>
                        <span class="tooltip-value" id="tooltip-open">--</span>
                    </div>
                    <div class="tooltip-row">
                        <span class="tooltip-label">Yüksek:</span>
                        <span class="tooltip-value" id="tooltip-high">--</span>
                    </div>
                    <div class="tooltip-row">
                        <span class="tooltip-label">Düşük:</span>
                        <span class="tooltip-value" id="tooltip-low">--</span>
                    </div>
                    <div class="tooltip-row">
                        <span class="tooltip-label">Kapanış:</span>
                        <span class="tooltip-value" id="tooltip-close">--</span>
                    </div>
                    <div class="tooltip-row">
                        <span class="tooltip-label">Hacim:</span>
                        <span class="tooltip-value" id="tooltip-volume">--</span>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    priceResult.innerHTML = `
        <div class="price-display">
            <div class="text-center mb-4">
                <span class="symbol-badge fs-5">${data.symbol}</span>
            </div>
            
            <div class="glass-effect mb-3">
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Son Fiyat:</span>
                    <span>${data.symbol.endsWith('TRY') ? parseFloat(data.last_price).toFixed(2) : formatPrice(data.last_price)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Alış (Bid):</span>
                    <span class="bid-price">${data.symbol.endsWith('TRY') ? parseFloat(data.bid).toFixed(2) : formatPrice(data.bid)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Satış (Ask):</span>
                    <span class="ask-price">${data.symbol.endsWith('TRY') ? parseFloat(data.ask).toFixed(2) : formatPrice(data.ask)}</span>
                </div>
            </div>
            
            <div class="glass-effect mb-3">
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s Değişim:</span>
                    <span class="${changeClass}">${changeSymbol} ${parseFloat(data.price_change_percent).toFixed(2)}%</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Değişim Miktarı:</span>
                    <span class="${changeClass}">${data.symbol.endsWith('TRY') ? parseFloat(data.price_change).toFixed(2) : formatPrice(Math.abs(data.price_change))}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s En Yüksek:</span>
                    <span>${data.symbol.endsWith('TRY') ? parseFloat(data.high_price).toFixed(2) : formatPrice(data.high_price)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s En Düşük:</span>
                    <span>${data.symbol.endsWith('TRY') ? parseFloat(data.low_price).toFixed(2) : formatPrice(data.low_price)}</span>
                </div>
            </div>
            
            <div class="glass-effect">
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s Hacim (${data.symbol.substring(data.symbol.length-3)}):</span>
                    <span>${parseFloat(data.volume).toFixed(2)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s Hacim (USDT):</span>
                    <span>${parseFloat(data.quote_volume).toFixed(2)}</span>
                </div>
            </div>
            
            ${klineInfo}
            ${chartContainer}
            ${symbolInfo}
        </div>
    `;
    
    // Debug: Check if klines data exists
    console.log('Klines data:', data.klines);
    console.log('Data object:', data);
    
    // Mum grafiğini oluştur (DOM'un güncellenmesini bekleyin)
    setTimeout(() => {
        console.log('Chart container aranıyor...');
        const chartContainer = document.getElementById('priceChart');
        console.log('Chart container bulundu:', chartContainer);
        
        // Grafik başlığındaki dropdown için event listener ekle
        const chartTimeframeSelect = document.getElementById('chartTimeframeSelect');
        if (chartTimeframeSelect) {
            chartTimeframeSelect.addEventListener('change', function() {
                const newTimeframe = this.value;
                console.log('Grafik başlığından zaman dilimi değişti:', newTimeframe);
                
                // Grafiği yeni zaman dilimi ile güncelle
                if (currentSymbol) {
                    console.log('Grafik başlığından zaman dilimi değişikliği:', currentSymbol, newTimeframe);
                    loadChartWithTimeframe(currentSymbol, newTimeframe);
                } else {
                    console.log('currentSymbol bulunamadı, grafik güncellenemiyor');
                }
            });
        }
        
        // Grafik oluştur veya güncelle
        if (data.klines && data.klines.length > 0) {
            console.log('Grafik oluşturuluyor/güncelleniyor:', data.klines.length, 'data points');
            console.log('First kline:', data.klines[0]);
            console.log('Timeframe:', data.timeframe);
            
            // Eski grafiği temizle
            if (priceChart) {
                console.log('Eski grafik temizleniyor...');
                priceChart.remove();
                priceChart = null;
                candlestickSeries = null;
                volumeSeries = null;
            }
            
            // Yeni grafik oluştur
            createCandlestickChart(data.klines);
        } else {
            console.log('No klines data available for chart');
            console.log('Available data keys:', Object.keys(data));
            
            // Test verisi ile grafik oluştur
            console.log('Creating test chart with sample data...');
            const testData = generateTestKlineData();
            createCandlestickChart(testData);
        }
    }, 500); // Timeout'u artırdık
}

// Otomatik yenileme için değişkenler
let autoRefreshInterval = null;
let currentSymbol = null;
let isCrypto = true;

// Otomatik yenilemeyi başlat
function startAutoRefresh(symbol, isCryptoType = true) {
    // Önceki otomatik yenilemeyi durdur
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
    }
    
    currentSymbol = symbol;
    isCrypto = isCryptoType;
    
    // Her 3 saniyede bir veriyi yenile
    autoRefreshInterval = setInterval(() => {
        refreshPriceData();
    }, 3000); // 3 saniye = 3000 ms
}

// Otomatik yenilemeyi durdur
function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
        currentSymbol = null;
    }
}

// Yeni zaman dilimi ile grafik yükle
function loadChartWithTimeframe(coin, timeframe) {
    console.log('Yeni zaman dilimi ile grafik yükleniyor:', coin, timeframe);
    
    const submitButton = document.getElementById('cryptoSubmitButton');
    const normalText = submitButton.querySelector('.normal-text');
    const loadingSpinner = submitButton.querySelector('.loading');
    const priceResult = document.getElementById('priceResult');
    
    // Buton durumunu güncelle
    if (normalText && loadingSpinner) {
        normalText.style.display = 'none';
        loadingSpinner.style.display = 'inline-block';
        submitButton.disabled = true;
    }
    
    // Yükleme mesajı göster
    priceResult.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-light" role="status"></div><p class="mt-2">Yeni zaman dilimi yükleniyor...</p></div>';
    
    console.log('API isteği gönderiliyor:', {coin: coin, timeframe: timeframe});
    
    // API'ye zaman dilimi ile istek gönder
    fetch('/api/price_with_timeframe', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            coin: coin,
            timeframe: timeframe
        })
    })
    .then(response => {
        console.log('API yanıtı alındı:', response.status);
        return response.json();
    })
    .then(data => {
        console.log('API verisi:', data);
        if (data.error) {
            console.error('API hatası:', data.error);
            priceResult.innerHTML = `
                <div class="alert alert-danger" role="alert">
                    <i class="bi bi-exclamation-triangle"></i> ${data.error}
                </div>
            `;
        } else {
            console.log('Veri başarıyla alındı, grafik güncelleniyor...');
            displayPriceData(data);
            // Otomatik yenilemeyi yeni zaman dilimi ile başlat
            if (autoRefreshInterval) {
                stopAutoRefresh();
            }
            startAutoRefresh(coin, true);
        }
    })
    .catch(error => {
        console.error('Fetch hatası:', error);
        priceResult.innerHTML = `
            <div class="alert alert-danger" role="alert">
                <i class="bi bi-exclamation-triangle"></i> Bir hata oluştu: ${error.message}
            </div>
        `;
    })
    .finally(() => {
        // Buton durumunu sıfırla
        if (normalText && loadingSpinner) {
            normalText.style.display = 'inline';
            loadingSpinner.style.display = 'none';
            submitButton.disabled = false;
        }
    });
}

// Fiyat verilerini yenile
function refreshPriceData() {
    if (!currentSymbol) return;
    
    const endpoint = isCrypto ? '/api/price' : '/api/stock_price';
    const payload = isCrypto ? {coin: currentSymbol} : {symbol: currentSymbol};
    
    fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
    })
    .then(response => response.json())
    .then(data => {
        if (!data.error) {
            // Sadece fiyat bilgilerini güncelle, grafiği yeniden oluşturma
            updatePriceInfo(data);
            
            // Grafik varsa sadece veriyi güncelle
            if (priceChart && data.klines && data.klines.length > 0) {
                updateChartData(data.klines);
            }
        }
    })
    .catch(error => {
        console.error('Otomatik yenileme hatası:', error);
    });
}

// Indicator button click event
document.getElementById('indicatorButton').addEventListener('click', function() {
    const symbol = this.closest('#indicatorButtonContainer').dataset.symbol;
    if (symbol) {
        calculateIndicators(symbol);
    }
});

// Form gönderim olayını güncelle
document.getElementById('cryptoForm').addEventListener('submit', function(e) {
    e.preventDefault();
    
    const submitButton = document.getElementById('cryptoSubmitButton');
    const normalText = submitButton.querySelector('.normal-text');
    const loadingSpinner = submitButton.querySelector('.loading');
    const priceResult = document.getElementById('priceResult');
    const indicatorButtonContainer = document.getElementById('indicatorButtonContainer');
    
    // Buton durumunu güncelle
    normalText.style.display = 'none';
    loadingSpinner.style.display = 'inline-block';
    submitButton.disabled = true;
    
    // Önceki sonuçları temizle
    priceResult.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-light" role="status"></div><p class="mt-2">Veriler yükleniyor...</p></div>';
    
    const coin = cryptoInput.value.trim();
    const timeframe = '1m'; // Varsayılan zaman dilimi
    
    fetch('/api/price_with_timeframe', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            coin: coin,
            timeframe: timeframe
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.error) {
            priceResult.innerHTML = `
                <div class="alert alert-danger" role="alert">
                    <i class="bi bi-exclamation-triangle"></i> ${data.error}
                </div>
            `;
            indicatorButtonContainer.style.display = 'none';
            stopAutoRefresh(); // Hata durumunda otomatik yenilemeyi durdur
        } else {
            displayPriceData(data);
            // Show indicator button
            indicatorButtonContainer.style.display = 'block';
            // Store data for indicator calculation
            indicatorButtonContainer.dataset.symbol = data.symbol;
            
            // Otomatik yenilemeyi başlat (sadece ilk kez)
            if (!autoRefreshInterval) {
                startAutoRefresh(coin, true);
            }
        }
    })
    .catch(error => {
        priceResult.innerHTML = `
            <div class="alert alert-danger" role="alert">
                <i class="bi bi-exclamation-triangle"></i> Bir hata oluştu: ${error.message}
            </div>
        `;
        indicatorButtonContainer.style.display = 'none';
        stopAutoRefresh(); // Hata durumunda otomatik yenilemeyi durdur
    })
    .finally(() => {
        // Buton durumunu sıfırla
        normalText.style.display = 'inline';
        loadingSpinner.style.display = 'none';
        submitButton.disabled = false;
    });
});

// Sayfa kapatıldığında otomatik yenilemeyi durdur
window.addEventListener('beforeunload', function() {
    stopAutoRefresh();
});

// Teknik göstergeleri hesaplama fonksiyonu
function calculateIndicators(symbol) {
    const indicatorButton = document.getElementById('indicatorButton');
    const originalText = indicatorButton.innerHTML;
    
    // Butonu yükleme durumuna getir
    indicatorButton.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Hesaplanıyor...';
    indicatorButton.disabled = true;
    
    // API çağrısı yap
    fetch('/api/indicators', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({symbol: symbol})
    })
    .then(response => response.json())
    .then(data => {
        if (data.error) {
            alert('Hata: ' + data.error);
        } else {
            // Göstergeleri göster
            showIndicators(data);
        }
    })
    .catch(error => {
        alert('Bir hata oluştu: ' + error.message);
    })
    .finally(() => {
        // Butonu eski haline getir
        indicatorButton.innerHTML = originalText;
        indicatorButton.disabled = false;
    });
}

// Göstergeleri gösterme fonksiyonu
function showIndicators(data) {
    const priceResult = document.getElementById('priceResult');
    
    // Mevcut içeriği al
    const currentContent = priceResult.innerHTML;
    
    // Göstergeleri ekle
    const indicatorsHtml = `
        <div class="mt-4">
            <h6 class="mb-3"><i class="bi bi-activity"></i> Teknik Göstergeler</h6>
            <div class="glass-effect">
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24 Periyotluk MA:</span>
                    <span>${parseFloat(data.moving_average).toFixed(8)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">14 Periyotluk RSI:</span>
                    <span>${parseFloat(data.rsi).toFixed(2)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Trend:</span>
                    <span>${data.trend}</span>
                </div>
            </div>
        </div>
    `;
    
    // Göstergeleri mevcut içeriğe ekle
    priceResult.innerHTML = currentContent + indicatorsHtml;
}

// TradingView tarzı candlestick grafiği oluşturma fonksiyonu
function createCandlestickChart(klines) {
    console.log('createCandlestickChart called with:', klines);
    
    // Chart container'ı kontrol et
    const chartContainer = document.getElementById('priceChart');
    if (!chartContainer) {
        console.error('Chart container not found - priceChart ID bulunamadı');
        return;
    }
    
    console.log('Chart container found:', chartContainer);
    console.log('Container dimensions:', {
        width: chartContainer.offsetWidth,
        height: chartContainer.offsetHeight
    });
    
    // Container boyutlarını ayarla
    chartContainer.style.width = '100%';
    chartContainer.style.height = '500px';
    chartContainer.style.minHeight = '500px';
    
    // LightweightCharts kütüphanesinin yüklenip yüklenmediğini kontrol et
    if (typeof LightweightCharts === 'undefined') {
        console.error('LightweightCharts library not loaded, trying Chart.js fallback');
        createChartJSCandlestickChart(klines);
        return;
    }
    
    console.log('LightweightCharts library loaded successfully');
    
    // Önceki grafiği temizle
    if (priceChart) {
        priceChart.remove();
    }
    
    // LightweightCharts yapılandırması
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
    
    try {
        // Chart oluştur
        priceChart = LightweightCharts.createChart(chartContainer, chartConfig);
        
        // Candlestick serisi oluştur
        candlestickSeries = priceChart.addCandlestickSeries({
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
        // Mumlar için üst alanı ayır (hacimle çakışmayı önle)
        candlestickSeries.applyOptions({
            priceScaleId: 'right',
            scaleMargins: { 
                top: 0.1,     // üstten %10 boşluk
                bottom: 0.35  // alttan %35 boşluk (hacim için)
            }
        });
        
        // Volume serisi oluştur
        volumeSeries = priceChart.addHistogramSeries({
            color: '#26a69a',
            priceFormat: {
                type: 'volume',
            },
            priceScaleId: '',
            scaleMargins: {
                top: 0.7,     // üstten %70 boşluk (mumlar için)
                bottom: 0.05  // alttan %5 boşluk
            },
        });

        // Container boyutu değiştiğinde grafiği yeniden boyutlandır (orantılar korunur)
        try {
            const ro = new ResizeObserver(() => {
                if (priceChart && chartContainer) {
                    priceChart.applyOptions({
                        width: chartContainer.clientWidth,
                        height: chartContainer.clientHeight
                    });
                }
            });
            ro.observe(chartContainer);
            window.addEventListener('resize', () => {
                if (priceChart) {
                    priceChart.applyOptions({ width: chartContainer.clientWidth });
                }
            });
        } catch (e) {
            console.warn('ResizeObserver not available', e);
        }
        
        // Kline verilerini LightweightCharts formatına dönüştür
        console.log('Converting klines data...');
        console.log('Sample kline:', klines[0]);
        
        chartData = klines.map(k => {
            const dataPoint = {
                time: k[0] / 1000, // milliseconds to seconds
                open: parseFloat(k[1]),
                high: parseFloat(k[2]),
                low: parseFloat(k[3]),
                close: parseFloat(k[4]),
            };
            console.log('Converted data point:', dataPoint);
            return dataPoint;
        });
        
        console.log('Chart data prepared:', chartData.length, 'points');
        console.log('First chart data point:', chartData[0]);
        
        // Volume verilerini hazırla
        volumeData = klines.map(k => ({
            time: k[0] / 1000,
            value: parseFloat(k[5]),
            color: parseFloat(k[4]) >= parseFloat(k[1]) ? 
                'rgba(0, 184, 125, 0.5)' : 
                'rgba(239, 83, 80, 0.5)',
        }));
        
        console.log('Volume data prepared:', volumeData.length, 'points');
        
        // Verileri grafiğe yükle
        console.log('Setting data to chart...');
        try {
            candlestickSeries.setData(chartData);
            console.log('Candlestick data set successfully');
        } catch (error) {
            console.error('Error setting candlestick data:', error);
        }
        
        try {
            volumeSeries.setData(volumeData);
            console.log('Volume data set successfully');
        } catch (error) {
            console.error('Error setting volume data:', error);
        }
        
        // Crosshair olaylarını ayarla
        priceChart.subscribeCrosshairMove(param => {
            if (param.time && param.seriesData.size > 0) {
                const data = param.seriesData.get(candlestickSeries);
                if (data) {
                    updateTooltip(data, param.point);
                }
            } else {
                hideTooltip();
            }
        });
        
        // Grafik zaman ölçeğini içeriğe sığdır
        priceChart.timeScale().fitContent();
        
        console.log('TradingView tarzı grafik başarıyla oluşturuldu');
        console.log('Chart instance:', priceChart);
        
    } catch (error) {
        console.error('Grafik oluşturma hatası:', error);
        chartContainer.innerHTML = '<div class="alert alert-warning">Grafik oluşturulurken bir hata oluştu: ' + error.message + '</div>';
    }
}

// Tooltip güncelleme fonksiyonu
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
        
        // Volume verisini bul
        const volumeItem = volumeData.find(v => Math.abs(v.time - data.time) < 60);
        if (volumeItem) {
            tooltipVolume.textContent = volumeItem.value.toLocaleString();
        } else {
            tooltipVolume.textContent = '--';
        }
        
        // Tooltip pozisyonunu ayarla
        tooltip.style.display = 'block';
        tooltip.style.left = (point.x + 20) + 'px';
        tooltip.style.top = (point.y - 80) + 'px';
    }
}

// Tooltip gizleme fonksiyonu
function hideTooltip() {
    const tooltip = document.getElementById('chart-tooltip');
    if (tooltip) {
        tooltip.style.display = 'none';
    }
}

// Sadece fiyat bilgilerini güncelle (grafik yeniden oluşturmadan)
function updatePriceInfo(data) {
    // Fiyat değişimine göre sınıf belirle
    const changeClass = data.price_change_percent >= 0 ? 'positive-change' : 'negative-change';
    const changeSymbol = data.price_change_percent >= 0 ? '<i class="bi bi-arrow-up"></i>' : '<i class="bi bi-arrow-down"></i>';
    
    // Fiyat bilgilerini güncelle
    const priceElements = document.querySelectorAll('.price-display .data-row');
    if (priceElements.length > 0) {
        // Son fiyat
        const lastPriceElement = priceElements[0]?.querySelector('span:last-child');
        if (lastPriceElement) {
            lastPriceElement.textContent = data.symbol.endsWith('TRY') ? parseFloat(data.last_price).toFixed(2) : formatPrice(data.last_price);
        }
        
        // Alış fiyatı
        const bidElement = priceElements[1]?.querySelector('span:last-child');
        if (bidElement) {
            bidElement.textContent = data.symbol.endsWith('TRY') ? parseFloat(data.bid).toFixed(2) : formatPrice(data.bid);
        }
        
        // Satış fiyatı
        const askElement = priceElements[2]?.querySelector('span:last-child');
        if (askElement) {
            askElement.textContent = data.symbol.endsWith('TRY') ? parseFloat(data.ask).toFixed(2) : formatPrice(data.ask);
        }
        
        // 24s değişim
        const changeElement = priceElements[3]?.querySelector('span:last-child');
        if (changeElement) {
            changeElement.innerHTML = `${changeSymbol} ${parseFloat(data.price_change_percent).toFixed(2)}%`;
            changeElement.className = changeClass;
        }
        
        // Değişim miktarı
        const changeAmountElement = priceElements[4]?.querySelector('span:last-child');
        if (changeAmountElement) {
            changeAmountElement.textContent = data.symbol.endsWith('TRY') ? parseFloat(data.price_change).toFixed(2) : formatPrice(Math.abs(data.price_change));
            changeAmountElement.className = changeClass;
        }
        
        // En yüksek
        const highElement = priceElements[5]?.querySelector('span:last-child');
        if (highElement) {
            highElement.textContent = data.symbol.endsWith('TRY') ? parseFloat(data.high_price).toFixed(2) : formatPrice(data.high_price);
        }
        
        // En düşük
        const lowElement = priceElements[6]?.querySelector('span:last-child');
        if (lowElement) {
            lowElement.textContent = data.symbol.endsWith('TRY') ? parseFloat(data.low_price).toFixed(2) : formatPrice(data.low_price);
        }
        
        // Hacim
        const volumeElement = priceElements[7]?.querySelector('span:last-child');
        if (volumeElement) {
            volumeElement.textContent = parseFloat(data.volume).toFixed(2);
        }
        
        const quoteVolumeElement = priceElements[8]?.querySelector('span:last-child');
        if (quoteVolumeElement) {
            quoteVolumeElement.textContent = parseFloat(data.quote_volume).toFixed(2);
        }
    }
}

// Grafik verilerini güncelle (grafik yeniden oluşturmadan)
function updateChartData(klines) {
    if (!klines || klines.length === 0) {
        console.warn('updateChartData: Boş veri');
        return;
    }
    
    console.log('updateChartData çağrıldı:', klines.length, 'kline');
    
    try {
        // Grafik varsa temizle ve yeniden oluştur
        if (priceChart) {
            console.log('Eski grafik temizleniyor...');
            priceChart.remove();
            priceChart = null;
            candlestickSeries = null;
            volumeSeries = null;
        }
        
        // Yeni grafik oluştur
        console.log('Yeni grafik oluşturuluyor...');
        createCandlestickChart(klines);
        
        console.log('Grafik başarıyla güncellendi');
    } catch (error) {
        console.error('Grafik güncelleme hatası:', error);
    }
}

// Chart.js ile gerçek candlestick chart oluşturma fonksiyonu (fallback)
function createChartJSCandlestickChart(klines) {
    console.log('Creating Chart.js candlestick chart with', klines.length, 'data points');
    
    const chartContainer = document.getElementById('priceChart');
    if (!chartContainer) {
        console.error('Chart container not found');
        return;
    }
    
    // Önceki grafiği temizle
    if (priceChart) {
        priceChart.destroy();
    }
    
    // Canvas oluştur
    const canvas = document.createElement('canvas');
    canvas.id = 'chartCanvas';
    chartContainer.innerHTML = '';
    chartContainer.appendChild(canvas);
    
    // Kline verilerini Chart.js financial formatına dönüştür
    const chartData = klines.map(k => ({
        x: new Date(k[0]), // timestamp
        o: parseFloat(k[1]), // open
        h: parseFloat(k[2]), // high
        l: parseFloat(k[3]), // low
        c: parseFloat(k[4])  // close
    }));
    
    console.log('Chart.js data prepared:', chartData.length, 'points');
    
    try {
        // Chart.js financial chart oluştur
        priceChart = new Chart(canvas, {
            type: 'candlestick',
            data: {
                datasets: [{
                    label: 'Fiyat',
                    data: chartData,
                    color: {
                        up: '#00b87d',
                        down: '#ef5350',
                        unchanged: '#868993'
                    }
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            title: function(context) {
                                return new Date(context[0].raw.x).toLocaleString('tr-TR');
                            },
                            label: function(context) {
                                const point = context.raw;
                                return [
                                    `Açılış: ${point.o.toFixed(8)}`,
                                    `Yüksek: ${point.h.toFixed(8)}`,
                                    `Düşük: ${point.l.toFixed(8)}`,
                                    `Kapanış: ${point.c.toFixed(8)}`
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        type: 'time',
                        time: {
                            unit: 'hour',
                            displayFormats: {
                                hour: 'HH:mm'
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        },
                        ticks: {
                            color: '#fff'
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        },
                        ticks: {
                            color: '#fff',
                            callback: function(value) {
                                return value.toFixed(2);
                            }
                        }
                    }
                }
            }
        });
        
        console.log('Chart.js candlestick chart created successfully');
        
    } catch (error) {
        console.error('Chart.js candlestick chart error:', error);
        chartContainer.innerHTML = '<div class="alert alert-warning">Grafik oluşturulurken bir hata oluştu: ' + error.message + '</div>';
    }
}

// Test verisi oluşturma fonksiyonu
function generateTestKlineData() {
    const now = Date.now();
    const testData = [];
    
    for (let i = 23; i >= 0; i--) {
        const time = now - (i * 60 * 60 * 1000); // Her saat için
        const basePrice = 50000 + Math.random() * 10000; // 50000-60000 arası
        const open = basePrice + (Math.random() - 0.5) * 1000;
        const close = open + (Math.random() - 0.5) * 2000;
        const high = Math.max(open, close) + Math.random() * 500;
        const low = Math.min(open, close) - Math.random() * 500;
        const volume = Math.random() * 1000;
        
        testData.push([
            time, // timestamp
            open.toFixed(2), // open
            high.toFixed(2), // high
            low.toFixed(2), // low
            close.toFixed(2), // close
            volume.toFixed(2), // volume
            time + 3600000, // close time
            (volume * close).toFixed(2), // quote volume
            100, // trades
            (volume * 0.6).toFixed(2), // taker buy base
            (volume * close * 0.6).toFixed(2), // taker buy quote
            '0' // ignore
        ]);
    }
    
    console.log('Generated test data:', testData.length, 'points');
    return testData;
}
