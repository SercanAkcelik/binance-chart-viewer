// Hisse önerileri için değişkenler
let stockSuggestionTimeout;
const stockInput = document.getElementById('stockInput');
const stockSuggestionsDiv = document.getElementById('stockSuggestions');

// Chart.js için değişken
let priceChart = null;

// Hisse yazmaya başladığında önerileri getir
stockInput.addEventListener('input', function() {
    const prefix = this.value.trim();
    
    // Önceki zaman aşımını temizle
    clearTimeout(stockSuggestionTimeout);
    
    // Yeni zaman aşımı ayarla (yazmayı durdurduktan 150ms sonra)
    stockSuggestionTimeout = setTimeout(() => {
        if (prefix.length > 0) {
            fetch(`/api/search_symbols?prefix=${encodeURIComponent(prefix)}&type=stock`)
                .then(response => response.json())
                .then(symbols => {
                    showStockSuggestions(symbols);
                })
                .catch(error => {
                    console.error('Hisse öneri hatası:', error);
                    hideStockSuggestions();
                });
        } else {
            hideStockSuggestions();
        }
    }, 150);
});

// Hisse önerileri göster
function showStockSuggestions(symbols) {
    if (symbols.length === 0) {
        hideStockSuggestions();
        return;
    }
    
    // Önerileri temizle
    stockSuggestionsDiv.innerHTML = '';
    
    // Önerileri ekle
    symbols.forEach(symbol => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `<span class="symbol-badge">${symbol}</span>`;
        item.addEventListener('click', () => {
            stockInput.value = symbol;
            hideStockSuggestions();
            // Fiyatı otomatik olarak getir
            document.getElementById('stockForm').dispatchEvent(new Event('submit'));
        });
        stockSuggestionsDiv.appendChild(item);
    });
    
    // Önerileri göster
    stockSuggestionsDiv.classList.remove('d-none');
}

// Hisse önerileri gizle
function hideStockSuggestions() {
    stockSuggestionsDiv.classList.add('d-none');
    stockSuggestionsDiv.innerHTML = '';
}

