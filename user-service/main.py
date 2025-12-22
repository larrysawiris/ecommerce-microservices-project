from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import hashlib
import secrets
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
users_ref = db.collection('users')
sessions_ref = db.collection('sessions')


class UserRegister(BaseModel):
    email: str
    password: str
    name: str
    phone: Optional[str] = ""

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    success: bool
    message: str
    user: Optional[dict] = None
    token: Optional[str] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def generate_token() -> str:
    return secrets.token_hex(32)

@app.post("/auth/register", response_model=UserResponse)
def register_user(user: UserRegister):
    existing = users_ref.where("email", "==", user.email).limit(1).get()
    if len(list(existing)) > 0:
        return UserResponse(success=False, message="Email already registered")
    
    docs = users_ref.order_by("user_id", direction=firestore.Query.DESCENDING).limit(1).get()
    docs_list = list(docs)
    next_id = docs_list[0].to_dict()["user_id"] + 1 if docs_list else 1
    
    user_data = {
        "user_id": next_id,
        "email": user.email,
        "password_hash": hash_password(user.password),
        "name": user.name,
        "phone": user.phone or "",
        "address": "",
        "created_at": datetime.now().isoformat(),
        "role": "customer"
    }
    
    users_ref.document(str(next_id)).set(user_data)
    
    token = generate_token()
    sessions_ref.document(token).set({
        "user_id": next_id,
        "created_at": datetime.now().isoformat()
    })
    
    safe_user = {k: v for k, v in user_data.items() if k != "password_hash"}
    
    return UserResponse(
        success=True, 
        message="Registration successful",
        user=safe_user,
        token=token
    )

@app.post("/auth/login", response_model=UserResponse)
def login_user(creds: UserLogin):
    users = users_ref.where("email", "==", creds.email).limit(1).get()
    users_list = list(users)
    
    if len(users_list) == 0:
        return UserResponse(success=False, message="Invalid email or password")
    
    user_data = users_list[0].to_dict()
    
    if user_data["password_hash"] != hash_password(creds.password):
        return UserResponse(success=False, message="Invalid email or password")
    
    token = generate_token()
    sessions_ref.document(token).set({
        "user_id": user_data["user_id"],
        "created_at": datetime.now().isoformat()
    })
    
    safe_user = {k: v for k, v in user_data.items() if k != "password_hash"}
    
    return UserResponse(
        success=True,
        message="Login successful",
        user=safe_user,
        token=token
    )

@app.post("/auth/logout")
def logout_user(token: str):
    sessions_ref.document(token).delete()
    return {"success": True, "message": "Logged out successfully"}

@app.get("/auth/verify")
def verify_session(token: str):
    session_doc = sessions_ref.document(token).get()
    
    if not session_doc.exists:
        return {"valid": False, "user": None}
    
    session_data = session_doc.to_dict()
    user_id = session_data["user_id"]
    
    user_doc = users_ref.document(str(user_id)).get()
    if not user_doc.exists:
        return {"valid": False, "user": None}
    
    user_data = user_doc.to_dict()
    safe_user = {k: v for k, v in user_data.items() if k != "password_hash"}
    
    return {"valid": True, "user": safe_user}

@app.get("/auth/user/{user_id}")
def get_user(user_id: int):
    user_doc = users_ref.document(str(user_id)).get()
    
    if not user_doc.exists:
        raise HTTPException(status_code=404, detail="User not found")
    
    user_data = user_doc.to_dict()
    return {
        "user_id": user_data["user_id"],
        "name": user_data["name"],
        "created_at": user_data.get("created_at", "")
    }

@app.put("/auth/user/{user_id}")
def update_user(user_id: int, update: UserUpdate, token: str):
    session_doc = sessions_ref.document(token).get()
    if not session_doc.exists:
        raise HTTPException(status_code=401, detail="Invalid session")
    
    session_data = session_doc.to_dict()
    if session_data["user_id"] != user_id:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    user_ref = users_ref.document(str(user_id))
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    
    if update_data:
        user_ref.update(update_data)
    
    updated_user = user_ref.get().to_dict()
    safe_user = {k: v for k, v in updated_user.items() if k != "password_hash"}
    
    return {"success": True, "user": safe_user}

@app.get("/users")
def get_all_users(token: str):
    docs = users_ref.order_by("user_id").get()
    users = []
    for doc in docs:
        user_data = doc.to_dict()
        safe_user = {k: v for k, v in user_data.items() if k != "password_hash"}
        users.append(safe_user)
    return {"users": users}

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "user-service"}
