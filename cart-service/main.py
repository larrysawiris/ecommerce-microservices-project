from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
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
carts_ref = db.collection('carts')


@app.post("/cart/{user_id}/add/{item_id}")
def add_to_cart(user_id: int, item_id: int):
    cart_doc_ref = carts_ref.document(str(user_id))
    cart_doc = cart_doc_ref.get()
    
    if cart_doc.exists:
        cart_data = cart_doc.to_dict()
        items = cart_data.get("items", [])
        items.append(item_id)
        cart_doc_ref.update({"items": items})
    else:
        cart_doc_ref.set({"user_id": user_id, "items": [item_id]})
    
    updated_cart = cart_doc_ref.get().to_dict()
    return {"message": "Added to cart", "current_cart": updated_cart.get("items", [])}

@app.delete("/cart/{user_id}/remove/{item_id}")
def remove_from_cart(user_id: int, item_id: int):
    cart_doc_ref = carts_ref.document(str(user_id))
    cart_doc = cart_doc_ref.get()
    
    if cart_doc.exists:
        cart_data = cart_doc.to_dict()
        items = cart_data.get("items", [])
        if item_id in items:
            items.remove(item_id)
            cart_doc_ref.update({"items": items})
            return {"message": "Item removed", "current_cart": items}
    
    return {"message": "Item not found in cart", "current_cart": []}

@app.delete("/cart/{user_id}/clear")
def clear_cart(user_id: int):
    cart_doc_ref = carts_ref.document(str(user_id))
    cart_doc_ref.set({"user_id": user_id, "items": []})
    return {"message": "Cart cleared", "current_cart": []}

@app.get("/cart/{user_id}")
def get_cart(user_id: int):
    cart_doc = carts_ref.document(str(user_id)).get()
    
    if cart_doc.exists:
        cart_data = cart_doc.to_dict()
        return {"user_id": user_id, "items": cart_data.get("items", [])}
    
    return {"user_id": user_id, "items": []}

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "cart-service"}
