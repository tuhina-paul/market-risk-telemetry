from fastapi import FastAPI, HTTPException
from datetime import datetime, timezone
from typing import List

from app.database import get_connection

import time
import httpx
from app.schemas import RiskRuleCreate, RiskRuleResponse, IncidentResponse
from app.ai_analyzer import generate_incident_summary
from fastapi.middleware.cors import CORSMiddleware
from uuid import UUID
from app.market_service import get_market_overview
from app.schemas import IncidentStatusUpdate

app = FastAPI(title="Market Risk & Incident Telemetry API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "market-risk-telemetry-api",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }

@app.post("/alerts/rules", response_model=RiskRuleResponse, status_code=201)
def create_risk_rule(rule: RiskRuleCreate):
    conn = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO risk_rules (symbol, condition_type, threshold_value, window_minutes)
            VALUES (%s, %s, %s, %s)
            RETURNING id, symbol, condition_type, threshold_value, window_minutes, is_active, created_at;
            """,
            (rule.symbol.upper(), rule.condition_type, rule.threshold_value, rule.window_minutes),
        )
        new_rule = cur.fetchone()
        conn.commit()
        cur.close()
        return new_rule
    except Exception as e:
        if conn:
            conn.rollback()
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")
    finally:
        if conn:
            conn.close()

@app.get("/alerts/rules", response_model=List[RiskRuleResponse])

def list_risk_rules():
    conn = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
            """
            SELECT id, symbol, condition_type, threshold_value, window_minutes, is_active, created_at
            FROM risk_rules
            ORDER BY created_at DESC;
            """
        )
        rules = cur.fetchall()
        cur.close()
        return rules
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")
    finally:
        if conn:
            conn.close()

BINANCE_PRICE_URL = "https://data-api.binance.vision/api/v3/ticker/price"

@app.post("/market/check")

def check_market_and_trigger_incidents():
    conn = None
    triggered = []
    errors = []

    try:
        conn = get_connection()
        cur = conn.cursor()

        # 1. Load all active rules from Supabase
        cur.execute(
            """
            SELECT id, symbol, condition_type, threshold_value
            FROM risk_rules
            WHERE is_active = TRUE;
            """
        )
        rules = cur.fetchall()

        with httpx.Client(timeout=5.0) as client:
            for rule in rules:
                start_ms = time.perf_counter() * 1000
                symbol = rule["symbol"].upper()
                condition = rule["condition_type"]
                threshold = float(rule["threshold_value"])

                try:
                    resp = client.get(BINANCE_PRICE_URL, params={"symbol": symbol})
                    resp.raise_for_status()
                    live_price = float(resp.json()["price"])
                except Exception as exc:
                    errors.append({"symbol": symbol, "error": str(exc)})
                    continue

                breached = (
                    (condition == "PRICE_ABOVE" and live_price >= threshold)
                    or (condition == "PRICE_BELOW" and live_price <= threshold)
                )

                if breached:
                 latency_ms = int((time.perf_counter() * 1000) - start_ms)
                 severity = "HIGH"
                 ai_summary, analysis_source = generate_incident_summary(
                     symbol, condition, threshold, live_price, latency_ms
                 )

                 cur.execute(
                     """
                     INSERT INTO incidents (
                         rule_id, symbol, trigger_price, severity,
                         detection_latency_ms, ai_summary, analysis_source
                     )
                     VALUES (%s, %s, %s, %s, %s, %s, %s)
                     RETURNING id, rule_id, symbol, trigger_price, severity, status,
                               detection_latency_ms, ai_summary, analysis_source, created_at;
                     """,
                     (rule["id"], symbol, live_price, severity, latency_ms, ai_summary, analysis_source),
                 )
                 triggered.append(cur.fetchone())

        conn.commit()
        cur.close()
        return {
            "checked_rules": len(rules),
            "triggered_count": len(triggered),
            "triggered_incidents": triggered,
            "errors": errors,
        }
    except Exception as e:
        if conn:
            conn.rollback()
        raise HTTPException(status_code=500, detail=f"Check error: {str(e)}")
    finally:
        if conn:
            conn.close()

@app.get("/incidents", response_model=List[IncidentResponse])

def list_incidents():
    conn = None
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
         """
         SELECT id, rule_id, symbol, trigger_price, severity, status,
                detection_latency_ms, ai_summary, analysis_source, created_at
         FROM incidents
         ORDER BY created_at DESC;
         """
     )
        rows = cur.fetchall()
        cur.close()
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")
    finally:
        if conn:
            conn.close()

@app.get("/market/overview")
def market_overview():
    return get_market_overview()


@app.patch("/incidents/{incident_id}")
def update_incident_status(incident_id: UUID, payload: IncidentStatusUpdate):
    new_status = payload.status.upper()
    if new_status not in ("OPEN", "ACKNOWLEDGED", "RESOLVED"):
        raise HTTPException(
            status_code=400,
            detail="Status must be OPEN, ACKNOWLEDGED, or RESOLVED",
        )
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE incidents
                SET status = %s
                WHERE id = %s
                RETURNING id, rule_id, symbol, trigger_price, severity, status,
                          detection_latency_ms, ai_summary, analysis_source, created_at;
                """,
                (new_status, str(incident_id)),
            )
            updated = cur.fetchone()
            conn.commit()
    if not updated:
        raise HTTPException(status_code=404, detail="Incident not found")
    return updated


@app.delete("/alerts/rules/{rule_id}")
def delete_risk_rule(rule_id: UUID):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM risk_rules WHERE id = %s RETURNING id;",
                (str(rule_id),),
            )
            deleted = cur.fetchone()
            conn.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="Rule not found")
    return {"deleted": True, "id": str(rule_id)}