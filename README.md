# 📈 Binance Grafik Görüntüleme Uygulaması

Binance API kullanarak gerçek zamanlı kripto para fiyatlarını takip edebileceğiniz, profesyonel grafikler ile teknik analiz yapabileceğiniz web uygulaması.

## ✨ Özellikler

### 📊 Grafik ve Görselleştirme
- **Gerçek Zamanlı Fiyat Takibi**: WebSocket ile 1 saniyede güncellenen canlı veriler
- **Çoklu Zaman Dilimleri**: 1m, 5m, 15m, 30m, 1h, 4h, 1d, 1w, 1M
- **TradingView Entegrasyonu**: Profesyonel grafik görünümü
- **Heikin Ashi Mumları**: Trend analizi için gelişmiş mum formatı
- **Teknik İndikatörler**: RSI, Moving Average ve daha fazlası

### 📱 Kullanıcı Arayüzü
- **Watchlist**: Favori coinlerinizi tek sayfada takip edin
- **Coin Arama**: Hızlı sembol arama ve öneri sistemi
- **Responsive Tasarım**: Masaüstü ve mobil uyumlu
- **Türkçe Arayüz**: Tamamen Türkçe kullanıcı deneyimi
- **24 Saat İstatistikleri**: Hacim, değişim yüzdesi, yüksek/düşük fiyatlar

## 🚀 Kurulum

### Gereksinimler
- Python 3.8 veya üzeri

### 1. Projeyi İndirin

```bash
git clone https://github.com/kullaniciadi/binance.git
cd binance
```

### 2. Sanal Ortam Oluşturun

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# Linux/Mac
python3 -m venv venv
source venv/bin/activate
```

### 3. Bağımlılıkları Yükleyin

```bash
pip install -r requirements.txt
```

### 4. Yapılandırma (Opsiyonel)

Proje kök dizininde `.env` dosyası oluşturabilirsiniz (opsiyonel):

```env
# Varsayılan Görünüm Ayarları
DEFAULT_SYMBOL=BTCUSDT
DEFAULT_INTERVAL=1m
```

**Not**: Bu uygulama sadece genel Binance API'lerini kullanır ve **API anahtarı gerektirmez**. Tüm veriler public endpoint'lerden çekilir.

## 🎯 Kullanım

### Uygulamayı Başlatın

```bash
python web_app.py
```

Uygulama `http://localhost:5000` adresinde başlayacaktır.

### Ana Sayfalar

#### 1. Ana Sayfa (`/`)
- Coin arama ve fiyat görüntüleme
- Gerçek zamanlı grafik gösterimi
- 24 saat istatistikleri

#### 2. Watchlist (`/stocks`)
- Kripto paralar, forex ve trading çiftleri
- Tüm favorilerinizi tek sayfada görün
- Otomatik güncellenen fiyatlar

#### 3. TradingView Grafiği (`/tradingview`)
- Profesyonel grafik analizi
- Çoklu indikatör desteği
- Çizim araçları

#### 4. Gerçek Zamanlı Grafik (`/realtime`)
- 1 saniyede güncellenen canlı veriler
- WebSocket bağlantısı
- Düşük gecikme süresi

## 📚 API Endpoints

### Fiyat Bilgileri

```bash
# Coin fiyatı al
POST /api/price
Content-Type: application/json
{
  "coin": "btc"
}

# Belirli zaman dilimi ile fiyat al
POST /api/price_with_timeframe
{
  "coin": "eth",
  "timeframe": "1h"
}

# Ticker bilgisi
GET /api/ticker?symbol=BTCUSDT
```

### Grafik Verileri

```bash
# Kline verileri
GET /api/klines?symbol=BTCUSDT&interval=1m&limit=1000

# Heikin Ashi dönüştürme
POST /api/heikin_ashi
{
  "candles": [...]
}
```

### Yardımcı Endpointler

```bash
# Tüm sembolleri listele
GET /api/symbols

# Sembol ara
GET /api/search_symbols?prefix=btc&type=crypto

# Sembol doğrula
GET /api/validate_symbol?symbol=BTCUSDT

# Sunucu zamanı
GET /api/server_time

# Watchlist
GET /api/watchlist
```

## 🛠️ Teknolojiler

### Backend
- **Flask**: Web framework
- **Flask-SocketIO**: Gerçek zamanlı iletişim
- **Flask-Compress**: GZIP sıkıştırma (%60-70 boyut azaltma)
- **Requests**: HTTP istekleri
- **python-dotenv**: Yapılandırma yönetimi

### Yardımcı Kütüphaneler
- **psutil**: Sistem kaynak takibi

## 📊 Teknik Analiz

Uygulama aşağıdaki teknik analiz araçlarını sunar:

### İndikatörler
- **Moving Average (MA)**: Hareketli ortalama hesaplaması
- **RSI (Relative Strength Index)**: Aşırı alım/satım göstergesi
- **Heikin Ashi**: Trend görselleştirmesi için özel mum formatı
- **24 Saat İstatistikleri**: Hacim, yüksek/düşük fiyatlar, değişim oranları

## 📁 Proje Yapısı

