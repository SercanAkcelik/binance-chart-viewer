/**
 * 24s İstatistikleri için Binance WebSocket (@ticker)
 * Hedef: Değişim %, En Yüksek, En Düşük, Hacim alanlarını gerçek zamanlı güncellemek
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

class StatsWebSocket {
    constructor() {
        this.ws = null;
        this.currentSymbol = null;
        this.reconnectDelay = 1000;
        this.maxReconnectDelay = 30000;
        this.isConnected = false;
    }

    connect(symbol) {
        // Artık combined stream üzerinden gelecek, ayrı bağlantı yok
        this.currentSymbol = symbol.toLowerCase();
        console.log(`📊 Stats artık combined stream üzerinden alınıyor: ${symbol}`);
    }

    updateStats(ticker) {
        // Binance 24h ticker alanları: P(change%), h(high), l(low), v(volume)
        const changePercent = parseFloat(ticker.P);
        const highPrice = parseFloat(ticker.h);
        const lowPrice = parseFloat(ticker.l);
        const volume = parseFloat(ticker.v);

        // Değişim %
        const changeElement = document.getElementById('priceChange');
        if (changeElement && !Number.isNaN(changePercent)) {
            changeElement.textContent = `${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`;
            changeElement.className = `stat-value ${changePercent >= 0 ? 'positive' : 'negative'}`;
        }

        // En yüksek / En düşük - Dinamik precision ile
        const highElement = document.getElementById('highPrice');
        const lowElement = document.getElementById('lowPrice');
        if (highElement && !Number.isNaN(highPrice)) {
            highElement.textContent = formatPrice(highPrice);
        }
        if (lowElement && !Number.isNaN(lowPrice)) {
            lowElement.textContent = formatPrice(lowPrice);
        }

        // Hacim (K/M kısaltma uyumlu)
        const volumeElement = document.getElementById('volume');
        if (volumeElement && !Number.isNaN(volume)) {
            const formatted = volume >= 1000000
                ? (volume / 1000000).toFixed(2) + 'M'
                : volume >= 1000
                    ? (volume / 1000).toFixed(2) + 'K'
                    : volume.toFixed(2);
            volumeElement.textContent = formatted;
        }
    }

    scheduleReconnect() {
        if (!this.currentSymbol) return;
        console.log(`🔄 Stats WS ${this.reconnectDelay / 1000}s sonra yeniden bağlanacak...`);
        setTimeout(() => {
            if (this.currentSymbol) {
                this.connect(this.currentSymbol);
            }
        }, this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
    }

    disconnect() {
        if (this.ws) {
            console.log('🛑 Stats WebSocket kapatılıyor...');
            this.ws.close();
            this.ws = null;
            this.isConnected = false;
        }
    }

    changeSymbol(symbol) {
        this.currentSymbol = symbol.toLowerCase();
        console.log(`🔄 Stats sembol değişti: ${symbol} (combined stream'den alınacak)`);
    }
}

// Global instance
window.statsWS = new StatsWebSocket();


