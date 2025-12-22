#!/bin/bash
# Setup ArgoCD on Kubernetes cluster and configure application
# Run this script from the project root directory

set -e

echo "================================================"
echo "Setting up ArgoCD for GitOps Deployment"
echo "================================================"

# Check if kubectl is configured
if ! kubectl cluster-info &> /dev/null; then
    echo "Error: kubectl is not configured or cluster is not reachable"
    exit 1
fi

echo ""

# Create ArgoCD namespace
echo "[1/4] Creating ArgoCD namespace..."
kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
echo "✓ ArgoCD namespace ready"

# Install ArgoCD
echo "[2/4] Installing ArgoCD (this may take a few minutes)..."
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
echo "✓ ArgoCD installed"

# Wait for ArgoCD to be ready
echo "[3/4] Waiting for ArgoCD server to be ready..."
kubectl rollout status deployment/argocd-server -n argocd --timeout=300s

# Get admin password
echo "[4/4] Retrieving admin password..."
echo ""
echo "================================================"
echo "ArgoCD Installation Complete!"
echo "================================================"
echo ""
echo "ArgoCD Admin Credentials:"
echo "  Username: admin"
echo -n "  Password: "
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
echo ""
echo ""
echo "To access ArgoCD UI:"
echo "  kubectl port-forward svc/argocd-server -n argocd 8080:443"
echo "  Open: https://localhost:8080"
echo ""
echo "To apply the ecommerce application:"
echo "  1. Update argocd/application.yaml with your Git repository URL"
echo "  2. Run: kubectl apply -f argocd/application.yaml"
echo ""
