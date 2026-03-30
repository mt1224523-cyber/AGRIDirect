'use client';

import { useState, useEffect } from 'react';
import { fetchCategories, fetchProducts, fetchCart, addToCart, updateCartItem, removeFromCart, createOrder, login, register, fetchOrders, cancelOrder, fetchCarriers, calculateShipping, fetchUnreadNotifications, markAllNotificationsRead, markNotificationRead, fetchSubscriptionPlans, initiatePayment, Category, Product, CartItem, Order, Carrier, Notification } from '@/lib/api';
import dynamic from 'next/dynamic';

const formatPrice = (price: number) => {
  return new Intl.NumberFormat('fr-FR').format(price) + ' FCFA';
};

const getSellerBadge = (role?: string) => {
  switch (role) {
    case 'COOPERATIVE': return { label: 'Coopérative', color: '#e67e22' };
    case 'SELLER': return { label: 'Ferme', color: '#27ae60' };
    default: return { label: 'Producteur', color: '#7f8c8d' };
  }
};

const getStatusLabel = (status: string) => {
  const labels: Record<string, string> = {
    PENDING: 'En attente',
    CONFIRMED: 'Confirmée',
    SHIPPED: 'Expédiée',
    DELIVERED: 'Livrée',
    CANCELLED: 'Annulée'
  };
  return labels[status] || status;
};

const getStatusStyle = (status: string) => {
  const colors: Record<string, string> = {
    PENDING: '#f39c12',
    CONFIRMED: '#3498db',
    SHIPPED: '#9b59b6',
    DELIVERED: '#27ae60',
    CANCELLED: '#e74c3c'
  };
  return { backgroundColor: colors[status] || '#95a5a6' };
};

