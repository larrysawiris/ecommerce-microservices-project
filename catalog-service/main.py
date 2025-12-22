from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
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

cred = credentials.Certificate(CREDENTIALS_PATH)
firebase_admin.initialize_app(cred)
db = firestore.client()
products_ref = db.collection('products')


class Product(BaseModel):
    id: int
    name: str
    price: float
    category: str = "General"
    description: str = ""
    image_emoji: str = "📦"
    stock: int = 100
    rating: float = 4.5

class ProductCreate(BaseModel):
    name: str
    price: float
    category: str = "General"
    description: str = ""
    image_emoji: str = "📦"
    stock: int = 100
    rating: float = 4.5

class ProductUpdate(BaseModel):
    name: Optional[str] = None
    price: Optional[float] = None
    category: Optional[str] = None
    description: Optional[str] = None
    image_emoji: Optional[str] = None
    stock: Optional[int] = None
    rating: Optional[float] = None

@app.get("/products", response_model=List[Product])
def get_products():
    docs = products_ref.order_by("id").get()
    products = [doc.to_dict() for doc in docs]
    return products

@app.get("/products/{product_id}", response_model=Product)
def get_product(product_id: int):
    doc = products_ref.document(str(product_id)).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Product not found")
    return doc.to_dict()

@app.post("/products")
def add_product(product: ProductCreate):
    docs = products_ref.order_by("id", direction=firestore.Query.DESCENDING).limit(1).get()
    docs_list = list(docs)
    next_id = docs_list[0].to_dict()["id"] + 1 if docs_list else 1
    
    new_product = {"id": next_id, **product.model_dump()}
    products_ref.document(str(next_id)).set(new_product)
    return {"message": "Product added", "product": new_product}

@app.put("/products/{product_id}")
def update_product(product_id: int, update: ProductUpdate):
    doc_ref = products_ref.document(str(product_id))
    doc = doc_ref.get()
    
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Product not found")
    
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    doc_ref.update(update_data)
    
    updated_doc = doc_ref.get()
    return {"message": "Product updated", "product": updated_doc.to_dict()}

@app.delete("/products/{product_id}")
def delete_product(product_id: int):
    doc_ref = products_ref.document(str(product_id))
    doc = doc_ref.get()
    
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Product not found")
    
    doc_ref.delete()
    return {"message": "Product deleted", "product_id": product_id}

@app.get("/categories")
def get_categories():
    docs = products_ref.get()
    categories = list(set(doc.to_dict().get("category", "General") for doc in docs))
    return {"categories": categories}

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "catalog-service"}