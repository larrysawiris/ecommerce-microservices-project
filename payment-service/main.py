from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import secrets
import firebase_admin
from firebase_admin import credentials, firestore
import os

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Support both Kubernetes secrets mount and local development
CREDENTIALS_PATH = os.environ.get(
    "GOOGLE_APPLICATION_CREDENTIALS",
    os.path.join(
        os.path.dirname(os.path.dirname(__file__)), 
        "nexushub-7994a-firebase-adminsdk-fbsvc-ea584cdb29.json"
    )
)

try:
    firebase_admin.get_app()
except ValueError:
    cred = credentials.Certificate(CREDENTIALS_PATH)
    firebase_admin.initialize_app(cred)

db = firestore.client()
payments_ref = db.collection('payments')
orders_ref = db.collection('orders')


class PaymentRequest(BaseModel):
    order_id: int
    amount: float
    payment_method: str = "credit_card"
    card_last_four: Optional[str] = "0000"

class PaymentResponse(BaseModel):
    success: bool
    payment_id: Optional[str] = None
    transaction_id: Optional[str] = None
    message: str
    status: str = "pending"

class RefundRequest(BaseModel):
    payment_id: str
    reason: str = ""

def generate_transaction_id() -> str:
    return f"TXN-{secrets.token_hex(8).upper()}"

def generate_payment_id() -> str:
    return f"PAY-{secrets.token_hex(6).upper()}"

@app.post("/payments/process", response_model=PaymentResponse)
def process_payment(payment: PaymentRequest):
    order_doc = orders_ref.document(str(payment.order_id)).get()
    if not order_doc.exists:
        return PaymentResponse(success=False, message="Order not found", status="failed")
    
    order_data = order_doc.to_dict()
    
    payment_id = generate_payment_id()
    transaction_id = generate_transaction_id()
    
    payment_data = {
        "payment_id": payment_id,
        "transaction_id": transaction_id,
        "order_id": payment.order_id,
        "amount": payment.amount,
        "payment_method": payment.payment_method,
        "card_last_four": payment.card_last_four,
        "status": "completed",
        "created_at": datetime.now().isoformat(),
        "user_id": order_data.get("user_id")
    }
    
    payments_ref.document(payment_id).set(payment_data)
    
    orders_ref.document(str(payment.order_id)).update({
        "payment_id": payment_id,
        "payment_status": "paid",
        "paid_at": datetime.now().isoformat()
    })
    
    return PaymentResponse(
        success=True,
        payment_id=payment_id,
        transaction_id=transaction_id,
        message="Payment processed successfully",
        status="completed"
    )

@app.get("/payments/{payment_id}")
def get_payment(payment_id: str):
    doc = payments_ref.document(payment_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Payment not found")
    return doc.to_dict()

@app.get("/payments/order/{order_id}")
def get_payment_by_order(order_id: int):
    payments = payments_ref.where("order_id", "==", order_id).limit(1).get()
    payments_list = list(payments)
    
    if len(payments_list) == 0:
        return {"message": "No payment found for this order", "payment": None}
    
    return {"payment": payments_list[0].to_dict()}

@app.post("/payments/refund")
def process_refund(refund: RefundRequest):
    doc = payments_ref.document(refund.payment_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    payment_data = doc.to_dict()
    
    if payment_data["status"] == "refunded":
        return {"success": False, "message": "Payment already refunded"}
    
    payments_ref.document(refund.payment_id).update({
        "status": "refunded",
        "refund_reason": refund.reason,
        "refunded_at": datetime.now().isoformat()
    })
    
    orders_ref.document(str(payment_data["order_id"])).update({
        "payment_status": "refunded",
        "status": "cancelled"
    })
    
    return {
        "success": True,
        "message": "Refund processed successfully",
        "refund_id": f"REF-{secrets.token_hex(6).upper()}"
    }

@app.get("/payments")
def get_all_payments():
    docs = payments_ref.order_by("created_at", direction=firestore.Query.DESCENDING).get()
    payments = [doc.to_dict() for doc in docs]
    return {"payments": payments, "total": len(payments)}

@app.get("/payments/stats")
def get_payment_stats():
    docs = payments_ref.get()
    payments = [doc.to_dict() for doc in docs]
    
    total_revenue = sum(p.get("amount", 0) for p in payments if p.get("status") == "completed")
    total_refunded = sum(p.get("amount", 0) for p in payments if p.get("status") == "refunded")
    
    return {
        "total_payments": len(payments),
        "completed_payments": len([p for p in payments if p.get("status") == "completed"]),
        "refunded_payments": len([p for p in payments if p.get("status") == "refunded"]),
        "total_revenue": total_revenue,
        "total_refunded": total_refunded,
        "net_revenue": total_revenue - total_refunded
    }

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "payment-service"}

