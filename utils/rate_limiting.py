"""
Rate limiting utilities for Binance API
Prevents exceeding API rate limits
"""

import time
from datetime import datetime

# Rate Limiting ve API Kontrolü
API_LIMITS = {
    'requests_per_minute': 1200,  # Binance API limiti
    'requests_per_second': 10,     # Güvenli limit
    'weight_per_minute': 6000,    # Weight limiti
    'kline_weight': 1,             # Kline çağrısı weight'i
    'ticker_weight': 1,            # Ticker çağrısı weight'i
    'order_weight': 1              # Emir çağrısı weight'i
}

# API çağrı takibi
API_CALLS = []


def check_rate_limit(weight=1):
    """Rate limit kontrolü - Binance API limitlerini aşmamak için"""
    try:
        now = time.time()
        
        # Son 1 dakikadaki çağrıları temizle
        global API_CALLS
        API_CALLS = [call_time for call_time in API_CALLS if now - call_time < 60]
        
        # Limitleri kontrol et
        if len(API_CALLS) >= API_LIMITS['requests_per_minute']:
            print(f"⚠️  Rate limit reached! Waiting...")
            time.sleep(1)
            return check_rate_limit(weight)
        
        # Weight limitini kontrol et
        total_weight = len(API_CALLS) * weight
        if total_weight >= API_LIMITS['weight_per_minute']:
            print(f"⚠️  Weight limit reached! Waiting...")
            time.sleep(1)
            return check_rate_limit(weight)
        
        # Çağrıyı kaydet
        API_CALLS.append(now)
        
        # 1 saniye içinde çok fazla çağrı kontrolü
        recent_calls = [call_time for call_time in API_CALLS if now - call_time < 1]
        if len(recent_calls) >= API_LIMITS['requests_per_second']:
            time.sleep(0.1)
        
        return True
        
    except Exception as e:
        print(f"❌ Rate limit check error: {e}")
        return False











