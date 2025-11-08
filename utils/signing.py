"""
Request signing utilities for Binance API
Supports both HMAC-SHA256 and RSA signing methods
"""

import hmac
import hashlib
import base64
from urllib.parse import urlencode
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.backends import default_backend


def sign_request_hmac(params, api_secret):
    """HMAC-SHA256 ile request imzalama (eski yöntem)"""
    try:
        # Query string oluştur
        query_string = urlencode(params)
        
        # HMAC-SHA256 ile imzala
        signature = hmac.new(
            api_secret.encode('utf-8'),
            query_string.encode('utf-8'),
            hashlib.sha256
        ).hexdigest()
        
        return signature
        
    except Exception as e:
        print(f"❌ HMAC signing error: {e}")
        return None


def sign_request_rsa(params, private_key_pem):
    """RSA Private Key ile request imzalama (yeni yöntem)"""
    try:
        from cryptography.hazmat.primitives.serialization import load_pem_private_key
        
        # Query string oluştur
        query_string = urlencode(params)
        
        # PEM key'in geçerli olup olmadığını kontrol et
        if not private_key_pem or not isinstance(private_key_pem, str):
            print("❌ Invalid private key format")
            return None
        
        if not ('-----BEGIN' in private_key_pem and '-----END' in private_key_pem):
            print("❌ Private key must be in PEM format")
            return None
        
        # PEM formatındaki private key'i yükle
        try:
            # Önce standart PKCS#8 formatını dene (-----BEGIN PRIVATE KEY-----)
            private_key = load_pem_private_key(
                private_key_pem.encode('utf-8'),
                password=None,
                backend=default_backend()
            )
        except Exception:
            # Eğer başarısız olursa RSA formatını dene (-----BEGIN RSA PRIVATE KEY-----)
            private_key = serialization.load_pem_private_key(
                private_key_pem.encode('utf-8'),
                password=None,
                backend=default_backend()
            )
        
        # RSA ile imzala (PKCS1v15 padding kullanarak)
        signature_bytes = private_key.sign(
            query_string.encode('utf-8'),
            padding.PKCS1v15(),
            hashes.SHA256()
        )
        
        # Base64 encode et
        signature = base64.b64encode(signature_bytes).decode('utf-8')
        
        return signature
        
    except Exception as e:
        print(f"❌ RSA signing error: {e}")
        return None


def sign_request(params, api_secret):
    """Akıllı imzalama - RSA veya HMAC otomatik seçim"""
    # Eğer secret key PEM formatında ise RSA kullan
    if '-----BEGIN' in api_secret:
        return sign_request_rsa(params, api_secret)
    else:
        return sign_request_hmac(params, api_secret)











