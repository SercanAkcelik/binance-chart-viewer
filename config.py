"""
Binance Chart Viewer - Configuration
Sadece grafik görüntüleme için yapılandırma ayarları
"""

import os
from dotenv import load_dotenv

# .env dosyasını yükle (opsiyonel)
load_dotenv()

# Binance API Base URL (Public API - Anahtar gerektirmez)
BINANCE_BASE_URL = "https://api.binance.com"
BINANCE_API_VERSION = "v3"

# Grafik Görünüm Ayarları
DEFAULT_SYMBOL = os.getenv('DEFAULT_SYMBOL', 'BTCUSDT')
DEFAULT_INTERVAL = os.getenv('DEFAULT_INTERVAL', '1m')

# Logging Configuration
LOG_LEVEL = "INFO"
LOG_MAX_BYTES = 10 * 1024 * 1024  # 10MB
LOG_BACKUP_COUNT = 5

# Popüler Semboller (Watchlist için)
VALID_SYMBOLS = [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "ADAUSDT", "XRPUSDT",
    "SOLUSDT", "DOTUSDT", "DOGEUSDT", "AVAXUSDT", "LINKUSDT"
]

# Legacy değişkenler (eski kodlarla uyumluluk için - kullanılmıyor)
BINANCE_API_KEY = ''
BINANCE_API_SECRET = ''
MIN_ORDER_AMOUNT_USDT = 10.0
MAX_ORDER_AMOUNT_USDT = 5000.0

def get_config():
    """Get current configuration as dictionary"""
    return {
        'binance_base_url': BINANCE_BASE_URL,
        'default_symbol': DEFAULT_SYMBOL,
        'default_interval': DEFAULT_INTERVAL,
        'valid_symbols': VALID_SYMBOLS
    }
