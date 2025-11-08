"""
Cache utilities for storing temporary data
"""

import time

# Global cache for symbols
_symbols_cache = {
    'data': [],
    'timestamp': 0
}
CACHE_DURATION = 300  # 5 minutes

# Global cache for minimum notional values
_min_notional_cache = {
    'data': {},  # {symbol: min_notional}
    'timestamp': 0
}
MIN_NOTIONAL_CACHE_DURATION = 3600  # 1 hour


def get_cached_symbols():
    """Get cached symbols if available and not expired"""
    if time.time() - _symbols_cache['timestamp'] < CACHE_DURATION:
        return _symbols_cache['data']
    return None


def cache_symbols(symbols):
    """Cache symbols data"""
    _symbols_cache['data'] = symbols
    _symbols_cache['timestamp'] = time.time()


def get_cached_min_notional(symbol=None):
    """
    Get cached minimum notional value(s)
    If symbol is provided, returns value for that symbol
    If symbol is None, returns entire cache
    """
    if time.time() - _min_notional_cache['timestamp'] < MIN_NOTIONAL_CACHE_DURATION:
        if symbol:
            return _min_notional_cache['data'].get(symbol)
        return _min_notional_cache['data']
    return None


def cache_min_notional(symbol, value):
    """Cache minimum notional value for a symbol"""
    # Initialize cache if empty
    if not _min_notional_cache['data']:
        _min_notional_cache['timestamp'] = time.time()
    
    _min_notional_cache['data'][symbol] = value
    
    # Update timestamp
    _min_notional_cache['timestamp'] = time.time()


def clear_cache():
    """Clear all caches"""
    global _symbols_cache, _min_notional_cache
    _symbols_cache = {'data': [], 'timestamp': 0}
    _min_notional_cache = {'data': {}, 'timestamp': 0}











