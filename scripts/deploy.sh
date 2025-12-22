#!/bin/bash
# Deploy e-commerce microservices to Kubernetes cluster
# Run this script from the project root directory

set -e

echo "================================================"
echo "Deploying E-Commerce Microservices to Kubernetes"
echo "================================================"

# Check if kubectl is configured
if ! kubectl cluster-info &> /dev/null; then
    echo "Error: kubectl is not configured or cluster is not reachable"
    exit 1
fi

echo ""
echo "Current cluster:"
kubectl cluster-info | head -2
echo ""

# Create namespace first
echo "[1/5] Creating namespace..."
kubectl apply -f k8s/namespace.yaml
echo "✓ Namespace created"

# Apply secrets (must be done manually with base64 encoded credentials)
echo "[2/5] Applying secrets..."
if grep -q "REPLACE_WITH_BASE64" k8s/secrets.yaml; then
    echo "⚠️  WARNING: secrets.yaml contains placeholder values!"
    echo "   Please encode your Firebase credentials first:"
    echo "   Linux/Mac: cat nexushub-7994a-firebase-adminsdk-fbsvc-ea584cdb29.json | base64 -w 0"
    echo "   Then update k8s/secrets.yaml with the encoded value"
    echo ""
    read -p "Continue anyway? (y/N): " confirm
    if [[ $confirm != [yY] ]]; then
        echo "Deployment cancelled. Please update secrets.yaml first."
        exit 1
    fi
fi
kubectl apply -f k8s/secrets.yaml
echo "✓ Secrets applied"

# Apply ConfigMap
echo "[3/5] Applying ConfigMap..."
kubectl apply -f k8s/configmap.yaml
echo "✓ ConfigMap applied"

# Apply all service manifests
echo "[4/5] Deploying services..."
kubectl apply -f k8s/catalog-service.yaml
kubectl apply -f k8s/cart-service.yaml
kubectl apply -f k8s/order-service.yaml
kubectl apply -f k8s/payment-service.yaml
kubectl apply -f k8s/admin-service.yaml
kubectl apply -f k8s/user-service.yaml
kubectl apply -f k8s/frontend.yaml
echo "✓ All services deployed"

# Wait for deployments
echo "[5/5] Waiting for deployments to be ready..."
kubectl rollout status deployment/catalog-service -n ecommerce --timeout=120s || true
kubectl rollout status deployment/cart-service -n ecommerce --timeout=120s || true
kubectl rollout status deployment/order-service -n ecommerce --timeout=120s || true
kubectl rollout status deployment/payment-service -n ecommerce --timeout=120s || true
kubectl rollout status deployment/admin-service -n ecommerce --timeout=120s || true
kubectl rollout status deployment/user-service -n ecommerce --timeout=120s || true
kubectl rollout status deployment/frontend -n ecommerce --timeout=120s || true

echo ""
echo "================================================"
echo "Deployment Complete!"
echo "================================================"
echo ""
echo "Checking pod status:"
kubectl get pods -n ecommerce
echo ""
echo "Services:"
kubectl get services -n ecommerce
echo ""
echo "Access the application:"
NODE_IP=$(kubectl get nodes -o jsonpath='{.items[0].status.addresses[0].address}' 2>/dev/null || echo "localhost")
echo "  Frontend: http://$NODE_IP:30080"
echo ""
echo "To check logs:"
echo "  kubectl logs -f deployment/<service-name> -n ecommerce"
