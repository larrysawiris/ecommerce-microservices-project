# NexusHub - E-Commerce Microservices Platform

A microservices-based e-commerce backend with fully isolated services for catalog, carts, orders, and payments. Deployed on Kubernetes with GitOps via ArgoCD.

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Frontend (React)                         │
│                         Port: 80/30080                           │
└─────────────────────────────────────────────────────────────────┘
                                  │
        ┌─────────────────────────┼─────────────────────────┐
        │                         │                         │
        ▼                         ▼                         ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│   Catalog    │  │    Cart      │  │    Order     │  │   Payment    │
│   Service    │  │   Service    │  │   Service    │  │   Service    │
│   :8001      │  │   :8002      │  │   :8003      │  │   :8006      │
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘
        │                 │                 │                 │
        └─────────────────┴─────────────────┴─────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │       Firebase/Firestore   │
                    │       (Cloud Database)     │
                    └───────────────────────────┘
```

## 📦 Microservices

| Service | Port | Description |
|---------|------|-------------|
| **Catalog Service** | 8001 | Products CRUD operations |
| **Cart Service** | 8002 | Add/remove items from cart |
| **Order Service** | 8003 | Create and track orders |
| **Admin Service** | 8004 | Admin dashboard API |
| **User Service** | 8005 | Authentication & user management |
| **Payment Service** | 8006 | Payment processing (simulated) |
| **Frontend** | 80 | React-based e-commerce UI |

## 🚀 Quick Start

### Prerequisites

- Docker installed
- kubectl configured with a Kubernetes cluster
- Git (for ArgoCD GitOps)

### Option 1: Local Development with Docker Compose

```bash
# Clone the repository
cd ecommerce-microservices-project

# Start all services
docker-compose up --build

# Access the application
# Frontend: http://localhost:3000
```

### Option 2: Kubernetes Deployment

#### Step 1: Build Docker Images

```bash
# Make the script executable (Linux/Mac)
chmod +x scripts/build-images.sh

# Build all images
./scripts/build-images.sh

# Or on Windows PowerShell
bash scripts/build-images.sh
```

#### Step 2: Configure Firebase Credentials Secret

```bash
# Encode your Firebase credentials
# Linux/Mac:
cat nexushub-7994a-firebase-adminsdk-fbsvc-ea584cdb29.json | base64 -w 0

# Windows PowerShell:
[Convert]::ToBase64String([IO.File]::ReadAllBytes("nexushub-7994a-firebase-adminsdk-fbsvc-ea584cdb29.json"))

# Edit k8s/secrets.yaml and replace REPLACE_WITH_BASE64_ENCODED_FIREBASE_CREDENTIALS
```

#### Step 3: Deploy to Kubernetes

```bash
# Make the script executable
chmod +x scripts/deploy.sh

# Deploy all services
./scripts/deploy.sh

# Check pods status
kubectl get pods -n ecommerce

# Access frontend (NodePort)
# http://<NODE_IP>:30080
```

### Option 3: GitOps with ArgoCD

#### Step 1: Install ArgoCD

```bash
chmod +x scripts/setup-argocd.sh
./scripts/setup-argocd.sh
```

#### Step 2: Configure ArgoCD Application

```bash
# Edit argocd/application.yaml
# Update repoURL to your Git repository

# Apply the application
kubectl apply -f argocd/application.yaml
```

#### Step 3: Access ArgoCD UI

```bash
# Port forward to access UI
kubectl port-forward svc/argocd-server -n argocd 8080:443

# Open: https://localhost:8080
# Username: admin
# Password: (retrieve using)
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
```

## 📁 Project Structure

```
ecommerce-microservices-project/
├── catalog-service/         # Products CRUD microservice
│   ├── main.py
│   ├── Dockerfile
│   └── requirements.txt
├── cart-service/            # Shopping cart microservice
├── order-service/           # Order management microservice
├── payment-service/         # Payment processing microservice
├── admin-service/           # Admin dashboard API
├── user-service/            # User authentication service
├── frontend/                # React frontend application
├── k8s/                     # Kubernetes manifests
│   ├── namespace.yaml
│   ├── secrets.yaml
│   ├── configmap.yaml
│   ├── catalog-service.yaml
│   ├── cart-service.yaml
│   ├── order-service.yaml
│   ├── payment-service.yaml
│   ├── admin-service.yaml
│   ├── user-service.yaml
│   └── frontend.yaml
├── argocd/                  # ArgoCD configuration
│   └── application.yaml
├── scripts/                 # Deployment scripts
│   ├── build-images.sh
│   ├── deploy.sh
│   └── setup-argocd.sh
├── docker-compose.yml       # Local development
└── README.md
```

## 🔧 API Endpoints

### Catalog Service (Port 8001)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /products | List all products |
| GET | /products/{id} | Get product by ID |
| POST | /products | Create new product |
| PUT | /products/{id} | Update product |
| DELETE | /products/{id} | Delete product |
| GET | /categories | List all categories |
| GET | /health | Health check |

### Cart Service (Port 8002)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /cart/{user_id} | Get user's cart |
| POST | /cart/{user_id}/add/{item_id} | Add item to cart |
| DELETE | /cart/{user_id}/remove/{item_id} | Remove item |
| DELETE | /cart/{user_id}/clear | Clear cart |
| GET | /health | Health check |

### Order Service (Port 8003)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /orders | List all orders |
| GET | /orders/{id} | Get order by ID |
| POST | /orders | Create new order |
| PUT | /orders/{id}/status | Update order status |
| GET | /health | Health check |

### Payment Service (Port 8006)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /payments/process | Process payment |
| GET | /payments/{id} | Get payment details |
| GET | /payments/order/{order_id} | Get payment by order |
| POST | /payments/refund | Process refund |
| GET | /payments/stats | Payment statistics |
| GET | /health | Health check |

## 📊 Order Tracking Dashboard

The frontend includes a real-time Order Tracking Dashboard that:
- Shows visual status timeline (Pending → Confirmed → Processing → Shipped → Delivered)
- Auto-refreshes every 30 seconds
- Displays payment status
- Shows order details and total

## 🔐 Environment Variables

### Backend Services
| Variable | Description |
|----------|-------------|
| GOOGLE_APPLICATION_CREDENTIALS | Path to Firebase credentials JSON |

### Frontend
| Variable | Description |
|----------|-------------|
| VITE_CATALOG_URL | Catalog service URL |
| VITE_CART_URL | Cart service URL |
| VITE_ORDER_URL | Order service URL |
| VITE_USER_URL | User service URL |
| VITE_PAYMENT_URL | Payment service URL |

## 🧪 Testing

### Health Check All Services

```bash
# After deployment, verify all services are healthy
curl http://localhost:8001/health  # catalog
curl http://localhost:8002/health  # cart
curl http://localhost:8003/health  # order
curl http://localhost:8004/health  # admin
curl http://localhost:8005/health  # user
curl http://localhost:8006/health  # payment
```

### Kubernetes Manifest Validation

```bash
kubectl apply --dry-run=client -f k8s/
```

## 🛠️ Tech Stack

- **Backend**: FastAPI (Python 3.11)
- **Frontend**: React + Vite
- **Database**: Firebase/Firestore
- **Containerization**: Docker
- **Orchestration**: Kubernetes
- **GitOps**: ArgoCD
- **Registry**: Docker Hub / Local

## 📝 License

© 2025 NexusHub. All rights reserved.
