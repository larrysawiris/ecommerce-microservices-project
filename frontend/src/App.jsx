import { useState, useEffect } from 'react'
import './App.css'

// API URLs - Use relative paths for nginx proxy in production, or direct URLs for development
// In production, nginx proxies /api/* to backend services
// In development, use localhost ports directly
const getApiHost = () => {
  // Check if running in production with env-config.js
  if (typeof window !== 'undefined' && window.ENV && window.ENV.API_HOST) {
    return window.ENV.API_HOST;
  }
  return 'localhost';
};

const API_HOST = getApiHost();
const IS_PRODUCTION = API_HOST !== 'localhost';

// For production: use NodePort URLs directly accessible from browser
// For development: use localhost
const CATALOG_URL = IS_PRODUCTION ? `http://${API_HOST}:30001` : "http://localhost:8001"
const CART_URL = IS_PRODUCTION ? `http://${API_HOST}:30002` : "http://localhost:8002"
const ORDER_URL = IS_PRODUCTION ? `http://${API_HOST}:30003` : "http://localhost:8003"
const USER_URL = IS_PRODUCTION ? `http://${API_HOST}:30005` : "http://localhost:8005"
const PAYMENT_URL = IS_PRODUCTION ? `http://${API_HOST}:30006` : "http://localhost:8006"

