@echo off
echo ========================================
echo   NexusHub - Starting All Services
echo ========================================
echo.

cd /d c:\Users\larry\ecommerce-microservices-project

echo Starting Catalog Service (port 8001)...
start "Catalog Service" cmd /k "cd catalog-service && python -m uvicorn main:app --reload --port 8001"

echo Starting Cart Service (port 8002)...
start "Cart Service" cmd /k "cd cart-service && python -m uvicorn main:app --reload --port 8002"

echo Starting Order Service (port 8003)...
start "Order Service" cmd /k "cd order-service && python -m uvicorn main:app --reload --port 8003"

echo Starting Admin Service (port 8004)...
start "Admin Service" cmd /k "cd admin-service && python -m uvicorn main:app --reload --port 8004"

echo Starting User Service (port 8005)...
start "User Service" cmd /k "cd user-service && python -m uvicorn main:app --reload --port 8005"

echo Starting Payment Service (port 8006)...
start "Payment Service" cmd /k "cd payment-service && python -m uvicorn main:app --reload --port 8006"

timeout /t 3 > nul

echo Starting Frontend (port 5173)...
start "Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo ========================================
echo   All services started!
echo   Open: http://localhost:5173
echo ========================================
echo.

timeout /t 5
start http://localhost:5173
