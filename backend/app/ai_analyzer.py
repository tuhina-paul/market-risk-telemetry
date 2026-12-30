import os
import httpx

GEMINI_API_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    "gemini-3.5-flash-lite:generateContent"
)


def _build_fallback_summary(
    symbol: str,
    condition: str,
    threshold: float,
    trigger_price: float,
    latency_ms: int,
) -> str:
    return (
        f"{symbol} breached {condition} threshold ({threshold:,.2f}) at "
        f"{trigger_price:,.2f} (detected in {latency_ms} ms). "
        f"Check recent market volatility and confirm whether this rule threshold needs adjustment."
    )


def generate_incident_summary(
    symbol: str,
    condition: str,
    threshold: float,
    trigger_price: float,
    latency_ms: int,
) -> tuple[str, str]:
    """
    Returns (summary_text, analysis_source) where analysis_source is 'AI' or 'FALLBACK'.
    Never raises an exception so incident logging cannot fail.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return (
            _build_fallback_summary(symbol, condition, threshold, trigger_price, latency_ms),
            "FALLBACK",
        )

    prompt = (
        f"You are a concise fintech incident analyst. "
        f"In 2 short sentences, explain this market risk alert and suggest one immediate check:\n"
        f"- Symbol: {symbol}\n"
        f"- Rule: {condition} {threshold:,.2f}\n"
        f"- Trigger price: {trigger_price:,.2f}\n"
        f"- Detection latency: {latency_ms} ms"
    )

    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.post(
                GEMINI_API_URL,
                headers={"x-goog-api-key": api_key},
                json={"contents": [{"parts": [{"text": prompt}]}]},
            )
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            if text:
                return text, "AI"
    except Exception:
        pass

    return (
        _build_fallback_summary(symbol, condition, threshold, trigger_price, latency_ms),
        "FALLBACK",
    )