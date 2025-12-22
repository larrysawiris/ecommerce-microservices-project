#!/bin/bash
# Build all Docker images for e-commerce microservices
# Run this script from the project root directory

set -e

echo "================================================"
echo "Building E-Commerce Microservices Docker Images"
echo "================================================"

# Registry prefix (change for your Docker registry)
REGISTRY=${REGISTRY:-"ecommerce"}
TAG=${TAG:-"latest"}

echo ""
echo "Registry: $REGISTRY"
echo "Tag: $TAG"
echo ""

# Build catalog-service
echo "[1/7] Building catalog-service..."
docker build -t $REGISTRY/catalog-service:$TAG ./catalog-service
echo "✓ catalog-service built"

# Build cart-service
echo "[2/7] Building cart-service..."
docker build -t $REGISTRY/cart-service:$TAG ./cart-service
echo "✓ cart-service built"

# Build order-service
echo "[3/7] Building order-service..."
docker build -t $REGISTRY/order-service:$TAG ./order-service
echo "✓ order-service built"

# Build admin-service
echo "[4/7] Building admin-service..."
docker build -t $REGISTRY/admin-service:$TAG ./admin-service
echo "✓ admin-service built"

# Build user-service
echo "[5/7] Building user-service..."
docker build -t $REGISTRY/user-service:$TAG ./user-service
echo "✓ user-service built"

# Build payment-service
echo "[6/7] Building payment-service..."
docker build -t $REGISTRY/payment-service:$TAG ./payment-service
echo "✓ payment-service built"

# Build frontend
echo "[7/7] Building frontend..."
docker build -t $REGISTRY/frontend:$TAG ./frontend
echo "✓ frontend built"

echo ""
echo "================================================"
echo "All images built successfully!"
echo "================================================"
echo ""
echo "Images created:"
docker images | grep $REGISTRY
echo ""
echo "Next steps:"
echo "  1. Push images to registry: docker push $REGISTRY/<service>:$TAG"
echo "  2. Deploy to Kubernetes: ./scripts/deploy.sh"