function App() {
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState([])
  const [activeTab, setActiveTab] = useState('catalog')
  const [loading, setLoading] = useState(true)
  const [notification, setNotification] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState('all')

  // Unified user state (customer or admin based on role)
  const [user, setUser] = useState(null)
  const [userToken, setUserToken] = useState(localStorage.getItem('userToken') || null)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '', phone: '' })
  const [authError, setAuthError] = useState('')
  const [authLoading, setAuthLoading] = useState(false)

  // Product management
  const [showProductModal, setShowProductModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [productForm, setProductForm] = useState({
    name: '', price: '', category: 'General', description: '', image_emoji: '📦', stock: 100
  })

  // Payment state
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentForm, setPaymentForm] = useState({
    cardNumber: '', cardName: '', expiry: '', cvv: '', paymentMethod: 'credit_card'
  })
  const [paymentProcessing, setPaymentProcessing] = useState(false)
  const [pendingOrderData, setPendingOrderData] = useState(null)

  useEffect(() => {
    if (userToken) verifySession()
    fetchProducts()
  }, [])

  useEffect(() => {
    if (user) fetchCart()
    else setCart([])
  }, [user])

  // Auto-refresh orders every 30 seconds when on orders tab
  useEffect(() => {
    if (activeTab === 'orders' && user) {
      fetchOrders()
      const interval = setInterval(fetchOrders, 30000)
      return () => clearInterval(interval)
    }
  }, [activeTab, user])


  const verifySession = async () => {
    try {
      const res = await fetch(`${USER_URL}/auth/verify?token=${userToken}`)
      const data = await res.json()
      if (data.valid && data.user) {
        setUser(data.user)
      } else {
        localStorage.removeItem('userToken')
        setUserToken(null)
      }
    } catch (err) {
      console.error("Session verification failed")
    }
  }

  const showNotification = (message, type = 'success') => {
    setNotification({ message, type })
    setTimeout(() => setNotification(null), 3000)
  }

  const fetchProducts = async () => {
    try {
      setLoading(true)
      const res = await fetch(`${CATALOG_URL}/products`)
      const data = await res.json()
      setProducts(data)
    } catch (err) {
      console.error("Cannot connect to Catalog Service")
    } finally {
      setLoading(false)
    }
  }

  const fetchCart = async () => {
    if (!user) return
    try {
      const res = await fetch(`${CART_URL}/cart/${user.user_id}`)
      const data = await res.json()
      setCart(data.items || [])
    } catch (err) {
      console.error("Cannot connect to Cart Service")
    }
  }

  const fetchOrders = async () => {
    try {
      const res = await fetch(`${ORDER_URL}/orders`)
      const data = await res.json()
      const userOrders = user?.role === 'admin' ? data : data.filter(o => o.user_id === user?.user_id)
      setOrders(userOrders)
    } catch (err) {
      console.error("Cannot connect to Order Service")
    }
  }

  const handleAuth = async (e) => {
    e.preventDefault()
    setAuthError('')
    setAuthLoading(true)

    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register'
      const body = authMode === 'login'
        ? { email: authForm.email, password: authForm.password }
        : authForm

      const res = await fetch(`${USER_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = await res.json()

      if (data.success) {
        setUser(data.user)
        setUserToken(data.token)
        localStorage.setItem('userToken', data.token)
        setShowAuthModal(false)
        setAuthForm({ email: '', password: '', name: '', phone: '' })
        showNotification(authMode === 'login' ? 'Welcome back!' : 'Account created!', 'success')
      } else {
        setAuthError(data.message || 'Authentication failed')
      }
    } catch (err) {
      setAuthError('Cannot connect to server')
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = async () => {
    if (userToken) {
      try {
        await fetch(`${USER_URL}/auth/logout?token=${userToken}`, { method: 'POST' })
      } catch (err) { }
    }
    setUser(null)
    setUserToken(null)
    setCart([])
    setActiveTab('catalog')
    localStorage.removeItem('userToken')
    showNotification('Logged out', 'info')
  }

  const addToCart = async (productId) => {
    if (!user) {
      setShowAuthModal(true)
      showNotification("Please sign in to add items", 'info')
      return
    }
    try {
      await fetch(`${CART_URL}/cart/${user.user_id}/add/${productId}`, { method: 'POST' })
      await fetchCart()
      const product = products.find(p => p.id === productId)
      showNotification(`Added "${product?.name}" to cart`, 'success')
    } catch (err) {
      showNotification("Failed to add item", 'error')
    }
  }

  const removeFromCart = async (productId) => {
    if (!user) return
    try {
      await fetch(`${CART_URL}/cart/${user.user_id}/remove/${productId}`, { method: 'DELETE' })
      await fetchCart()
    } catch (err) {
      showNotification("Failed to remove item", 'error')
    }
  }

  const clearCart = async () => {
    if (!user) return
    try {
      await fetch(`${CART_URL}/cart/${user.user_id}/clear`, { method: 'DELETE' })
      await fetchCart()
    } catch (err) { }
  }

  const initiateCheckout = () => {
    if (!user) {
      setShowAuthModal(true)
      return
    }
    if (cart.length === 0) {
      showNotification("Your cart is empty", 'error')
      return
    }
    const cartProducts = cart.map(itemId => products.find(p => p.id === itemId)).filter(Boolean)
    const totalPrice = cartProducts.reduce((sum, p) => sum + p.price, 0)
    setPendingOrderData({ user_id: user.user_id, items: cart, total_price: totalPrice })
    setShowPaymentModal(true)
  }

  const processPayment = async (e) => {
    e.preventDefault()
    if (!pendingOrderData) return
    setPaymentProcessing(true)

    try {
      // Create order
      const orderRes = await fetch(`${ORDER_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingOrderData)
      })
      if (!orderRes.ok) throw new Error('Order failed')
      const orderData = await orderRes.json()

      // Process payment (skip for COD)
      if (paymentForm.paymentMethod !== 'cod') {
        const paymentRes = await fetch(`${PAYMENT_URL}/payments/process`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_id: orderData.order_id,
            amount: pendingOrderData.total_price,
            payment_method: paymentForm.paymentMethod,
            card_last_four: paymentForm.cardNumber.slice(-4) || '0000'
          })
        })
        const paymentData = await paymentRes.json()
        if (!paymentData.success) throw new Error('Payment failed')
      }

      await clearCart()
      await fetchOrders()
      setShowPaymentModal(false)
      setPaymentForm({ cardNumber: '', cardName: '', expiry: '', cvv: '', paymentMethod: 'credit_card' })
      setPendingOrderData(null)
      setActiveTab('orders')
      showNotification(
        paymentForm.paymentMethod === 'cod'
          ? 'Order placed! Pay on delivery.'
          : 'Payment successful!',
        'success'
      )
    } catch (err) {
      showNotification("Order failed. Please try again.", 'error')
    } finally {
      setPaymentProcessing(false)
    }
  }

  // Admin functions
  const handleAddProduct = async (e) => {
    e.preventDefault()
    try {
      const res = await fetch(`${CATALOG_URL}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...productForm,
          price: parseFloat(productForm.price),
          stock: parseInt(productForm.stock)
        })
      })
      if (res.ok) {
        await fetchProducts()
        setShowProductModal(false)
        resetProductForm()
        showNotification("Product added", 'success')
      }
    } catch (err) {
      showNotification("Failed to add product", 'error')
    }
  }

  const handleEditProduct = async (e) => {
    e.preventDefault()
    try {
      await fetch(`${CATALOG_URL}/products/${editingProduct.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...productForm,
          price: parseFloat(productForm.price),
          stock: parseInt(productForm.stock)
        })
      })
      await fetchProducts()
      setShowProductModal(false)
      setEditingProduct(null)
      resetProductForm()
      showNotification("Product updated", 'success')
    } catch (err) {
      showNotification("Failed to update", 'error')
    }
  }

  const handleDeleteProduct = async (productId) => {
    if (!confirm("Delete this product?")) return
    try {
      await fetch(`${CATALOG_URL}/products/${productId}`, { method: 'DELETE' })
      await fetchProducts()
      showNotification("Product deleted", 'info')
    } catch (err) {
      showNotification("Failed to delete", 'error')
    }
  }

  const openEditModal = (product) => {
    setEditingProduct(product)
    setProductForm({
      name: product.name, price: product.price.toString(), category: product.category || 'General',
      description: product.description || '', image_emoji: product.image_emoji || '📦', stock: product.stock || 100
    })
    setShowProductModal(true)
  }

  const resetProductForm = () => {
    setProductForm({ name: '', price: '', category: 'General', description: '', image_emoji: '📦', stock: 100 })
  }

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    if (tab === 'orders') fetchOrders()
  }

  const getCartTotal = () => {
    const cartProducts = cart.map(itemId => products.find(p => p.id === itemId)).filter(Boolean)
    return cartProducts.reduce((sum, p) => sum + p.price, 0).toFixed(2)
  }

  const getGroupedCartItems = () => {
    const grouped = {}
    cart.forEach(itemId => {
      if (!grouped[itemId]) grouped[itemId] = { product: products.find(p => p.id === itemId), quantity: 0 }
      grouped[itemId].quantity++
    })
    return Object.values(grouped).filter(item => item.product)
  }

  const getCategories = () => ['all', ...new Set(products.map(p => p.category || 'General'))]
  const filteredProducts = selectedCategory === 'all' ? products : products.filter(p => p.category === selectedCategory)
  const isAdmin = user?.role === 'admin'

  return (
    <div className="app">
      {notification && <div className={`toast toast-${notification.type}`}>{notification.message}</div>}

      {/* Payment Modal */}
      {showPaymentModal && pendingOrderData && (
        <div className="modal-backdrop" onClick={() => setShowPaymentModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Checkout</h2>
              <button onClick={() => setShowPaymentModal(false)}>&times;</button>
            </div>
            <form onSubmit={processPayment}>
              <div className="checkout-summary">
                <div className="summary-line"><span>Subtotal</span><span>${pendingOrderData.total_price.toFixed(2)}</span></div>
                <div className="summary-line"><span>Shipping</span><span>Free</span></div>
                <div className="summary-line total"><span>Total</span><span>${pendingOrderData.total_price.toFixed(2)}</span></div>
              </div>

              <div className="payment-options">
                <label className={paymentForm.paymentMethod === 'credit_card' ? 'selected' : ''}>
                  <input type="radio" name="method" value="credit_card" checked={paymentForm.paymentMethod === 'credit_card'} onChange={e => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })} />
                  Credit Card
                </label>
                <label className={paymentForm.paymentMethod === 'cod' ? 'selected' : ''}>
                  <input type="radio" name="method" value="cod" checked={paymentForm.paymentMethod === 'cod'} onChange={e => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })} />
                  Cash on Delivery
                </label>
              </div>

              {paymentForm.paymentMethod !== 'cod' && (
                <div className="card-form">
                  <input type="text" placeholder="Card number" value={paymentForm.cardNumber} onChange={e => setPaymentForm({ ...paymentForm, cardNumber: e.target.value.replace(/\D/g, '').slice(0, 16) })} required />
                  <input type="text" placeholder="Name on card" value={paymentForm.cardName} onChange={e => setPaymentForm({ ...paymentForm, cardName: e.target.value })} required />
                  <div className="card-row">
                    <input type="text" placeholder="MM/YY" value={paymentForm.expiry} onChange={e => setPaymentForm({ ...paymentForm, expiry: e.target.value })} required />
                    <input type="password" placeholder="CVV" value={paymentForm.cvv} onChange={e => setPaymentForm({ ...paymentForm, cvv: e.target.value.slice(0, 4) })} required />
                  </div>
                </div>
              )}

              <button type="submit" className="btn btn-primary btn-full" disabled={paymentProcessing}>
                {paymentProcessing ? 'Processing...' : paymentForm.paymentMethod === 'cod' ? 'Place Order' : `Pay $${pendingOrderData.total_price.toFixed(2)}`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{authMode === 'login' ? 'Sign In' : 'Create Account'}</h2>
              <button onClick={() => setShowAuthModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleAuth}>
              {authError && <div className="error-msg">{authError}</div>}
              {authMode === 'signup' && (
                <input type="text" placeholder="Full name" value={authForm.name} onChange={e => setAuthForm({ ...authForm, name: e.target.value })} required />
              )}
              <input type="text" placeholder="Email or Username" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} required />
              <input type="password" placeholder="Password" value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} required minLength={6} />
              <button type="submit" className="btn btn-primary btn-full" disabled={authLoading}>
                {authLoading ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
              <p className="auth-switch">
                {authMode === 'login' ? "Don't have an account? " : "Already have an account? "}
                <button type="button" onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}>
                  {authMode === 'login' ? 'Sign up' : 'Sign in'}
                </button>
              </p>
            </form>
          </div>
        </div>
      )}

      {/* Product Modal (Admin) */}
      {showProductModal && (
        <div className="modal-backdrop" onClick={() => { setShowProductModal(false); setEditingProduct(null); resetProductForm(); }}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingProduct ? 'Edit Product' : 'Add Product'}</h2>
              <button onClick={() => { setShowProductModal(false); setEditingProduct(null); resetProductForm(); }}>&times;</button>
            </div>
            <form onSubmit={editingProduct ? handleEditProduct : handleAddProduct}>
              <input type="text" placeholder="Product name" value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} required />
              <div className="form-row">
                <input type="number" step="0.01" placeholder="Price" value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} required />
                <input type="number" placeholder="Stock" value={productForm.stock} onChange={e => setProductForm({ ...productForm, stock: e.target.value })} />
              </div>
              <select value={productForm.category} onChange={e => setProductForm({ ...productForm, category: e.target.value })}>
                <option value="General">General</option>
                <option value="Laptops">Laptops</option>
                <option value="Phones">Phones</option>
                <option value="Accessories">Accessories</option>
                <option value="Audio">Audio</option>
                <option value="Gaming">Gaming</option>
              </select>
              <textarea placeholder="Description" value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} />
              <button type="submit" className="btn btn-primary btn-full">{editingProduct ? 'Save Changes' : 'Add Product'}</button>
            </form>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="header">
        <div className="header-inner">
          <a href="#" className="logo" onClick={() => setActiveTab('catalog')}>NexusHub</a>
          <nav className="nav">
            <button className={activeTab === 'catalog' ? 'active' : ''} onClick={() => handleTabChange('catalog')}>Shop</button>
            <button className={activeTab === 'cart' ? 'active' : ''} onClick={() => handleTabChange('cart')}>
              Cart {cart.length > 0 && <span className="badge">{cart.length}</span>}
            </button>
            {user && <button className={activeTab === 'orders' ? 'active' : ''} onClick={() => handleTabChange('orders')}>Orders</button>}
            {user && <button className={activeTab === 'profile' ? 'active' : ''} onClick={() => handleTabChange('profile')}>Profile</button>}
            {isAdmin && <button className={activeTab === 'admin' ? 'active' : ''} onClick={() => handleTabChange('admin')}>Dashboard</button>}
          </nav>
          <div className="header-actions">
            {user ? (
              <>
                <span className="user-info">{user.name} {isAdmin && <span className="role-badge">Admin</span>}</span>
                <button className="btn btn-outline" onClick={handleLogout}>Sign Out</button>
              </>
            ) : (
              <button className="btn btn-primary" onClick={() => setShowAuthModal(true)}>Sign In</button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="main">
        {activeTab === 'catalog' && (
          <section className="catalog">
            <div className="page-header">
              <h1>Products</h1>
              <div className="filters">
                {getCategories().map(cat => (
                  <button key={cat} className={selectedCategory === cat ? 'active' : ''} onClick={() => setSelectedCategory(cat)}>
                    {cat === 'all' ? 'All' : cat}
                  </button>
                ))}
              </div>
            </div>
            {loading ? (
              <div className="loading">Loading...</div>
            ) : (
              <div className="product-grid">
                {filteredProducts.map(product => (
                  <div key={product.id} className="product-card">
                    <div className="product-image">{product.image_emoji || '📦'}</div>
                    <div className="product-body">
                      <span className="product-category">{product.category}</span>
                      <h3>{product.name}</h3>
                      <p className="product-desc">{product.description}</p>
                      <div className="product-footer">
                        <span className="price">${product.price.toFixed(2)}</span>
                        <button className="btn btn-primary btn-sm" onClick={() => addToCart(product.id)}>Add to Cart</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'cart' && (
          <section className="cart-page">
            <h1>Shopping Cart</h1>
            {!user ? (
              <div className="empty-state">
                <p>Please sign in to view your cart</p>
                <button className="btn btn-primary" onClick={() => setShowAuthModal(true)}>Sign In</button>
              </div>
            ) : cart.length === 0 ? (
              <div className="empty-state">
                <p>Your cart is empty</p>
                <button className="btn btn-primary" onClick={() => setActiveTab('catalog')}>Continue Shopping</button>
              </div>
            ) : (
              <div className="cart-layout">
                <div className="cart-items">
                  {getGroupedCartItems().map((item, idx) => (
                    <div key={idx} className="cart-item">
                      <span className="cart-item-emoji">{item.product.image_emoji}</span>
                      <div className="cart-item-info">
                        <h4>{item.product.name}</h4>
                        <p>${item.product.price.toFixed(2)}</p>
                      </div>
                      <span className="cart-item-qty">×{item.quantity}</span>
                      <span className="cart-item-total">${(item.product.price * item.quantity).toFixed(2)}</span>
                      <button className="btn-remove" onClick={() => removeFromCart(item.product.id)}>×</button>
                    </div>
                  ))}
                </div>
                <div className="cart-summary">
                  <h3>Order Summary</h3>
                  <div className="summary-line"><span>Subtotal</span><span>${getCartTotal()}</span></div>
                  <div className="summary-line"><span>Shipping</span><span>Free</span></div>
                  <div className="summary-line total"><span>Total</span><span>${getCartTotal()}</span></div>
                  <button className="btn btn-primary btn-full" onClick={initiateCheckout}>Proceed to Checkout</button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'orders' && (
          <section className="orders-page">
            <div className="page-header">
              <h1>{isAdmin ? 'All Orders' : 'Order Tracking Dashboard'}</h1>
              <button className="btn btn-outline btn-sm" onClick={fetchOrders}>
                🔄 Refresh
              </button>
            </div>
            {orders.length === 0 ? (
              <div className="empty-state"><p>No orders yet</p></div>
            ) : (
              <div className="orders-list">
                {orders.map((order, idx) => {
                  const statusSteps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
                  const currentStep = statusSteps.indexOf((order.status || 'confirmed').toLowerCase());
                  const isCancelled = order.status?.toLowerCase() === 'cancelled';

                  return (
                    <div key={idx} className="order-card order-card-enhanced">
                      <div className="order-header">
                        <div className="order-id-section">
                          <span className="order-number">Order #{String(order.order_id).padStart(5, '0')}</span>
                          <span className="order-date">{order.created_at ? new Date(order.created_at).toLocaleDateString() : ''}</span>
                        </div>
                        <span className={`status status-${order.status || 'confirmed'}`}>
                          {isCancelled ? '❌ Cancelled' : order.status || 'Confirmed'}
                        </span>
                      </div>

                      {/* Order Status Timeline */}
                      {!isCancelled && (
                        <div className="order-timeline">
                          {statusSteps.map((step, stepIdx) => (
                            <div key={step} className={`timeline-step ${stepIdx <= currentStep ? 'completed' : ''} ${stepIdx === currentStep ? 'current' : ''}`}>
                              <div className="timeline-icon">
                                {stepIdx < currentStep ? '✓' : stepIdx === currentStep ? '●' : '○'}
                              </div>
                              <div className="timeline-label">{step.charAt(0).toUpperCase() + step.slice(1)}</div>
                              {stepIdx < statusSteps.length - 1 && (
                                <div className={`timeline-connector ${stepIdx < currentStep ? 'completed' : ''}`}></div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="order-body">
                        <div className="order-details-row">
                          <span className="order-items-count">📦 {order.items?.length || 0} items</span>
                          <span className="order-total">${order.total_price?.toFixed(2)}</span>
                        </div>
                        {order.payment_status && (
                          <div className="order-payment-status">
                            💳 Payment: <span className={`payment-${order.payment_status}`}>{order.payment_status}</span>
                          </div>
                        )}
                        {isAdmin && <p className="order-user">👤 User ID: {order.user_id}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'admin' && isAdmin && (
          <section className="admin-page">
            <div className="page-header">
              <h1>Admin Dashboard</h1>
              <button className="btn btn-primary" onClick={() => { resetProductForm(); setShowProductModal(true); }}>Add Product</button>
            </div>
            <div className="stats-grid">
              <div className="stat-card"><span className="stat-value">{products.length}</span><span className="stat-label">Products</span></div>
              <div className="stat-card"><span className="stat-value">{orders.length}</span><span className="stat-label">Orders</span></div>
              <div className="stat-card"><span className="stat-value">${orders.reduce((s, o) => s + (o.total_price || 0), 0).toFixed(2)}</span><span className="stat-label">Revenue</span></div>
            </div>
            <div className="admin-table">
              <table>
                <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead>
                <tbody>
                  {products.map(product => (
                    <tr key={product.id}>
                      <td><span className="table-emoji">{product.image_emoji}</span> {product.name}</td>
                      <td>{product.category}</td>
                      <td>${product.price.toFixed(2)}</td>
                      <td>{product.stock}</td>
                      <td>
                        <button className="btn btn-sm" onClick={() => openEditModal(product)}>Edit</button>
                        <button className="btn btn-sm btn-danger" onClick={() => handleDeleteProduct(product.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === 'profile' && user && (
          <section className="profile-page">
            <h1>My Profile</h1>
            <div className="profile-content">
              <div className="profile-card">
                <div className="profile-avatar">{user.name?.charAt(0).toUpperCase() || '?'}</div>
                <h2>{user.name}</h2>
                {user.role === 'admin' && <span className="role-badge-profile">Admin</span>}
              </div>

              <div className="profile-details">
                <h3>Account Information</h3>
                <div className="detail-row">
                  <span className="detail-label">User ID</span>
                  <span className="detail-value">{user.user_id}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Email</span>
                  <span className="detail-value">{user.email}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Name</span>
                  <span className="detail-value">{user.name}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Phone</span>
                  <span className="detail-value">{user.phone || 'Not provided'}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Address</span>
                  <span className="detail-value">{user.address || 'Not provided'}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Account Type</span>
                  <span className="detail-value">{user.role === 'admin' ? 'Administrator' : 'Customer'}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Member Since</span>
                  <span className="detail-value">{user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}</span>
                </div>
              </div>

              <div className="profile-stats">
                <h3>Shopping Summary</h3>
                <div className="stats-row">
                  <div className="stat-item">
                    <span className="stat-number">{orders.filter(o => o.user_id === user.user_id).length}</span>
                    <span className="stat-text">Orders</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-number">{cart.length}</span>
                    <span className="stat-text">Cart Items</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-number">${orders.filter(o => o.user_id === user.user_id).reduce((s, o) => s + (o.total_price || 0), 0).toFixed(2)}</span>
                    <span className="stat-text">Total Spent</span>
                  </div>
                </div>
              </div>

              <button className="btn btn-outline btn-full" onClick={handleLogout}>Sign Out</button>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="footer">
        <p>&copy; 2025 NexusHub. All rights reserved.</p>
      </footer>
    </div>
  )
}

export default App
