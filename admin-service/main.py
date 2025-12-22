from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import hashlib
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
products_ref = db.collection('products')
orders_ref = db.collection('orders')


ADMIN_CREDENTIALS = {
    "admin": hashlib.sha256("admin123".encode()).hexdigest()
}

active_sessions = {}

class LoginRequest(BaseModel):
    username: str
    password: str

class LoginResponse(BaseModel):
    success: bool
    token: Optional[str] = None
    message: str

class OrderStatusUpdate(BaseModel):
    status: str

def verify_token(token: str):
    if token not in active_sessions:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return active_sessions[token]

@app.post("/admin/login", response_model=LoginResponse)
def admin_login(request: LoginRequest):
    password_hash = hashlib.sha256(request.password.encode()).hexdigest()
    
    if request.username in ADMIN_CREDENTIALS and ADMIN_CREDENTIALS[request.username] == password_hash:
        token = secrets.token_hex(32)
        active_sessions[token] = {"username": request.username}
        return LoginResponse(success=True, token=token, message="Login successful")
    
    return LoginResponse(success=False, message="Invalid credentials")

@app.post("/admin/logout")
def admin_logout(token: str):
    if token in active_sessions:
        del active_sessions[token]
    return {"message": "Logged out successfully"}

@app.get("/admin/verify")
def verify_admin(token: str):
    if token in active_sessions:
        return {"valid": True, "username": active_sessions[token]["username"]}
    return {"valid": False}

@app.get("/admin/stats")
def get_stats(token: str):
    verify_token(token)
    
    products = list(products_ref.get())
    orders = list(orders_ref.get())
    
    total_revenue = sum(order.to_dict().get("total_price", 0) for order in orders)
    
    pending_orders = sum(
        1 for order in orders 
        if order.to_dict().get("status", "").lower() in ["pending", "confirmed", "processing"]
    )
    
    category_counts = {}
    for product in products:
        cat = product.to_dict().get("category", "General")
        category_counts[cat] = category_counts.get(cat, 0) + 1
    
    top_categories = [
        {"name": cat, "count": count} 
        for cat, count in sorted(category_counts.items(), key=lambda x: -x[1])
    ][:5]
    
    return {
        "total_products": len(products),
        "total_orders": len(orders),
        "total_revenue": total_revenue,
        "pending_orders": pending_orders,
        "top_categories": top_categories
    }

@app.get("/admin/products")
def get_all_products(token: str):
    verify_token(token)
    docs = products_ref.order_by("id").get()
    products = [doc.to_dict() for doc in docs]
    return {"products": products}

@app.get("/admin/orders")
def get_all_orders(token: str):
    verify_token(token)
    docs = orders_ref.order_by("order_id", direction=firestore.Query.DESCENDING).get()
    orders = [doc.to_dict() for doc in docs]
    return {"orders": orders}

@app.put("/admin/orders/{order_id}/status")
def update_order_status(order_id: int, update: OrderStatusUpdate, token: str):
    verify_token(token)
    
    valid_statuses = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"]
    if update.status.lower() not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
    
    doc_ref = orders_ref.document(str(order_id))
    doc = doc_ref.get()
    
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Order not found")
    
    doc_ref.update({"status": update.status.lower()})
    
    return {
        "message": f"Order {order_id} status updated to {update.status}", 
        "order_id": order_id, 
        "status": update.status
    }

@app.get("/admin/orders/{order_id}/status")
def get_order_status(order_id: int):
    doc = orders_ref.document(str(order_id)).get()
    if not doc.exists:
        return {"order_id": order_id, "status": "not_found"}
    return {"order_id": order_id, "status": doc.to_dict().get("status", "pending")}

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "admin-service"}