```
binance/
├── app.py                    # Basit CLI uygulaması
├── web_app.py               # Ana Flask uygulaması
├── config.py                # Yapılandırma ayarları
├── requirements.txt         # Python bağımlılıkları
├── .gitignore              # Git ignore dosyası
├── .env                    # Çevre değişkenleri (oluşturmanız gerekir)
│
├── static/                 # Statik dosyalar
│   ├── favicon.ico
│   └── js/                # JavaScript dosyaları
│       ├── index.js
│       ├── tradingview_chart.js
│       ├── realtime_chart.js
│       ├── price_websocket.js
│       ├── signal_handler.js
│       ├── drawings.js
│       └── utils.js
│
├── templates/              # HTML şablonları
│   ├── index.html
│   ├── stocks.html
│   ├── tradingview_chart.html
│   └── realtime_chart.html
│
├── logs/                   # Log dosyaları
│   ├── bot_main.log
│   ├── bot_analysis.log
│   ├── bot_errors.log
│   └── signal_bot.log
│
└── utils/                  # Yardımcı modüller
    ├── cache.py
    └── rate_limiting.py
```

## ⚙️ Yapılandırma

### Config.py Parametreleri

| Parametre | Varsayılan | Açıklama |
|-----------|-----------|----------|
| `BINANCE_BASE_URL` | api.binance.com | API endpoint |
| `DEFAULT_SYMBOL` | BTCUSDT | Başlangıç sembolü |
| `DEFAULT_INTERVAL` | 1m | Grafik zaman dilimi |

### Rate Limiting

Binance API limitlerini aşmamak için otomatik rate limiting:
- **Dakikada 1200 istek**: API limit
- **Dakikada 6000 weight**: Weight limit
- **Saniyede 10 istek**: Güvenli limit

## 🐛 Hata Ayıklama

### Log Dosyaları

```bash
# Ana log
logs/bot_main.log           # Genel işlemler

# Analiz log
logs/bot_analysis.log       # Teknik analiz logları

# Hata log
logs/bot_errors.log         # Hata mesajları
```

### Yaygın Hatalar

#### 1. Geçersiz Sembol
```
❌ Geçersiz sembol: XXXUSDT
```
**Çözüm**: Doğru sembol adını girin (örn: BTCUSDT, ETHUSDT)

#### 2. API Bağlantı Hatası
```
⏱️ Timeout: İstek zaman aşımına uğradı
```
**Çözüm**: İnternet bağlantınızı kontrol edin

#### 3. Veri Bulunamadı
```
⚠️ Klines verisi boş
```
**Çözüm**: Farklı bir sembol veya zaman dilimi deneyin

## 🔒 Güvenlik

### Önemli Notlar
- ✅ Bu uygulama **sadece public API'leri** kullanır
- ✅ Herhangi bir **API anahtarı gerektirmez**
- ✅ Tüm veriler Binance'in genel API'lerinden çekilir
- ✅ Hiçbir işlem yapma yetkisi yoktur (sadece görüntüleme)

## 📈 Performans Optimizasyonları

### GZIP Compression
- Response boyutu %60-70 azalır
- Otomatik olarak aktif
- Minimum 500 byte için çalışır

### Cache Sistemi
- Semboller: 5 dakika cache
- Min notional: 1 saat cache
- LRU cache için `functools.lru_cache`

### API Optimizasyonu
- Compact mode: Sadece gerekli alanları gönder
- Batch ticker: Tek API çağrısı ile tüm semboller
- WebSocket: Gerçek zamanlı veriler için HTTP yerine WS

## 🤝 Katkıda Bulunma

1. Bu repository'yi fork edin
2. Feature branch oluşturun (`git checkout -b feature/amazing-feature`)
3. Değişikliklerinizi commit edin (`git commit -m 'feat: Add amazing feature'`)
4. Branch'inizi push edin (`git push origin feature/amazing-feature`)
5. Pull Request açın

## 📝 Lisans

Bu proje MIT lisansı altında lisanslanmıştır.

## ⚠️ Sorumluluk Reddi

Bu yazılım sadece bilgi amaçlı ve eğitim amacıyla geliştirilmiştir. Uygulama yalnızca Binance'in public API'lerinden veri çeker ve grafiksel görüntüleme sağlar. Herhangi bir işlem yapma veya finansal tavsiye verme amacı yoktur. Kullanıcılar bu verileri kendi risk ve sorumluluklarında değerlendirmelidir.

## 📞 İletişim

- **GitHub Issues**: Hata bildirimi ve özellik istekleri için
- **Email**: support@example.com

## 🎓 Kaynaklar

- [Binance API Dokümantasyonu](https://binance-docs.github.io/apidocs/spot/en/)
- [Flask Dokümantasyonu](https://flask.palletsprojects.com/)
- [TradingView](https://www.tradingview.com/)

## 📜 Changelog

### v1.0.0 (Kasım 2024)
- ✨ İlk sürüm
- 📊 Gerçek zamanlı grafik görüntüleme
- 📈 TradingView entegrasyonu
- 🔄 WebSocket gerçek zamanlı veriler
- 📱 Watchlist özelliği
- 📉 Heikin Ashi mum formatı
- 🎨 Türkçe arayüz
- 🔍 Hızlı coin arama

---

⭐ Bu projeyi beğendiyseniz yıldız vermeyi unutmayın!

**Made with ❤️ for Crypto Enthusiasts**