const AddressMapComponent = dynamic(() => import('@/components/AddressMap'), { ssr: false });

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [search, setSearch] = useState('');
  const [user, setUser] = useState<any>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [isLogin, setIsLogin] = useState(true);
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '', phone: '', role: 'BUYER' });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState({ address: '', notes: '' });
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);
  const [userOrders, setUserOrders] = useState<Order[]>([]);
  const [showOrders, setShowOrders] = useState(false);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [selectedCarrier, setSelectedCarrier] = useState<Carrier | null>(null);
  const [shippingCost, setShippingCost] = useState(0);
  const [shippingOptions, setShippingOptions] = useState<{ carrier: Carrier; cost: number | null; available: boolean }[]>([]);
  const [deliveryDistance, setDeliveryDistance] = useState(10);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSubscription, setShowSubscription] = useState(false);
  const [showSubscriptionOnRegister, setShowSubscriptionOnRegister] = useState(false);

  const roles = [
    { value: 'BUYER', label: 'Particulier' },
    { value: 'RESTAURANT', label: 'Restaurant' },
    { value: 'SUPERMARKET', label: 'Supermarché' },
    { value: 'HYPERMARKET', label: 'Hypermarché' },
    { value: 'WHOLESALER', label: 'Grossiste' },
    { value: 'COOPERATIVE', label: 'Coopérative (vendre)' },
    { value: 'SELLER', label: 'Producteur (vendre)' },
    { value: 'CARRIER', label: 'Transporteur (livrer)' },
  ];

  useEffect(() => {
    loadData();
    loadCarriers();
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const u = JSON.parse(savedUser);
      if (u.role === 'CARRIER') {
        window.location.href = '/transporteur';
      } else if (['SELLER', 'COOPERATIVE'].includes(u.role)) {
        window.location.href = '/vendeur';
      } else {
        setUser(u);
        loadCart(u.id);
        loadUserOrders(u.id);
        loadNotifications(u.id);
      }
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [selectedCategory, search]);

  useEffect(() => {
    if (showOrders && user) {
      loadUserOrders(user.id);
      loadNotifications(user.id);
      const interval = setInterval(() => {
        loadUserOrders(user.id);
        loadNotifications(user.id);
      }, 30000);
      return () => clearInterval(interval);
    }
  }, [showOrders, user]);

  const loadData = async () => {
    const cats = await fetchCategories();
    setCategories(cats);
    await loadProducts();
  };

  const loadProducts = async () => {
    const prods = await fetchProducts(selectedCategory || undefined, search || undefined);
    setProducts(prods);
  };

  const loadCart = async (userId: string) => {
    const items = await fetchCart(userId);
    setCart(items);
  };

  const loadUserOrders = async (userId: string) => {
    const orders = await fetchOrders(userId);
    setUserOrders(orders);
  };

  const loadNotifications = async (userId: string) => {
    try {
      const notifs = await fetchUnreadNotifications(userId);
      setNotifications(notifs);
    } catch (err) {
      console.error('Error loading notifications:', err);
    }
  };

  const loadCarriers = async () => {
    const c = await fetchCarriers();
    setCarriers(c);
  };

  const loadShippingOptions = async (distance: number) => {
    try {
      const options = await calculateShipping(distance);
      setShippingOptions(options);
      const available = options.filter(o => o.available);
      if (available.length > 0) {
        setSelectedCarrier(available[0].carrier);
        setShippingCost(available[0].cost || 0);
      } else {
        setSelectedCarrier(null);
        setShippingCost(0);
      }
    } catch (err) {
      console.error('Error loading shipping options:', err);
    }
  };

  const handleSelectCarrier = (option: { carrier: Carrier; cost: number | null; available: boolean }) => {
    if (!option.available) return;
    setSelectedCarrier(option.carrier);
    setShippingCost(option.cost || 0);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const u = isLogin 
        ? await login(authForm.email, authForm.password)
        : await register(authForm.email, authForm.password, authForm.name, authForm.role, authForm.phone);
      localStorage.setItem('user', JSON.stringify(u));
      setShowAuth(false);
      setAuthForm({ email: '', password: '', name: '', phone: '', role: 'BUYER' });
      
      if (u.role === 'CARRIER') {
        window.location.href = '/transporteur';
      } else if (['SELLER', 'COOPERATIVE'].includes(u.role)) {
        window.location.href = '/vendeur';
      } else {
        setUser(u);
        loadCart(u.id);
        if (!isLogin) {
          setShowSubscriptionOnRegister(true);
        }
      }
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const handleAddToCart = async (product: Product, qty: number) => {
    if (!user) {
      setShowAuth(true);
      return;
    }
    await addToCart(user.id, product.id, qty);
    await loadCart(user.id);
    setShowCart(true);
    setSelectedProduct(null);
    setQuantity(1);
  };

  const handleUpdateQuantity = async (item: CartItem, newQty: number) => {
    if (newQty <= 0) {
      await removeFromCart(item.id);
    } else {
      await updateCartItem(item.id, newQty);
    }
    if (user) loadCart(user.id);
  };

  const handleRemoveFromCart = async (itemId: string) => {
    await removeFromCart(itemId);
    if (user) loadCart(user.id);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || cart.length === 0) return;
    
    setIsOrdering(true);
    try {
      const items = cart.map(item => ({
        productId: item.product.id,
        quantity: item.quantity,
      }));
      
      await createOrder(user.id, checkoutForm.address, checkoutForm.notes, items, shippingCost, selectedCarrier?.id);
      
      setOrderSuccess(true);
      setCart([]);
      setShowCheckout(false);
      setShowCart(false);
      setCheckoutForm({ address: '', notes: '' });
      loadUserOrders(user.id);
    } catch (err: any) {
      if (err.message?.includes('Abonnement requis')) {
        setShowCheckout(false);
        setShowSubscription(true);
      } else {
        alert(err.message || 'Erreur lors de la commande');
      }
    } finally {
      setIsOrdering(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!confirm('Êtes-vous sûr de vouloir annuler cette commande?')) return;
    try {
      await cancelOrder(orderId, 'Annulée par le client');
      if (user) loadUserOrders(user.id);
      alert('Commande annulée.');
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const getCartTotal = () => {
    return cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  };

  const openQuantityModal = (product: Product) => {
    setSelectedProduct(product);
    setQuantity(1);
  };

  const openCheckout = () => {
    loadShippingOptions(deliveryDistance);
    setShowCheckout(true);
  };

  const logout = () => {
    setUser(null);
    setCart([]);
    localStorage.removeItem('user');
  };

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.logo}>🌾 AGRIDirect</h1>
        <div style={styles.headerRight}>
          {user ? (
            <>
              <button onClick={() => setShowSubscription(true)} style={styles.subscriptionBtn}>
                ⭐ Abonnement
              </button>
              <div style={{ position: 'relative' }}>
                <button 
                  onClick={() => setShowNotifications(!showNotifications)}
                  style={styles.notificationBell}
                >
                  🔔
                  {notifications.length > 0 && (
                    <span style={styles.notificationBadge}>{notifications.length}</span>
                  )}
                </button>
                {showNotifications && (
                  <div style={styles.notificationDropdown}>
                    <div style={styles.notificationHeader}>
                      <span>Notifications</span>
                      {notifications.length > 0 && (
                        <button onClick={() => markAllNotificationsRead(user.id).then(() => loadNotifications(user.id))} style={styles.markAllRead}>
                          Tout lire
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <div style={styles.noNotifications}>Aucune notification</div>
                    ) : (
                      notifications.map(notif => (
                        <div 
                          key={notif.id} 
                          style={styles.notificationItem}
                          onClick={async () => {
                            await markNotificationRead(notif.id);
                            loadNotifications(user.id);
                            setShowOrders(true);
                          }}
                        >
                          <div style={styles.notificationTitle}>{notif.title}</div>
                          <div style={styles.notificationMessage}>{notif.message}</div>
                          <div style={styles.notificationTime}>
                            {new Date(notif.createdAt).toLocaleString('fr-FR')}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
              <button onClick={() => { loadUserOrders(user.id); setShowOrders(true); }} style={styles.ordersBtn}>
                📋 Mes Commandes
              </button>
              <button onClick={() => setShowCart(true)} style={styles.cartBtn}>
                🛒 Panier {cartItemCount > 0 && <span style={styles.cartBadge}>{cartItemCount}</span>}
              </button>
              <span style={styles.userName}>Bienvenue, {user.name || user.email}</span>
              {['SELLER', 'COOPERATIVE'].includes(user.role) && (
                <a href="/vendeur" style={styles.sellerLink}>📦 Mon Espace Vendeur</a>
              )}
              {user.role === 'CARRIER' && (
                <a href="/transporteur" style={styles.sellerLink}>🚚 Mon Espace Transporteur</a>
              )}
              <button onClick={logout} style={styles.btnOutline}>Déconnexion</button>
            </>
          ) : (
            <button onClick={() => setShowAuth(true)} style={styles.btnPrimary}>Connexion</button>
          )}
        </div>
      </header>

      <div style={styles.hero}>
        <h2 style={styles.heroTitle}>Marché Agricole Direct</h2>
        <p style={styles.heroSubtitle}>Coopératives, fermes et producteurs vendent directement aux restaurants, supermarchés et grossistes</p>
        <input
          type="text"
          placeholder="Rechercher un produit..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={styles.searchInput}
        />
      </div>

      <div style={styles.categories}>
        <button
          style={{ ...styles.catBtn, ...(selectedCategory === '' ? styles.catBtnActive : {}) }}
          onClick={() => setSelectedCategory('')}
        >
          Tous
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            style={{ ...styles.catBtn, ...(selectedCategory === cat.id ? styles.catBtnActive : {}) }}
            onClick={() => setSelectedCategory(cat.id)}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div style={styles.productsGrid}>
        {products.map((product) => {
          const sellerBadge = getSellerBadge(product.seller?.role);
          return (
            <div key={product.id} style={styles.productCard}>
              <div style={styles.productImage}>
                {product.image ? (
                  <img src={product.image} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={styles.productImagePlaceholder}>🌾</span>
                )}
              </div>
              <div style={styles.productInfo}>
                <div style={styles.productHeader}>
                  <span style={styles.productCategory}>{product.category?.name}</span>
                  <span style={{ ...styles.sellerBadge, backgroundColor: sellerBadge.color }}>
                    {sellerBadge.label}
                  </span>
                </div>
                <h3 style={styles.productName}>{product.name}</h3>
                <p style={styles.productDesc}>{product.description}</p>
                <div style={styles.sellerInfo}>
                  <span>📍 {product.seller?.name}</span>
                </div>
                <div style={styles.productFooter}>
                  <div>
                    <span style={styles.productPrice}>{formatPrice(product.price)}</span>
                    <span style={styles.productUnit}>/{product.unit}</span>
                  </div>
                  <button onClick={() => openQuantityModal(product)} style={styles.addBtn}>+ Panier</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {products.length === 0 && (
        <div style={styles.empty}>
          <p>Aucun produit trouvé</p>
        </div>
      )}

      {showCart && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2>Mon Panier 🛒</h2>
              <button onClick={() => setShowCart(false)} style={styles.btnClose}>✕</button>
            </div>
            
            {cart.length === 0 ? (
              <div style={styles.emptyCart}>
                <p>Votre panier est vide</p>
                <button onClick={() => setShowCart(false)} style={styles.btnPrimary}>Continuer mes achats</button>
              </div>
            ) : (
              <>
                <div style={styles.cartItems}>
                  {cart.map((item) => (
                    <div key={item.id} style={styles.cartItem}>
                      <div style={styles.cartItemInfo}>
                        <span style={styles.cartItemName}>{item.product.name}</span>
                        <span style={styles.cartItemPrice}>{formatPrice(item.product.price)}/{item.product.unit}</span>
                      </div>
                      <div style={styles.cartItemActions}>
                        <button 
                          onClick={() => handleUpdateQuantity(item, item.quantity - 1)}
                          style={styles.qtyBtn}
                        >-</button>
                        <span style={styles.qtyValue}>{item.quantity}</span>
                        <button 
                          onClick={() => handleUpdateQuantity(item, item.quantity + 1)}
                          style={styles.qtyBtn}
                        >+</button>
                        <span style={styles.cartItemTotal}>
                          {formatPrice(item.product.price * item.quantity)}
                        </span>
                        <button 
                          onClick={() => handleRemoveFromCart(item.id)}
                          style={styles.removeBtn}
                        >🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={styles.cartTotal}>
                  <span>Total:</span>
                  <span style={styles.totalPrice}>{formatPrice(getCartTotal())}</span>
                </div>
                <button onClick={openCheckout} style={styles.orderBtn}>Commander</button>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckout && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2>Finaliser la commande</h2>
              <button onClick={() => setShowCheckout(false)} style={styles.btnClose}>✕</button>
            </div>
            <form onSubmit={handleCheckout} style={styles.form}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Distance de livraison (km) *</label>
                <input
                  type="number"
                  value={deliveryDistance}
                  onChange={(e) => {
                    const dist = parseInt(e.target.value) || 10;
                    setDeliveryDistance(dist);
                    loadShippingOptions(dist);
                  }}
                  style={styles.input}
                  min="1"
                  max="500"
                  required
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Transporteur *</label>
                <div style={styles.shippingOptions}>
                  {shippingOptions.filter(o => o.available).length === 0 ? (
                    <p style={{ color: '#e74c3c', padding: '1rem', textAlign: 'center' }}>
                      Aucun transporteur disponible pour cette distance
                    </p>
                  ) : (
                    shippingOptions.map((option) => (
                      !option.available ? null : (
                        <div 
                          key={option.carrier.id}
                          style={{
                            ...styles.shippingOption,
                            ...(selectedCarrier?.id === option.carrier.id ? styles.shippingOptionSelected : {}),
                            ...(!option.available ? { opacity: 0.5, cursor: 'not-allowed' } : {})
                          }}
                          onClick={() => option.available && handleSelectCarrier(option)}
                        >
                          <div>
                            <strong>{option.carrier.name}</strong>
                            <span style={{ fontSize: '0.8rem', color: '#666', marginLeft: '0.5rem' }}>
                              Max: {option.carrier.maxDistance} km
                            </span>
                          </div>
                          <span style={{ color: '#27ae60', fontWeight: 'bold' }}>{formatPrice(option.cost || 0)}</span>
                        </div>
                      )
                    ))
                  )}
                </div>
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Adresse de livraison *</label>
                <textarea
                  value={checkoutForm.address}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, address: e.target.value })}
                  style={styles.textarea}
                  placeholder="Ex: Quartier Hamdallaye, Rue 12, Porte 45, Bamako"
                  required
                />
                  <div style={{ marginTop: '1rem' }}>
                  <AddressMapComponent
                    address={checkoutForm.address}
                    onAddressChange={(addr: string) => setCheckoutForm({ ...checkoutForm, address: addr })}
                  />
                </div>
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes / Instructions</label>
                <textarea
                  value={checkoutForm.notes}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, notes: e.target.value })}
                  style={styles.textarea}
                  placeholder="Ex: Livrer avant 10h, Appeler avant livraison..."
                />
              </div>
              <div style={styles.checkoutSummary}>
                <h4>Récapitulatif</h4>
                <div style={styles.summaryRow}>
                  <span>Sous-total articles:</span>
                  <span>{formatPrice(getCartTotal())}</span>
                </div>
                <div style={styles.summaryRow}>
                  <span>Livraison ({selectedCarrier?.name}):</span>
                  <span>{formatPrice(shippingCost)}</span>
                </div>
                <div style={{ ...styles.summaryRow, borderTop: '1px solid #ddd', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                  <span><strong>Total:</strong></span>
                  <span style={styles.totalPrice}>{formatPrice(getCartTotal() + shippingCost)}</span>
                </div>
              </div>
              <div style={styles.checkoutActions}>
                <button type="submit" style={styles.confirmBtn} disabled={isOrdering}>
                  {isOrdering ? 'Commande en cours...' : 'Confirmer la commande'}
                </button>
                <button type="button" onClick={() => setShowCheckout(false)} style={styles.btnCancel}>
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {orderSuccess && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <div style={styles.successContent}>
              <div style={styles.successIcon}>✓</div>
              <h2>Commande confirmée !</h2>
              <p>Votre commande a été enregistrée avec succès.</p>
              <p style={styles.successNote}>Le vendeur va prendre contact avec vous.</p>
              <button onClick={() => setOrderSuccess(false)} style={styles.btnPrimary}>
                Continuer mes achats
              </button>
            </div>
          </div>
        </div>
      )}

      {showOrders && (
        <div style={styles.modal}>
          <div style={{ ...styles.modalContent, maxWidth: '700px' }}>
            <div style={styles.modalHeader}>
              <h2>📋 Mes Commandes</h2>
              <button onClick={() => setShowOrders(false)} style={styles.btnClose}>✕</button>
            </div>
            
            {userOrders.length === 0 ? (
              <div style={styles.emptyCart}>
                <p>Vous n'avez pas encore de commande.</p>
                <button onClick={() => setShowOrders(false)} style={styles.btnPrimary}>
                  Continuer mes achats
                </button>
              </div>
            ) : (
              <div style={styles.ordersList}>
                {userOrders.map((order) => (
                  <div key={order.id} style={styles.orderCard}>
                    <div style={styles.orderHeader}>
                      <div>
                        <span style={styles.orderId}>Commande #{order.id.slice(-6).toUpperCase()}</span>
                        <span style={styles.orderDate}>
                          {new Date(order.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                      <span style={{ ...styles.statusBadge, ...getStatusStyle(order.status) }}>
                        {getStatusLabel(order.status)}
                      </span>
                    </div>
                    
                    <div style={styles.orderItems}>
                      {order.items?.map((item: any) => (
                        <div key={item.id} style={styles.orderItem}>
                          <span>{item.product?.name} x{item.quantity}</span>
                          <span>{formatPrice((item.product?.price || 0) * item.quantity)}</span>
                        </div>
                      ))}
                    </div>
                    
                    <div style={styles.trackingTimeline}>
                      <h4 style={styles.timelineTitle}>📍 Suivi de votre commande</h4>
                      <div style={styles.timelineSteps}>
                        <div style={{ ...styles.timelineStep, ...(order.status !== 'PENDING' ? styles.timelineStepActive : {}) }}>
                          <div style={styles.timelineDot}>✓</div>
                          <div style={styles.timelineContent}>
                            <strong>Commande passée</strong>
                            <small>Le {new Date(order.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                          </div>
                        </div>
                        <div style={{ ...styles.timelineStep, ...(['CONFIRMED', 'SHIPPED', 'DELIVERED'].includes(order.status) ? styles.timelineStepActive : {}) }}>
                          <div style={styles.timelineDot}>✓</div>
                          <div style={styles.timelineContent}>
                            <strong>Confirmée par le vendeur</strong>
                            <small>{(() => { const h = order.statusHistory?.find(h => h.status === 'CONFIRMED'); return h ? `Le ${new Date(h.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'En attente'; })()}</small>
                          </div>
                        </div>
                        <div style={{ ...styles.timelineStep, ...(['SHIPPED', 'DELIVERED'].includes(order.status) ? styles.timelineStepActive : {}) }}>
                          <div style={styles.timelineDot}>✓</div>
                          <div style={styles.timelineContent}>
                            <strong>Expédiée / En cours</strong>
                            {order.trackingNumber && <small> - N° Suivi: {order.trackingNumber}</small>}
                            <small>{(() => { const h = order.statusHistory?.find(h => h.status === 'SHIPPED'); return h ? `Le ${new Date(h.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'En attente'; })()}</small>
                          </div>
                        </div>
                        <div style={{ ...styles.timelineStep, ...(order.status === 'DELIVERED' ? styles.timelineStepActive : {}) }}>
                          <div style={styles.timelineDot}>✓</div>
                          <div style={styles.timelineContent}>
                            <strong>Livrée</strong>
                            <small>{(() => { const h = order.statusHistory?.find(h => h.status === 'DELIVERED'); return h ? `Le ${new Date(h.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'En attente'; })()}</small>
                          </div>
                        </div>
                      </div>
                      {order.carrier && (
                        <div style={styles.carrierTracking}>
                          🚚 Transporteur: <strong>{order.carrier.name}</strong>
                          {order.carrier.phone && <span> - 📞 {order.carrier.phone}</span>}
                        </div>
                      )}
                    </div>
                    
                    <div style={styles.orderFooter}>
                      <div style={styles.orderTotals}>
                        <div style={styles.totalRow}>
                          <span>Sous-total:</span>
                          <span>{formatPrice(order.subtotal || 0)}</span>
                        </div>
                        <div style={styles.totalRow}>
                          <span>Livraison ({order.carrier?.name || 'Standard'}):</span>
                          <span>{formatPrice(order.shippingCost || 0)}</span>
                        </div>
                        {order.trackingNumber && (
                          <div style={styles.trackingInfo}>
                            <span>📦 Suivi: <strong>{order.trackingNumber}</strong></span>
                          </div>
                        )}
                        <div style={{ ...styles.totalRow, borderTop: '1px solid #ddd', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                          <strong>Total:</strong>
                          <span style={styles.orderTotal}>{formatPrice((order.subtotal || 0) + (order.shippingCost || 0))}</span>
                        </div>
                      </div>
                      
                      {['PENDING', 'CONFIRMED'].includes(order.status) && (
                        <button 
                          onClick={() => handleCancelOrder(order.id)}
                          style={styles.cancelOrderBtn}
                        >
                          Annuler la commande
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showSubscription && (
        <SubscriptionModal 
          user={user} 
          onClose={() => setShowSubscription(false)} 
          onSuccess={() => {
            setShowSubscription(false);
            alert('Abonnement activé! Vous recevrez les instructions de paiement.');
          }}
        />
      )}

      {showSubscriptionOnRegister && (
        <SubscriptionModal 
          user={user} 
          onClose={() => setShowSubscriptionOnRegister(false)} 
          onSuccess={() => {
            setShowSubscriptionOnRegister(false);
          }}
          isRegistration={true}
        />
      )}

      {selectedProduct && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2>Ajouter au panier</h2>
              <button onClick={() => setSelectedProduct(null)} style={styles.btnClose}>✕</button>
            </div>
            <div style={styles.productModalInfo}>
              <p style={styles.productModalName}>{selectedProduct.name}</p>
              <p style={styles.productModalPrice}>{formatPrice(selectedProduct.price)}/{selectedProduct.unit}</p>
            </div>
            <div style={styles.quantitySelector}>
              <label>Quantité:</label>
              <div style={styles.quantityControls}>
                <button onClick={() => setQuantity(Math.max(1, quantity - 1))} style={styles.qtyBtn}>-</button>
                <input 
                  type="number" 
                  value={quantity} 
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  style={styles.qtyInput}
                  min="1"
                />
                <button onClick={() => setQuantity(quantity + 1)} style={styles.qtyBtn}>+</button>
              </div>
            </div>
            <div style={styles.modalTotal}>
              <span>Total:</span>
              <span style={styles.totalPrice}>{formatPrice(selectedProduct.price * quantity)}</span>
            </div>
            <div style={styles.modalActions}>
              <button 
                onClick={() => handleAddToCart(selectedProduct, quantity)}
                style={styles.addToCartBtn}
              >
                Ajouter au panier
              </button>
              <button 
                onClick={() => setSelectedProduct(null)}
                style={styles.btnCancel}
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {showAuth && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <h2>{isLogin ? 'Connexion' : 'Inscription'}</h2>
            <form onSubmit={handleAuth} style={styles.form}>
              {!isLogin && (
                <>
                  <input
                    type="text"
                    placeholder="Nom de l'entreprise / Nom complet"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    style={styles.input}
                    required
                  />
                  <input
                    type="tel"
                    placeholder="Téléphone"
                    value={authForm.phone}
                    onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                    style={styles.input}
                  />
                  <select
                    value={authForm.role}
                    onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                    style={styles.input}
                  >
                    {roles.map(r => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </>
              )}
              <input
                type="email"
                placeholder="Email"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                style={styles.input}
                required
              />
              <input
                type="password"
                placeholder="Mot de passe"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                style={styles.input}
                required
              />
              <button type="submit" style={styles.btnPrimary}>
                {isLogin ? 'Se connecter' : 'S\'inscrire'}
              </button>
            </form>
            <button onClick={() => setIsLogin(!isLogin)} style={styles.btnLink}>
              {isLogin ? 'Pas de compte ? Inscrivez-vous' : 'Déjà un compte ? Connectez-vous'}
            </button>
            <button onClick={() => setShowAuth(false)} style={styles.btnClose}>✕</button>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  container: { minHeight: '100vh', backgroundColor: '#f5f5f0' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem', backgroundColor: '#2d5016', color: 'white' },
  logo: { fontSize: '1.5rem', fontWeight: 'bold', margin: 0 },
  headerRight: { display: 'flex', gap: '1rem', alignItems: 'center' },
  cartBtn: { padding: '0.5rem 1rem', backgroundColor: '#e67e22', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', position: 'relative' },
  cartBadge: { position: 'absolute', top: '-5px', right: '-5px', backgroundColor: '#e74c3c', borderRadius: '50%', width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem' },
  userName: { color: '#fff' },
  roleBadge: { fontSize: '0.75rem', backgroundColor: '#4a7c23', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' },
  hero: { textAlign: 'center', padding: '3rem 2rem', backgroundColor: '#4a7c23', color: 'white' },
  heroTitle: { fontSize: '2.5rem', marginBottom: '0.5rem' },
  heroSubtitle: { fontSize: '1.2rem', opacity: 0.9, marginBottom: '1.5rem' },
  searchInput: { padding: '0.75rem 1.5rem', fontSize: '1rem', borderRadius: '2rem', border: 'none', width: '100%', maxWidth: '500px' },
  categories: { display: 'flex', gap: '0.5rem', padding: '1rem 2rem', overflowX: 'auto', flexWrap: 'wrap', justifyContent: 'center' },
  catBtn: { padding: '0.5rem 1rem', borderRadius: '1rem', border: '2px solid #4a7c23', backgroundColor: 'white', color: '#2d5016', cursor: 'pointer', whiteSpace: 'nowrap' },
  catBtnActive: { backgroundColor: '#4a7c23', color: 'white' },
  productsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.5rem', padding: '2rem', maxWidth: '1400px', margin: '0 auto' },
  productCard: { backgroundColor: 'white', borderRadius: '1rem', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', transition: 'transform 0.2s' },
  productImage: { height: '180px', backgroundColor: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '4rem' },
  productImagePlaceholder: { fontSize: '4rem' },
  productInfo: { padding: '1rem' },
  productHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' },
  productCategory: { fontSize: '0.8rem', color: '#4a7c23', fontWeight: 'bold', textTransform: 'uppercase' },
  sellerBadge: { fontSize: '0.7rem', color: 'white', padding: '0.2rem 0.5rem', borderRadius: '0.25rem' },
  productName: { fontSize: '1.2rem', margin: '0.25rem 0', color: '#333' },
  productDesc: { fontSize: '0.9rem', color: '#666', margin: '0.5rem 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  sellerInfo: { fontSize: '0.8rem', color: '#888', marginBottom: '0.5rem' },
  productFooter: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' },
  productPrice: { fontSize: '1.3rem', fontWeight: 'bold', color: '#e67e22' },
  productUnit: { fontSize: '0.9rem', color: '#666' },
  addBtn: { padding: '0.5rem 1rem', backgroundColor: '#4a7c23', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' },
  empty: { textAlign: 'center', padding: '3rem', color: '#666' },
  modal: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  modalContent: { backgroundColor: 'white', padding: '2rem', borderRadius: '1rem', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflow: 'auto', position: 'relative' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' },
  form: { display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' },
  input: { padding: '0.75rem', fontSize: '1rem', borderRadius: '0.5rem', border: '1px solid #ddd' },
  btnPrimary: { padding: '0.75rem', backgroundColor: '#4a7c23', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem' },
  btnOutline: { padding: '0.5rem 1rem', backgroundColor: 'transparent', color: 'white', border: '1px solid white', borderRadius: '0.5rem', cursor: 'pointer' },
  btnLink: { backgroundColor: 'transparent', border: 'none', color: '#4a7c23', cursor: 'pointer', marginTop: '1rem', width: '100%' },
  btnClose: { backgroundColor: 'transparent', border: 'none', fontSize: '1.5rem', cursor: 'pointer' },
  sellerLink: { color: '#ffcc00', textDecoration: 'none', fontWeight: 'bold' },
  emptyCart: { textAlign: 'center', padding: '2rem' },
  cartItems: { display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1rem' },
  cartItem: { display: 'flex', flexDirection: 'column', padding: '1rem', backgroundColor: '#f8f8f8', borderRadius: '0.5rem' },
  cartItemInfo: { display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' },
  cartItemName: { fontWeight: 'bold' },
  cartItemPrice: { color: '#666' },
  cartItemActions: { display: 'flex', alignItems: 'center', gap: '0.5rem' },
  qtyBtn: { width: '30px', height: '30px', border: '1px solid #ddd', borderRadius: '0.25rem', backgroundColor: 'white', cursor: 'pointer', fontSize: '1rem' },
  qtyValue: { padding: '0 0.5rem', fontWeight: 'bold' },
  cartItemTotal: { marginLeft: 'auto', fontWeight: 'bold', color: '#e67e22' },
  removeBtn: { backgroundColor: 'transparent', border: 'none', cursor: 'pointer', fontSize: '1rem' },
  cartTotal: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 0', borderTop: '2px solid #ddd', marginTop: '1rem' },
  totalPrice: { fontSize: '1.5rem', fontWeight: 'bold', color: '#e67e22' },
  orderBtn: { width: '100%', padding: '1rem', backgroundColor: '#4a7c23', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1.1rem', marginTop: '1rem' },
  productModalInfo: { textAlign: 'center', marginBottom: '1.5rem' },
  productModalName: { fontSize: '1.3rem', fontWeight: 'bold', margin: '0 0 0.5rem 0' },
  productModalPrice: { fontSize: '1.1rem', color: '#e67e22', margin: 0 },
  quantitySelector: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' },
  quantityControls: { display: 'flex', alignItems: 'center', gap: '0.5rem' },
  qtyInput: { width: '60px', textAlign: 'center', padding: '0.5rem', fontSize: '1rem', borderRadius: '0.5rem', border: '1px solid #ddd' },
  modalTotal: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', backgroundColor: '#f5f5f0', borderRadius: '0.5rem', marginBottom: '1rem' },
  modalActions: { display: 'flex', gap: '1rem' },
  addToCartBtn: { flex: 1, padding: '0.75rem', backgroundColor: '#4a7c23', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem' },
  btnCancel: { flex: 1, padding: '0.75rem', backgroundColor: '#95a5a6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem' },
  formGroup: { display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  label: { fontWeight: 'bold', color: '#333' },
  textarea: { padding: '0.75rem', fontSize: '1rem', borderRadius: '0.5rem', border: '1px solid #ddd', minHeight: '80px', resize: 'vertical' },
  checkoutSummary: { backgroundColor: '#f5f5f0', padding: '1rem', borderRadius: '0.5rem', marginTop: '0.5rem' },
  summaryRow: { display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' },
  checkoutActions: { display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' },
  confirmBtn: { padding: '1rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold' },
  successContent: { textAlign: 'center', padding: '2rem 1rem' },
  successIcon: { width: '80px', height: '80px', backgroundColor: '#27ae60', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', color: 'white', margin: '0 auto 1rem auto' },
  successNote: { color: '#666', marginTop: '1rem' },
  ordersBtn: { padding: '0.5rem 1rem', backgroundColor: '#3498db', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' },
  ordersList: { display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: '60vh', overflow: 'auto' },
  orderCard: { backgroundColor: '#f8f8f8', borderRadius: '0.5rem', padding: '1rem', border: '1px solid #ddd' },
  orderHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid #ddd' },
  orderId: { fontWeight: 'bold', marginRight: '1rem' },
  orderDate: { fontSize: '0.85rem', color: '#666' },
  statusBadge: { padding: '0.25rem 0.75rem', borderRadius: '1rem', color: 'white', fontSize: '0.85rem', fontWeight: 'bold' },
  orderItems: { marginBottom: '0.75rem' },
  orderItem: { display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', padding: '0.25rem 0' },
  orderFooter: { display: 'flex', flexDirection: 'column', gap: '0.75rem' },
  orderTotals: { display: 'flex', flexDirection: 'column', gap: '0.25rem' },
  totalRow: { display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' },
  trackingInfo: { fontSize: '0.85rem', color: '#666', marginTop: '0.25rem' },
  orderTotal: { fontSize: '1.1rem', fontWeight: 'bold', color: '#e67e22' },
  cancelOrderBtn: { padding: '0.5rem', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' },
  shippingOptions: { display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' },
  shippingOption: { padding: '0.75rem', border: '2px solid #ddd', borderRadius: '0.5rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'white' },
  shippingOptionSelected: { borderColor: '#4a7c23', backgroundColor: '#e8f5e9' },
  trackingTimeline: { backgroundColor: '#e8f5e9', padding: '1rem', borderRadius: '0.5rem', marginBottom: '1rem', border: '1px solid #4a7c23' },
  timelineTitle: { margin: '0 0 0.75rem 0', color: '#2d5016', fontSize: '1rem' },
  timelineSteps: { display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  timelineStep: { display: 'flex', alignItems: 'center', gap: '0.75rem', opacity: 0.4 },
  timelineStepActive: { opacity: 1 },
  timelineDot: { width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#ddd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', color: 'white', flexShrink: 0 },
  timelineContent: { display: 'flex', flexDirection: 'column' },
  carrierTracking: { marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed #4a7c23', fontSize: '0.9rem', color: '#2d5016' },
  notificationBell: { position: 'relative', fontSize: '1.5rem', background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem' },
  notificationBadge: { position: 'absolute', top: 0, right: 0, backgroundColor: '#e74c3c', color: 'white', borderRadius: '50%', fontSize: '0.7rem', padding: '0.1rem 0.3rem', fontWeight: 'bold' },
  notificationDropdown: { position: 'absolute', top: '100%', right: 0, width: '320px', backgroundColor: 'white', borderRadius: '0.5rem', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 1000, maxHeight: '400px', overflowY: 'auto' },
  notificationHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderBottom: '1px solid #eee', fontWeight: 'bold', color: '#2d5016' },
  markAllRead: { fontSize: '0.8rem', color: '#4a7c23', background: 'none', border: 'none', cursor: 'pointer' },
  noNotifications: { padding: '2rem', textAlign: 'center', color: '#888' },
  notificationItem: { padding: '1rem', borderBottom: '1px solid #eee', cursor: 'pointer' },
  notificationTitle: { fontWeight: 'bold', color: '#2d5016', marginBottom: '0.25rem' },
  notificationMessage: { fontSize: '0.9rem', color: '#666', marginBottom: '0.25rem' },
  notificationTime: { fontSize: '0.8rem', color: '#999' },
  subscriptionBtn: { padding: '0.5rem 1rem', backgroundColor: '#f39c12', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' },
};

interface SubscriptionModalProps {
  user: any;
  onClose: () => void;
  onSuccess: () => void;
  isRegistration?: boolean;
}

function SubscriptionModal({ user, onClose, onSuccess, isRegistration }: SubscriptionModalProps) {
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'ORANGE_MONEY' | 'WAVE'>('ORANGE_MONEY');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [paymentInstructions, setPaymentInstructions] = useState<string | null>(null);

  useEffect(() => {
    fetchSubscriptionPlans().then(setPlans).catch(console.error);
  }, []);

  const handleSubscribe = async () => {
    if (!selectedPlan || selectedPlan.price === 0) {
      onSuccess();
      return;
    }
    
    if (!phone) {
      alert('Veuillez entrer votre numéro de téléphone');
      return;
    }

    setLoading(true);
    try {
      const result = await initiatePayment(user.id, selectedPlan.price, paymentMethod, selectedPlan.id, phone);
      setPaymentInstructions(result.instructions);
      
      if (result.instructions) {
        alert(result.instructions);
      }
      
      setTimeout(() => {
        onSuccess();
      }, 2000);
    } catch (err: any) {
      alert(err.message || 'Erreur lors du paiement');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, maxWidth: '600px' }}>
        <div style={styles.modalHeader}>
          <h2>⭐ {isRegistration ? 'Finalisez votre inscription' : 'Abonnement AGRIDirect'}</h2>
          <button onClick={onClose} style={styles.btnClose}>✕</button>
        </div>
        
        <div style={{ padding: '1rem' }}>
          <p style={{ color: '#666', marginBottom: '1.5rem' }}>
            {isRegistration 
              ? 'Choisissez un plan pour accéder à toutes les fonctionnalités. Vous pouvez commencer gratuitement et passer à un plan payant plus tard.'
              : 'Choisissez un plan d\'abonnement pour accéder à toutes les fonctionnalités d\'AGRIDirect.'
            }
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
            {plans.map((plan: any) => (
              <div 
                key={plan.id}
                onClick={() => setSelectedPlan(plan)}
                style={{
                  ...styles.shippingOption,
                  ...(selectedPlan?.id === plan.id ? styles.shippingOptionSelected : {}),
                }}
              >
                <div>
                  <strong>{plan.name}</strong>
                  {plan.price === 0 ? (
                    <span style={{ color: '#888', marginLeft: '0.5rem' }}>Gratuit</span>
                  ) : (
                    <span style={{ color: '#27ae60', marginLeft: '0.5rem' }}>{formatPrice(plan.price)} / mois</span>
                  )}
                </div>
                {selectedPlan?.id === plan.id && <span>✓</span>}
              </div>
            ))}
          </div>

          {selectedPlan && selectedPlan.price > 0 && (
            <>
              <div style={{ marginBottom: '1rem' }}>
                <label style={styles.label}>Mode de paiement</label>
                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input 
                      type="radio" 
                      name="paymentMethod" 
                      value="ORANGE_MONEY"
                      checked={paymentMethod === 'ORANGE_MONEY'}
                      onChange={() => setPaymentMethod('ORANGE_MONEY')}
                    />
                    🟠 Orange Money
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input 
                      type="radio" 
                      name="paymentMethod" 
                      value="WAVE"
                      checked={paymentMethod === 'WAVE'}
                      onChange={() => setPaymentMethod('WAVE')}
                    />
                    🔵 Wave
                  </label>
                </div>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Numéro de téléphone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07 XX XX XX XX"
                  style={styles.input}
                />
              </div>

              {paymentInstructions && (
                <div style={{ padding: '1rem', backgroundColor: '#fff3cd', borderRadius: '0.5rem', marginBottom: '1rem' }}>
                  <strong>Instructions de paiement:</strong>
                  <p style={{ margin: '0.5rem 0 0 0' }}>{paymentInstructions}</p>
                </div>
              )}
            </>
          )}

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
            <button onClick={onClose} style={styles.btnOutline}>Fermer</button>
            <button 
              onClick={handleSubscribe}
              disabled={loading || !selectedPlan}
              style={styles.btnPrimary}
            >
              {loading ? 'Traitement...' : selectedPlan?.price === 0 ? 'Activer gratuit' : 'Payer maintenant'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
