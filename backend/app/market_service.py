from datetime import datetime, time, timezone, timedelta
import httpx
import yfinance as yf

IST = timezone(timedelta(hours=5, minutes=30))

WATCHLIST = [
    {"symbol": "BTCUSDT", "name": "Bitcoin", "market": "CRYPTO", "currency": "USD"},
    {"symbol": "ETHUSDT", "name": "Ethereum", "market": "CRYPTO", "currency": "USD"},
    {"symbol": "SOLUSDT", "name": "Solana", "market": "CRYPTO", "currency": "USD"},
    {"symbol": "^NSEI", "name": "NIFTY 50", "market": "INDIA", "currency": "INR"},
    {"symbol": "RELIANCE.NS", "name": "Reliance", "market": "INDIA", "currency": "INR"},
    {"symbol": "TCS.NS", "name": "TCS", "market": "INDIA", "currency": "INR"},
    {"symbol": "INFY.NS", "name": "Infosys", "market": "INDIA", "currency": "INR"},
]


def get_market_status(market: str) -> dict:
    now_ist = datetime.now(IST)
    if market == "CRYPTO":
        return {
            "market": "CRYPTO",
            "is_open": True,
            "status_label": "LIVE 24/7",
            "hours": "Open 24/7",
            "ist_time": now_ist.strftime("%I:%M %p IST"),
        }

    # Indian Market (NSE/BSE): Mon-Fri, 9:15 AM - 3:30 PM IST
    is_weekday = now_ist.weekday() < 5
    current_t = now_ist.time()
    is_open = is_weekday and (time(9, 15) <= current_t <= time(15, 30))

    return {
        "market": "INDIA",
        "is_open": is_open,
        "status_label": "OPEN · Closes 3:30 PM IST" if is_open else "CLOSED · Opens 9:15 AM IST",
        "hours": "Mon–Fri, 9:15 AM – 3:30 PM IST",
        "ist_time": now_ist.strftime("%I:%M %p IST"),
    }


CRYPTO_YF_MAP = {
    "BTCUSDT": "BTC-USD",
    "ETHUSDT": "ETH-USD",
    "SOLUSDT": "SOL-USD",
}


def _fetch_binance_quote(symbol: str) -> dict | None:
    try:
        with httpx.Client(timeout=4.0) as client:
            resp = client.get(
                "https://api.binance.com/api/v3/ticker/24hr",
                params={"symbol": symbol},
            )
            resp.raise_for_status()
            data = resp.json()
            return {
                "price": float(data["lastPrice"]),
                "change_pct": round(float(data["priceChangePercent"]), 2),
                "as_of": datetime.now(IST).strftime("%I:%M %p IST"),
            }
    except Exception:
        # Fallback to Yahoo Finance if Binance is unreachable
        yf_symbol = CRYPTO_YF_MAP.get(symbol)
        if yf_symbol:
            return _fetch_india_quote(yf_symbol)
        return None


def _fetch_india_quote(symbol: str) -> dict | None:
    try:
        hist = yf.Ticker(symbol).history(period="5d")
        if hist.empty:
            return None
        last_close = float(hist["Close"].iloc[-1])
        prev_close = float(hist["Close"].iloc[-2]) if len(hist) >= 2 else last_close
        change_pct = ((last_close - prev_close) / prev_close * 100) if prev_close else 0.0
        last_date = hist.index[-1].strftime("%d %b")
        return {
            "price": round(last_close, 2),
            "change_pct": round(change_pct, 2),
            "as_of": f"Last close ({last_date})",
        }
    except Exception:
        return None


def get_market_overview() -> dict:
    markets = {
        "CRYPTO": get_market_status("CRYPTO"),
        "INDIA": get_market_status("INDIA"),
    }

    quotes = []
    for item in WATCHLIST:
        quote = (
            _fetch_binance_quote(item["symbol"])
            if item["market"] == "CRYPTO"
            else _fetch_india_quote(item["symbol"])
        )
        quotes.append(
            {
                **item,
                "is_open": markets[item["market"]]["is_open"],
                "price": quote["price"] if quote else None,
                "change_pct": quote["change_pct"] if quote else 0.0,
                "as_of": quote["as_of"] if quote else "Unavailable",
            }
        )

    return {"markets": markets, "quotes": quotes}