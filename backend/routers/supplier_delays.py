# backend/routers/supplier_delays.py
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.database import get_db
from backend.models import User, BusinessProfile, SupplierDelay
from backend.security import get_current_user
from pydantic import BaseModel
from typing import List

router = APIRouter(prefix="/api", tags=["supplier_delays"])

class SupplierDelayResponse(BaseModel):
    id: int
    supplier_name: str
    delay_days: int
    affected_products: str

    class Config:
        from_attributes = True

@router.get("/supplier-delays", response_model=List[SupplierDelayResponse])
def get_supplier_delays(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    business = db.query(BusinessProfile).filter(BusinessProfile.user_id == current_user.id).first()
    if not business:
        return []
    return db.query(SupplierDelay).filter(SupplierDelay.business_id == business.id).all()

class SupplierDelayCreate(BaseModel):
    supplier_name: str
    delay_days: int
    affected_products: str

@router.post("/supplier-delays", response_model=SupplierDelayResponse)
def create_supplier_delay(delay_in: SupplierDelayCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    business = db.query(BusinessProfile).filter(BusinessProfile.user_id == current_user.id).first()
    if not business:
        raise HTTPException(status_code=400, detail="Configure business profile first")
        
    new_delay = SupplierDelay(
        business_id=business.id,
        supplier_name=delay_in.supplier_name,
        delay_days=delay_in.delay_days,
        affected_products=delay_in.affected_products
    )
    db.add(new_delay)
    db.commit()
    db.refresh(new_delay)
    return new_delay