// Input dışına tıklandığında önerileri gizle
document.addEventListener('click', function(e) {
    if (!stockInput.contains(e.target) && !stockSuggestionsDiv.contains(e.target)) {
        hideStockSuggestions();
    }
});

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
    
    // Mum (candlestick) grafiği için container
    const chartContainer = `
        <div class="mt-4">
            <h6 class="mb-3"><i class="bi bi-bar-chart-line"></i> 24 Saatlik Fiyat Grafiği</h6>
            <div class="chart-container">
                <canvas id="priceChart"></canvas>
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
                    <span>${parseFloat(data.last_price).toFixed(data.symbol.endsWith('TRY') ? 2 : 8)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Alış (Bid):</span>
                    <span class="bid-price">${parseFloat(data.bid).toFixed(data.symbol.endsWith('TRY') ? 2 : 8)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Satış (Ask):</span>
                    <span class="ask-price">${parseFloat(data.ask).toFixed(data.symbol.endsWith('TRY') ? 2 : 8)}</span>
                </div>
            </div>
            
            <div class="glass-effect mb-3">
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s Değişim:</span>
                    <span class="${changeClass}">${changeSymbol} ${parseFloat(data.price_change_percent).toFixed(2)}%</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">Değişim Miktarı:</span>
                    <span class="${changeClass}">${parseFloat(data.price_change).toFixed(data.symbol.endsWith('TRY') ? 2 : 8)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s En Yüksek:</span>
                    <span>${parseFloat(data.high_price).toFixed(data.symbol.endsWith('TRY') ? 2 : 8)}</span>
                </div>
                <div class="data-row d-flex justify-content-between">
                    <span class="data-label">24s En Düşük:</span>
                    <span>${parseFloat(data.low_price).toFixed(data.symbol.endsWith('TRY') ? 2 : 8)}</span>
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
    
    // Mum grafiğini oluştur (DOM'un güncellenmesini bekleyin)
    setTimeout(() => {
        if (data.klines && data.klines.length > 0) {
            console.log('Creating candlestick chart with', data.klines.length, 'data points');
            createCandlestickChart(data.klines);
        } else {
            console.log('No klines data available for chart');
            // Hata mesajı göster
            const chartContainer = document.querySelector('.chart-container');
            if (chartContainer) {
                chartContainer.innerHTML = '<div class="alert alert-info">Grafik verisi bulunamadı.</div>';
            }
        }
    }, 100);
}

// Otomatik yenileme için değişkenler
let autoRefreshInterval = null;
let currentSymbol = null;
let isCrypto = false;

// Otomatik yenilemeyi başlat
function startAutoRefresh(symbol, isCryptoType = false) {
    // Önceki otomatik yenilemeyi durdur
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
    }
    
    currentSymbol = symbol;
    isCrypto = isCryptoType;
    
    // Her saniye veriyi yenile
    autoRefreshInterval = setInterval(() => {
        refreshPriceData();
    }, 1000); // 1 saniye = 1000 ms
}

// Otomatik yenilemeyi durdur
function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
        currentSymbol = null;
    }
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
            displayPriceData(data);
        }
    })
    .catch(error => {
        console.error('Otomatik yenileme hatası:', error);
    });
}

// Hisse form gönderimi
document.getElementById('stockForm').addEventListener('submit', function(e) {
    e.preventDefault();
    
    const submitButton = document.getElementById('stockSubmitButton');
    const normalText = submitButton.querySelector('.normal-text');
    const loadingSpinner = submitButton.querySelector('.loading');
    const priceResult = document.getElementById('priceResult');
    
    // Buton durumunu güncelle
    normalText.style.display = 'none';
    loadingSpinner.style.display = 'inline-block';
    submitButton.disabled = true;
    
    // Önceki sonuçları temizle
    priceResult.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-light" role="status"></div><p class="mt-2">Veriler yükleniyor...</p></div>';
    
    const symbol = stockInput.value.trim();
    
    // Hisse senetleri için özel API endpoint kullan
    fetch('/api/stock_price', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({symbol: symbol})
    })
    .then(response => response.json())
    .then(data => {
        if (data.error) {
            priceResult.innerHTML = `
                <div class="alert alert-danger" role="alert">
                    <i class="bi bi-exclamation-triangle"></i> ${data.error}
                </div>
            `;
            stopAutoRefresh(); // Hata durumunda otomatik yenilemeyi durdur
        } else {
            displayPriceData(data);
            // Otomatik yenilemeyi başlat
            startAutoRefresh(symbol, false);
        }
    })
    .catch(error => {
        priceResult.innerHTML = `
            <div class="alert alert-danger" role="alert">
                <i class="bi bi-exclamation-triangle"></i> Bir hata oluştu: ${error.message}
            </div>
        `;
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

// Candlestick grafiği oluşturma fonksiyonu
function createCandlestickChart(klines) {
    // Canvas elementinin varlığını kontrol et
    const canvas = document.getElementById('priceChart');
    if (!canvas) {
        console.error('Chart canvas not found');
        return;
    }
    
    // Chart container'ı kontrol et
    const chartContainer = document.querySelector('.chart-container');
    if (!chartContainer) {
        console.error('Chart container not found');
        return;
    }
    
    // Container'ın görünürlüğünü kontrol et
    console.log('Chart container style:', window.getComputedStyle(chartContainer));
    console.log('Chart container display:', window.getComputedStyle(chartContainer).display);
    console.log('Chart container visibility:', window.getComputedStyle(chartContainer).visibility);
    
    // Önceki grafiği temizle
    if (priceChart) {
        priceChart.destroy();
    }
    
    // Canvas elementini al
    const ctx = canvas.getContext('2d');
    
    // Kline verilerini Chart.js formatına dönüştür
    // Her kline verisi 12 elemanlı bir dizi: [time, open, high, low, close, volume, ...]
    const chartData = klines.map(k => {
        return {
            x: new Date(k[0]),    // time (açılış zamanı) - timestamp'i Date objesine çevir
            o: parseFloat(k[1]),   // open (açılış fiyatı)
            h: parseFloat(k[2]),   // high (en yüksek fiyat)
            l: parseFloat(k[3]),   // low (en düşük fiyat)
            c: parseFloat(k[4])    // close (kapanış fiyatı)
        };
    });
    
    console.log('Processed chart data:', chartData);
    
    // Chart.js yapılandırması - doğru candlestick gösterimi için
    try {
        priceChart = new Chart(ctx, {
            type: 'bar',
            data: {
                datasets: [{
                    label: 'Mum Verileri',
                    data: chartData,
                    backgroundColor: function(context) {
                        // Mum rengini kapanışa göre belirle (yeşil/artış, kırmızı/düşüş)
                        const dataPoint = context.dataset.data[context.dataIndex];
                        return dataPoint.c >= dataPoint.o ? 
                            'rgba(40, 167, 69, 0.8)' :  // Yeşil (artış)
                            'rgba(220, 53, 69, 0.8)';   // Kırmızı (düşüş)
                    },
                    borderColor: function(context) {
                        // Kenarlık rengini kapanışa göre belirle
                        const dataPoint = context.dataset.data[context.dataIndex];
                        return dataPoint.c >= dataPoint.o ? 
                            'rgba(40, 167, 69, 1)' :  // Yeşil (artış)
                            'rgba(220, 53, 69, 1)';   // Kırmızı (düşüş)
                    },
                    borderWidth: 1,
                    barPercentage: 0.9,
                    categoryPercentage: 0.9
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                parsing: {
                    xAxisKey: 'x',
                    yAxisKey: 'c'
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
                            color: '#fff',
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 12
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        },
                        ticks: {
                            color: '#fff',
                            callback: function(value) {
                                // Fiyatları uygun formatta göster
                                if (value >= 1) {
                                    return value.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
                                } else {
                                    return value.toFixed(6);
                                }
                            }
                        }
                    }
                },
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
                                    `Açılış: ${point.o >= 1 ? point.o.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : point.o.toFixed(6)}`,
                                    `Yüksek: ${point.h >= 1 ? point.h.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : point.h.toFixed(6)}`,
                                    `Düşük: ${point.l >= 1 ? point.l.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : point.l.toFixed(6)}`,
                                    `Kapanış: ${point.c >= 1 ? point.c.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : point.c.toFixed(6)}`
                                ];
                            }
                        }
                    }
                }
            }
        });
        
        console.log('Chart created successfully');
        console.log('Chart instance:', priceChart);
    } catch (error) {
        console.error('Error creating chart:', error);
        // Basit bir hata mesajı göster
        chartContainer.innerHTML = '<div class="alert alert-warning">Grafik oluşturulurken bir hata oluştu: ' + error.message + '</div>';
    }
}