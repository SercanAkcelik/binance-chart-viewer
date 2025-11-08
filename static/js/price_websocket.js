/**
 * Sadece Güncel Fiyat için Binance WebSocket
 * Hafif ve basit - backend değişikliği yok!
 */

// Format price with dynamic precision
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

class PriceWebSocket {
    constructor() {
        this.ws = null;
        this.currentSymbol = null;
        this.reconnectDelay = 1000;
        this.maxReconnectDelay = 30000;
        this.isConnected = false;
    }

    connect(symbol) {
        if (this.ws) {
            this.disconnect();
            // Wait for disconnect to complete
            return new Promise((resolve) => {
                setTimeout(() => {
                    this._doConnect(symbol);
                    resolve();
                }, 200);
            });
        } else {
            this._doConnect(symbol);
        }
    }

    _doConnect(symbol) {
        this.currentSymbol = symbol.toLowerCase();
        // Combined stream: hem aggTrade hem de ticker (stats için)
        const wsUrl = `wss://stream.binance.com:9443/stream?streams=${this.currentSymbol}@aggTrade/${this.currentSymbol}@ticker`;

        console.log(`💰 Güncel fiyat WebSocket bağlanıyor: ${symbol}`);

        try {
            this.ws = new WebSocket(wsUrl);

            this.ws.onopen = () => {
                console.log(`✅ Fiyat WebSocket bağlandı: ${symbol}`);
                this.isConnected = true;
                this.reconnectDelay = 1000; // Reset delay
            };

            this.ws.onmessage = (event) => {
                try {
                    const payload = JSON.parse(event.data);
                    if (payload.stream && payload.data) {
                        if (payload.stream.includes('@aggTrade')) {
                            this.updatePrice(payload.data);
                        } else if (payload.stream.includes('@ticker')) {
                            this.updateStats(payload.data);
                        }
                    }
                } catch (error) {
                    console.error('❌ WebSocket veri parse hatası:', error);
                }
            };

            this.ws.onerror = (error) => {
                console.error('❌ WebSocket hatası:', error);
            };

            this.ws.onclose = () => {
                console.log('🔴 Fiyat WebSocket kapandı');
                this.isConnected = false;
                this.scheduleReconnect();
            };

        } catch (error) {
            console.error('❌ WebSocket bağlantı hatası:', error);
            this.scheduleReconnect();
        }
    }

    updatePrice(data) {
        // aggTrade verisi: { p: "fiyat", q: "miktar", ... }
        const price = parseFloat(data.p);
        
        if (!isNaN(price)) {
            const priceElement = document.getElementById('currentPrice');
            if (priceElement) {
                // Animasyon efekti
                priceElement.style.transition = 'color 0.3s';
                priceElement.style.color = '#3179f5';
                priceElement.textContent = formatPrice(price);  // Dinamik precision
                
                // Rengi geri döndür
                setTimeout(() => {
                    priceElement.style.color = '#d1d4dc';
                }, 300);
            }
            
            // Console'a log (opsiyonel)
            // console.log(`💰 ${this.currentSymbol.toUpperCase()}: ${formatPrice(price)}`);
        }
    }

    updateStats(data) {
        // ticker verisi: { c: lastPrice, p: priceChange, P: priceChangePercent, h: high, l: low, v: volume }
        if (window.statsWS && typeof window.statsWS.updateStats === 'function') {
            window.statsWS.updateStats(data);
        }
    }

    scheduleReconnect() {
        if (!this.currentSymbol || !this.ws) return; // Don't reconnect if manually disconnected

        console.log(`🔄 ${this.reconnectDelay / 1000}s sonra yeniden bağlanılacak...`);
        
        setTimeout(() => {
            if (this.currentSymbol && !this.ws) {
                this.connect(this.currentSymbol);
            }
        }, this.reconnectDelay);

        // Exponential backoff
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
    }

    disconnect() {
        if (this.ws) {
            console.log('🛑 Fiyat WebSocket kapatılıyor...');
            try {
                // Remove all listeners to prevent reconnect
                this.ws.onopen = null;
                this.ws.onmessage = null;
                this.ws.onerror = null;
                this.ws.onclose = null;
                
                // Safe close with delay to prevent race condition
                if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
                    // Store reference to avoid race condition
                    const wsRef = this.ws;
                    setTimeout(() => {
                        try {
                            if (wsRef && (wsRef.readyState === WebSocket.OPEN || wsRef.readyState === WebSocket.CONNECTING)) {
                                wsRef.close();
                            }
                        } catch (e) {
                            console.warn('Delayed close error:', e);
                        }
                    }, 150);
                }
            } catch (e) {
                console.warn('WS close error:', e);
            }
            this.ws = null;
            this.isConnected = false;
        }
    }

    changeSymbol(symbol) {
        console.log(`🔄 Sembol değiştiriliyor: ${symbol}`);
        this.connect(symbol);
    }
}

// Global instance
window.priceWS = new PriceWebSocket();




