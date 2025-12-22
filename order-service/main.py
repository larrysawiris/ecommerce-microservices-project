from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime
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
orders_ref = db.collection('orders')


class Order(BaseModel):
    user_id: int
    items: list
    total_price: float

@app.post("/orders")
def place_order(order: Order):
    docs = orders_ref.order_by("order_id", direction=firestore.Query.DESCENDING).limit(1).get()
    docs_list = list(docs)
    next_order_id = docs_list[0].to_dict()["order_id"] + 1 if docs_list else 1
    
    order_data = {
        "order_id": next_order_id,
        "user_id": order.user_id,
        "items": order.items,
        "total_price": order.total_price,
        "status": "confirmed",
        "created_at": datetime.now().isoformat(),
        "payment": "Success"
    }
    
    orders_ref.document(str(next_order_id)).set(order_data)
    
    return {
        "status": "Order Confirmed", 
        "order_id": next_order_id, 
        "payment": "Success"
    }

@app.get("/orders")
def get_orders():
    docs = orders_ref.order_by("order_id", direction=firestore.Query.DESCENDING).get()
    orders = [doc.to_dict() for doc in docs]
    return orders

@app.get("/orders/{order_id}")
def get_order(order_id: int):
    doc = orders_ref.document(str(order_id)).get()
    if not doc.exists:
        return {"error": "Order not found"}
    return doc.to_dict()

@app.put("/orders/{order_id}/status")
def update_order_status(order_id: int, status: str):
    doc_ref = orders_ref.document(str(order_id))
    doc = doc_ref.get()
    
    if not doc.exists:
        return {"error": "Order not found"}
    
    valid_statuses = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]
    if status.lower() not in valid_statuses:
        return {"error": f"Invalid status. Must be one of: {valid_statuses}"}
    
    doc_ref.update({"status": status.lower()})
    return {"message": f"Order {order_id} status updated to {status}"}

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "order-service"}
