import requests

def get_all_symbols():
    """Binance'tan tüm işlem çiftlerini çeker"""
    url = "https://api.binance.com/api/v3/exchangeInfo"
    response = requests.get(url, timeout=10)
    data = response.json()
    symbols = data["symbols"]
    # Sadece USDT ile işlem görenleri alalım (en yaygın olanlar)
    return [s["symbol"] for s in symbols if s["symbol"].endswith("USDT")]

def find_symbol(user_input, symbols):
    """Kullanıcının girdiği coin adını uygun Binance sembolüne dönüştürür"""
    name = user_input.strip().lower()
    for s in symbols:
        if s.lower().startswith(name):  # örn: eth -> ethusdt
            return s
        if s.lower().replace("usdt", "") == name:  # örn: ethereum -> ethusdt
            return s
    # Olmadıysa doğrudan dene
    return name.upper() + "USDT"

def get_bid_ask(symbol):
    """Belirli bir sembolün alış-satış fiyatlarını döndürür"""
    url = "https://api.binance.com/api/v3/ticker/bookTicker"
    try:
        r = requests.get(url, params={"symbol": symbol}, timeout=5)
        r.raise_for_status()
        data = r.json()
        return {
            "symbol": data["symbol"],
            "bid": float(data["bidPrice"]),
            "ask": float(data["askPrice"]),
        }
    except Exception as e:
        return {"error": str(e)}

def main():
    print("Binance verileri alınıyor...")
    symbols = get_all_symbols()
    print(f"{len(symbols)} coin bulundu.\n")

    user_input = input("Coin adı gir (örnek: eth, solana, doge, etc): ")
    symbol = find_symbol(user_input, symbols)
    result = get_bid_ask(symbol)

    if "error" in result:
        print("Hata:", result["error"])
    else:
        print(f"Sembol: {result['symbol']}")
        print(f"Alış (bid):  {result['bid']}")
        print(f"Satış (ask): {result['ask']}")

if __name__ == "__main__":
    main()





