from pydantic import BaseModel, Field
from typing import Literal
from datetime import datetime
from uuid import UUID

class RiskRuleCreate(BaseModel):
    symbol: str = Field(..., min_length=2, max_length=20, examples=["BTCUSDT"])
    condition_type: Literal["PCT_DROP", "PCT_RISE", "VOLATILITY_SPIKE", "PRICE_ABOVE", "PRICE_BELOW"]
    threshold_value: float = Field(..., gt=0, examples=[3.5])
    window_minutes: int = Field(default=5, ge=1, le=1440)

class RiskRuleResponse(RiskRuleCreate):
    id: UUID
    is_active: bool
    created_at: datetime

class IncidentResponse(BaseModel):
    id: UUID
    rule_id: UUID | None
    symbol: str
    trigger_price: float
    severity: str
    status: str
    detection_latency_ms: int | None
    ai_summary: str | None = None
    analysis_source: str = "FALLBACK"
    created_at: datetime
class IncidentStatusUpdate(BaseModel):
    status: str  # 'OPEN', 'ACKNOWLEDGED', or 'RESOLVED'