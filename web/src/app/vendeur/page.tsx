'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fetchSellerProducts, fetchSellerOrders, createProduct, deleteProduct, updateUser, fetchCategories, updateOrderStatus, fetchCarriers, createCarrier, updateCarrier, deleteCarrier, validateCarrier, updateOrderShipping, fetchSubscription, Category, Product, SellerOrder, Carrier } from '@/lib/api';

const formatPrice = (price: number) => {
  return new Intl.NumberFormat('fr-FR').format(price) + ' FCFA';
};

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function SellerDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showShippingModal, setShowShippingModal] = useState(false);
  const [showAddCarrier, setShowAddCarrier] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<SellerOrder | null>(null);
  const [shippingForm, setShippingForm] = useState({ carrierId: '', trackingNumber: '' });
  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'carriers'>('products');
  const [showSubscription, setShowSubscription] = useState(false);
  const [subscriptionValid, setSubscriptionValid] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    description: '',
    price: '',
    unit: 'kg',
    stock: '',
    categoryId: '',
    image: '',
  });
  const [profile, setProfile] = useState({
    name: '',
    phone: '',
    address: '',
  });
  const [newCarrier, setNewCarrier] = useState({
    name: '',
    code: '',
    phone: '',
    email: '',
    baseFee: '',
    feePerKm: '',
  });

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (!savedUser) {
      router.push('/');
      return;
    }
    const u = JSON.parse(savedUser);
    if (!['SELLER', 'COOPERATIVE'].includes(u.role)) {
      alert('Accès réservé aux producteurs et coopératives');
      router.push('/');
      return;
    }
    setUser(u);
    setProfile({ name: u.name || '', phone: u.phone || '', address: u.address || '' });
    loadProducts(u.id);
    loadCategories();
    loadOrders(u.id);
    loadCarriers();
    checkUserSubscription(u.id);
  }, []);

  const checkUserSubscription = async (userId: string) => {
    try {
      const sub = await fetchSubscription(userId);
      const isValid = sub.status === 'ACTIVE' && (!sub.expiresAt || new Date(sub.expiresAt) > new Date());
      setSubscriptionValid(isValid);
    } catch {
      setSubscriptionValid(false);
    }
  };

  const loadProducts = async (sellerId: string) => {
    const prods = await fetchSellerProducts(sellerId);
    setProducts(prods);
  };

  const loadOrders = async (sellerId: string) => {
    const ords = await fetchSellerOrders(sellerId);
    setOrders(ords);
  };

  const loadCategories = async () => {
    const cats = await fetchCategories();
    setCategories(cats);
  };

  const loadCarriers = async () => {
    const c = await fetchCarriers();
    setCarriers(c);
  };

  const handleAddCarrier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createCarrier({
        name: newCarrier.name,
        code: newCarrier.code,
        phone: newCarrier.phone,
        email: newCarrier.email,
        baseFee: parseFloat(newCarrier.baseFee) || 0,
        feePerKm: parseFloat(newCarrier.feePerKm) || 0,
      });
      alert('Transporteur ajouté!');
      setShowAddCarrier(false);
      setNewCarrier({ name: '', code: '', phone: '', email: '', baseFee: '', feePerKm: '' });
      loadCarriers();
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const handleUpdateCarrier = async (carrier: Carrier) => {
    try {
      await updateCarrier(carrier.id, carrier);
      loadCarriers();
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const handleDeleteCarrier = async (id: string) => {
    if (!confirm('Désactiver ce transporteur?')) return;
    try {
      await deleteCarrier(id);
      loadCarriers();
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const handleValidateCarrier = async (id: string) => {
    if (!confirm('Valider ce transporteur?')) return;
    try {
      await validateCarrier(id);
      alert('Transporteur validé!');
      loadCarriers();
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const generateTrackingNumber = () => {
    const now = new Date();
    const yy = now.getFullYear().toString().slice(-2);
    const mm = (now.getMonth() + 1).toString().padStart(2, '0');
    const dd = now.getDate().toString().padStart(2, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `SUI${yy}${mm}${dd}${random}`;
  };

  const openShippingModal = (order: SellerOrder) => {
    setSelectedOrder(order);
    setShippingForm({ 
      carrierId: order.carrier?.id || '', 
      trackingNumber: order.trackingNumber || generateTrackingNumber() 
    });
    setShowShippingModal(true);
  };

  const handleShipOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      await updateOrderShipping(selectedOrder.id, {
        trackingNumber: shippingForm.trackingNumber,
      });
      await updateOrderStatus(selectedOrder.id, 'SHIPPED');
      alert('Commande expédiée! Le transporteur sera notifié.');
      setShowShippingModal(false);
      loadOrders(user.id);
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      alert('Erreur: Utilisateur non connecté');
      return;
    }
    if (!subscriptionValid) {
      setShowSubscription(true);
      return;
    }
    try {
      await createProduct({
        name: newProduct.name,
        description: newProduct.description,
        price: parseFloat(newProduct.price),
        unit: newProduct.unit,
        stock: parseInt(newProduct.stock),
        categoryId: newProduct.categoryId,
        sellerId: user.id,
        image: newProduct.image || undefined,
      });
      alert('Produit ajouté avec succès!');
      setShowAddProduct(false);
      setNewProduct({ name: '', description: '', price: '', unit: 'kg', stock: '', categoryId: '', image: '' });
      loadProducts(user.id);
    } catch (err: any) {
      if (err.message?.includes('Abonnement requis')) {
        setShowSubscription(true);
      } else {
        alert(err.message || 'Erreur');
      }
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.size > 2 * 1024 * 1024) {
      alert('L\'image est trop grande (max 2MB)');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setNewProduct({ ...newProduct, image: base64 });
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm('Supprimer ce produit?')) return;
    try {
      await deleteProduct(id);
      loadProducts(user.id);
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await updateUser(user.id, profile);
      setUser({ ...user, ...updated });
      localStorage.setItem('user', JSON.stringify({ ...user, ...updated }));
      alert('Profil mis à jour!');
      setShowProfile(false);
    } catch (err: any) {
      alert(err.message || 'Erreur');
    }
  };

  const logout = () => {
    localStorage.removeItem('user');
    router.push('/');
  };

  const getOrderTotal = (order: SellerOrder) => {
    return order.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: string) => {
    if (!subscriptionValid) {
      setShowSubscription(true);
      return;
    }
    if (!confirm(`Marquer cette commande comme "${getStatusLabel(newStatus)}"?`)) return;
    try {
      await updateOrderStatus(orderId, newStatus, user.id);
      loadOrders(user.id);
    } catch (err: any) {
      if (err.message?.includes('Abonnement requis')) {
        setShowSubscription(true);
      } else {
        alert(err.message || 'Erreur');
      }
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

  if (!user) return null;

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.logo}>🌾 AGRIDirect - Mon Espace Vendeur</h1>
        <div style={styles.headerRight}>
          <button onClick={() => setShowProfile(true)} style={styles.btnOutline}>📋 Mon Profil</button>
          <button onClick={logout} style={styles.btnOutline}>Déconnexion</button>
        </div>
      </header>

      <div style={styles.content}>
        <div style={styles.headerSection}>
          <div>
            <h2 style={styles.welcomeTitle}>Bienvenue, {user.name || user.email}</h2>
            <span style={styles.roleBadge}>{user.role === 'COOPERATIVE' ? '🏢 Coopérative' : '🌾 Producteur'}</span>
            {user.address && <p style={styles.location}>📍 {user.address}</p>}
          </div>
          <button onClick={() => setShowAddProduct(true)} style={styles.btnPrimary}>
            ➕ Ajouter un produit
          </button>
        </div>

        <div style={styles.tabs}>
          <button 
            style={{ ...styles.tab, ...(activeTab === 'products' ? styles.tabActive : {}) }}
            onClick={() => setActiveTab('products')}
          >
            📦 Mes Produits ({products.length})
          </button>
          <button 
            style={{ ...styles.tab, ...(activeTab === 'orders' ? styles.tabActive : {}) }}
            onClick={() => setActiveTab('orders')}
          >
            📋 Commandes ({orders.length})
          </button>
          <button 
            style={{ ...styles.tab, ...(activeTab === 'carriers' ? styles.tabActive : {}) }}
            onClick={() => setActiveTab('carriers')}
          >
            🚚 Transporteurs ({carriers.length})
          </button>
        </div>

        {activeTab === 'products' && (
          <div style={styles.productsGrid}>
            {products.length === 0 ? (
              <p style={styles.empty}>Aucun produit. Ajoutez votre premier produit!</p>
            ) : (
              products.map((product) => (
                <div key={product.id} style={styles.productCard}>
                  <div style={styles.productImage}>🌾</div>
                  <div style={styles.productInfo}>
                    <span style={styles.productCategory}>{product.category?.name}</span>
                    <h4 style={styles.productName}>{product.name}</h4>
                    <p style={styles.productDesc}>{product.description}</p>
                    <div style={styles.productMeta}>
                      <span style={styles.productPrice}>{formatPrice(product.price)}</span>
                      <span style={styles.productUnit}>/{product.unit}</span>
                    </div>
                    <p style={styles.stock}>Stock: {product.stock}</p>
                    <button onClick={() => handleDeleteProduct(product.id)} style={styles.btnDelete}>
                      🗑️ Supprimer
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <div style={styles.ordersList}>
            {orders.length === 0 ? (
              <p style={styles.empty}>Aucune commande pour le moment.</p>
            ) : (
              orders.map((order) => (
                <div key={order.id} style={styles.orderCard}>
                  <div style={styles.orderHeader}>
                    <div>
                      <span style={styles.orderId}>Commande #{order.id.slice(-8).toUpperCase()}</span>
                      <span style={styles.orderDate}>{formatDate(order.createdAt)}</span>
                    </div>
                    <div style={styles.orderStatusGroup}>
                      <span style={{ ...styles.orderStatus, ...getStatusStyle(order.status) }}>
                        {getStatusLabel(order.status)}
                      </span>
                    </div>
                  </div>
                  <div style={styles.orderBody}>
                    <div style={styles.buyerInfo}>
                      <h4>Client</h4>
                      <p><strong>{order.buyer.name || 'Anonyme'}</strong></p>
                      <p>📧 {order.buyer.email}</p>
                      {order.buyer.phone && <p>📞 {order.buyer.phone}</p>}
                      {order.buyer.address && <p>📍 {order.buyer.address}</p>}
                    </div>
                    <div style={styles.deliveryInfo}>
                      <h4>Livraison</h4>
                      <p>{order.shippingAddress || 'Non spécifiée'}</p>
                      {order.notes && <p><em>Note: {order.notes}</em></p>}
                    </div>
                  </div>
                  <div style={styles.orderItems}>
                    <h4>Articles commandés</h4>
                    {order.items.map((item) => (
                      <div key={item.id} style={styles.orderItem}>
                        <span>{item.product?.name || 'Produit supprimé'}</span>
                        <span>x{item.quantity}</span>
                        <span>{formatPrice(item.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  {order.carrier && (
                    <div style={styles.carrierAssigned}>
                      <h4>🚚 Transporteur: <strong>{order.carrier.name}</strong></h4>
                      {order.carrier.phone && <span>📞 {order.carrier.phone}</span>}
                      {order.carrier.email && <span style={{ marginLeft: '1rem' }}>📧 {order.carrier.email}</span>}
                    </div>
                  )}
                  <div style={styles.orderFooter}>
                    <div>
                      <span>Sous-total:</span>
                      <span style={styles.orderTotal}>{formatPrice((order as any).subtotal || getOrderTotal(order))}</span>
                      {(order as any).shippingCost > 0 && (
                        <span style={styles.shippingCost}> + Livraison: {formatPrice((order as any).shippingCost)}</span>
                      )}
                      <span style={styles.grandTotal}> = Total: {formatPrice(order.total)}</span>
                    </div>
                    <div style={styles.orderActions}>
                      {order.status === 'PENDING' && (
                        <button
                          onClick={() => handleUpdateOrderStatus(order.id, 'CONFIRMED')}
                          style={styles.btnStatusConfirm}
                        >
                          ✓ Confirmer
                        </button>
                      )}
                      {order.status === 'CONFIRMED' && (
                        <button
                          onClick={() => openShippingModal(order)}
                          style={styles.btnStatusShip}
                        >
                          🚚 Expédier
                        </button>
                      )}
                      {order.status === 'SHIPPED' && (
                        <button
                          onClick={() => handleUpdateOrderStatus(order.id, 'DELIVERED')}
                          style={styles.btnStatusDeliver}
                        >
                          ✓ Livrée
                        </button>
                      )}
                    </div>
                  </div>
                  {(order as any).trackingNumber && (
                    <div style={styles.trackingInfo}>
                      <strong>🚚 {order.carrier?.name}</strong> - N° Suivi: <strong>{(order as any).trackingNumber}</strong>
                    </div>
                  )}
                  {(order as any).statusHistory && (order as any).statusHistory.length > 0 && (
                    <div style={styles.statusHistory}>
                      <small>Historique: </small>
                      {(order as any).statusHistory.map((h: any, i: number) => (
                        <span key={h.id}>
                          {getStatusLabel(h.status)}
                          {i < (order as any).statusHistory.length - 1 && ' → '}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'carriers' && (
          <div style={styles.carriersSection}>
            <div style={styles.sectionHeader}>
              <h3>Gestion des Transporteurs</h3>
              <button onClick={() => setShowAddCarrier(true)} style={styles.btnPrimary}>
                ➕ Proposer un transporteur
              </button>
            </div>
            <p style={styles.shippingNote}>
              Les transporteurs doivent être validés par l'administrateur avant d'être disponibles pour les acheteurs.
            </p>
            <div style={styles.carriersList}>
              {carriers.length === 0 ? (
                <p style={styles.empty}>Aucun transporteur configuré.</p>
              ) : (
                carriers.map((carrier) => (
                  <div key={carrier.id} style={styles.carrierCard}>
                    <div style={styles.carrierInfo}>
                      <div style={styles.carrierHeader}>
                        <h4 style={styles.carrierName}>{carrier.name}</h4>
                        <span style={{
                          ...styles.validationBadge,
                          backgroundColor: carrier.isValidated ? '#27ae60' : carrier.isActive ? '#f39c12' : '#e74c3c'
                        }}>
                          {carrier.isValidated ? '✓ Validé' : carrier.isActive ? '⏳ En attente' : '✕ Désactivé'}
                        </span>
                      </div>
                      <p style={styles.carrierDetail}>Code: <strong>{carrier.code}</strong></p>
                      {carrier.userId && <p style={styles.carrierDetail}>✓ Compte lié</p>}
                      {carrier.phone && <p style={styles.carrierDetail}>📞 {carrier.phone}</p>}
                      {carrier.email && <p style={styles.carrierDetail}>📧 {carrier.email}</p>}
                      <div style={styles.carrierFees}>
                        <span>Base: {formatPrice(carrier.baseFee)}</span>
                        <span>{formatPrice(carrier.feePerKm)}/km</span>
                        <span>Max: {carrier.maxDistance}km</span>
                      </div>
                    </div>
                    <div style={styles.carrierActions}>
                      {!carrier.isValidated && carrier.isActive && (
                        <button onClick={() => handleValidateCarrier(carrier.id)} style={styles.btnPrimary}>
                          ✓ Valider
                        </button>
                      )}
                      <button onClick={() => handleDeleteCarrier(carrier.id)} style={styles.btnDelete}>
                        🗑️ Supprimer
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {showAddProduct && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <h2>Ajouter un Produit</h2>
            <form onSubmit={handleAddProduct} style={styles.form}>
              <input
                type="text"
                placeholder="Nom du produit *"
                value={newProduct.name}
                onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                style={styles.input}
                required
              />
              <select
                value={newProduct.categoryId}
                onChange={(e) => setNewProduct({ ...newProduct, categoryId: e.target.value })}
                style={styles.input}
                required
              >
                <option value="">Sélectionner une catégorie *</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <textarea
                placeholder="Description du produit *"
                value={newProduct.description}
                onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })}
                style={{ ...styles.input, height: '80px' }}
                required
              />
              <div style={styles.imageUploadSection}>
                <label style={styles.label}>Photo du produit</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  style={styles.imageInput}
                />
                {newProduct.image && (
                  <div style={styles.imagePreview}>
                    <img src={newProduct.image} alt="Preview" style={styles.previewImg} />
                    <button 
                      type="button" 
                      onClick={() => setNewProduct({ ...newProduct, image: '' })}
                      style={styles.removeImageBtn}
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
              <div style={styles.row}>
                <input
                  type="number"
                  placeholder="Prix (FCFA) *"
                  value={newProduct.price}
                  onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                  style={styles.input}
                  required
                  min="0"
                />
                <select
                  value={newProduct.unit}
                  onChange={(e) => setNewProduct({ ...newProduct, unit: e.target.value })}
                  style={styles.input}
                >
                  <option value="kg">kg</option>
                  <option value="pièce">pièce</option>
                  <option value="litre">litre</option>
                  <option value="plateau">plateau</option>
                  <option value="sac">sac</option>
                  <option value="douzaine">douzaine</option>
                </select>
              </div>
              <input
                type="number"
                placeholder="Quantité en stock *"
                value={newProduct.stock}
                onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
                style={styles.input}
                required
                min="0"
              />
              <div style={styles.formButtons}>
                <button type="submit" style={styles.btnPrimary}>Ajouter</button>
                <button type="button" onClick={() => setShowAddProduct(false)} style={styles.btnCancel}>Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProfile && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <h2>Mon Profil</h2>
            <form onSubmit={handleUpdateProfile} style={styles.form}>
              <input
                type="text"
                placeholder="Nom de l'entreprise *"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                style={styles.input}
                required
              />
              <input
                type="tel"
                placeholder="Téléphone"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                style={styles.input}
              />
              <input
                type="text"
                placeholder="Adresse / Localisation"
                value={profile.address}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                style={styles.input}
              />
              <div style={styles.formButtons}>
                <button type="submit" style={styles.btnPrimary}>Enregistrer</button>
                <button type="button" onClick={() => setShowProfile(false)} style={styles.btnCancel}>Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showShippingModal && selectedOrder && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <h2>🚚 Expédier la commande</h2>
            <p>Commande #{selectedOrder.id.slice(-8).toUpperCase()}</p>
            <div style={styles.carrierInfoBox}>
              <h4>🚚 Transporteur</h4>
              <p style={{ fontSize: '1.2rem', margin: '0.5rem 0' }}>
                <strong>{selectedOrder.carrier?.name || 'Non spécifié'}</strong>
              </p>
              {selectedOrder.carrier?.phone && <p>📞 {selectedOrder.carrier.phone}</p>}
              {selectedOrder.carrier?.email && <p>📧 {selectedOrder.carrier.email}</p>}
            </div>
            <form onSubmit={handleShipOrder} style={styles.form}>
              <div>
                <label style={styles.label}>Numéro de suivi</label>
                <input
                  type="text"
                  value={shippingForm.trackingNumber}
                  readOnly
                  style={{ ...styles.input, backgroundColor: '#f0f0f0', fontWeight: 'bold' }}
                />
              </div>
              <p style={styles.shippingNote}>
                Le transporteur sera notifié pour récupérer la commande.
              </p>
              <div style={styles.formButtons}>
                <button type="submit" style={styles.btnStatusShip}>🚚 Confirmer l'expédition</button>
                <button type="button" onClick={() => setShowShippingModal(false)} style={styles.btnCancel}>Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddCarrier && (
        <div style={styles.modal}>
          <div style={styles.modalContent}>
            <h2>Ajouter un Transporteur</h2>
            <form onSubmit={handleAddCarrier} style={styles.form}>
              <input
                type="text"
                placeholder="Nom du transporteur *"
                value={newCarrier.name}
                onChange={(e) => setNewCarrier({ ...newCarrier, name: e.target.value })}
                style={styles.input}
                required
              />
              <input
                type="text"
                placeholder="Code (ex: DHL) *"
                value={newCarrier.code}
                onChange={(e) => setNewCarrier({ ...newCarrier, code: e.target.value.toUpperCase() })}
                style={styles.input}
                required
              />
              <input
                type="tel"
                placeholder="Téléphone"
                value={newCarrier.phone}
                onChange={(e) => setNewCarrier({ ...newCarrier, phone: e.target.value })}
                style={styles.input}
              />
              <input
                type="email"
                placeholder="Email"
                value={newCarrier.email}
                onChange={(e) => setNewCarrier({ ...newCarrier, email: e.target.value })}
                style={styles.input}
              />
              <div style={styles.row}>
                <div style={{ flex: 1 }}>
                  <label style={styles.label}>Frais de base (FCFA)</label>
                  <input
                    type="number"
                    placeholder="Ex: 2000"
                    value={newCarrier.baseFee}
                    onChange={(e) => setNewCarrier({ ...newCarrier, baseFee: e.target.value })}
                    style={styles.input}
                    min="0"
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={styles.label}>Par km (FCFA)</label>
                  <input
                    type="number"
                    placeholder="Ex: 100"
                    value={newCarrier.feePerKm}
                    onChange={(e) => setNewCarrier({ ...newCarrier, feePerKm: e.target.value })}
                    style={styles.input}
                    min="0"
                  />
                </div>
              </div>
              <div style={styles.formButtons}>
                <button type="submit" style={styles.btnPrimary}>Ajouter</button>
                <button type="button" onClick={() => setShowAddCarrier(false)} style={styles.btnCancel}>Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSubscription && user && (
        <SellerSubscriptionModal 
          user={user} 
          onClose={() => setShowSubscription(false)} 
          onSuccess={() => {
            setShowSubscription(false);
            checkUserSubscription(user.id);
          }}
        />
      )}
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  container: { minHeight: '100vh', backgroundColor: '#f5f5f0' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem', backgroundColor: '#2d5016', color: 'white' },
  logo: { fontSize: '1.3rem', fontWeight: 'bold', margin: 0 },
  headerRight: { display: 'flex', gap: '1rem', alignItems: 'center' },
  content: { maxWidth: '1200px', margin: '0 auto', padding: '2rem' },
  headerSection: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', backgroundColor: 'white', padding: '1.5rem', borderRadius: '1rem', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  welcomeTitle: { margin: '0 0 0.5rem 0', color: '#333' },
  roleBadge: { display: 'inline-block', backgroundColor: '#e67e22', color: 'white', padding: '0.3rem 0.8rem', borderRadius: '0.5rem', fontSize: '0.9rem' },
  location: { margin: '0.5rem 0 0 0', color: '#666', fontSize: '0.9rem' },
  tabs: { display: 'flex', gap: '1rem', marginBottom: '2rem' },
  tab: { padding: '0.75rem 1.5rem', backgroundColor: 'white', border: '2px solid #ddd', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem', color: '#333' },
  tabActive: { backgroundColor: '#4a7c23', color: 'white', borderColor: '#4a7c23' },
  productsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' },
  productCard: { backgroundColor: 'white', borderRadius: '1rem', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  productImage: { height: '120px', backgroundColor: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem' },
  productInfo: { padding: '1rem' },
  productCategory: { fontSize: '0.75rem', color: '#4a7c23', fontWeight: 'bold', textTransform: 'uppercase' },
  productName: { margin: '0.25rem 0', color: '#333' },
  productDesc: { fontSize: '0.85rem', color: '#666', margin: '0.25rem 0' },
  productMeta: { display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginTop: '0.5rem' },
  productPrice: { fontSize: '1.2rem', fontWeight: 'bold', color: '#e67e22' },
  productUnit: { fontSize: '0.8rem', color: '#666' },
  stock: { fontSize: '0.85rem', color: '#888', margin: '0.25rem 0' },
  btnDelete: { marginTop: '0.5rem', padding: '0.4rem 0.8rem', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' },
  empty: { textAlign: 'center', padding: '2rem', color: '#666', gridColumn: '1 / -1' },
  ordersList: { display: 'flex', flexDirection: 'column', gap: '1.5rem' },
  orderCard: { backgroundColor: 'white', borderRadius: '1rem', padding: '1.5rem', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  orderHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #eee' },
  orderId: { display: 'block', fontWeight: 'bold', color: '#333', fontSize: '1.1rem' },
  orderDate: { display: 'block', color: '#666', fontSize: '0.85rem', marginTop: '0.25rem' },
  orderStatus: { backgroundColor: '#4a7c23', color: 'white', padding: '0.3rem 0.8rem', borderRadius: '0.5rem', fontSize: '0.85rem' },
  orderBody: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1rem' },
  buyerInfo: { backgroundColor: '#f8f8f8', padding: '1rem', borderRadius: '0.5rem' },
  deliveryInfo: { backgroundColor: '#f8f8f8', padding: '1rem', borderRadius: '0.5rem' },
  orderItems: { marginBottom: '1rem' },
  orderItem: { display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #eee' },
  orderFooter: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '1rem', borderTop: '2px solid #ddd', flexWrap: 'wrap', gap: '1rem' },
  orderTotal: { fontSize: '1.3rem', fontWeight: 'bold', color: '#e67e22' },
  orderStatusGroup: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' },
  btnStatusConfirm: { padding: '0.5rem 1rem', backgroundColor: '#3498db', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' },
  btnStatusShip: { padding: '0.5rem 1rem', backgroundColor: '#9b59b6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' },
  btnStatusDeliver: { padding: '0.5rem 1rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' },
  btnPrimary: { padding: '0.75rem 1.5rem', backgroundColor: '#4a7c23', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem' },
  btnOutline: { padding: '0.5rem 1rem', backgroundColor: 'transparent', color: 'white', border: '1px solid white', borderRadius: '0.5rem', cursor: 'pointer' },
  btnCancel: { padding: '0.75rem 1.5rem', backgroundColor: '#95a5a6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem' },
  modal: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  modalContent: { backgroundColor: 'white', padding: '2rem', borderRadius: '1rem', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflow: 'auto' },
  form: { display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' },
  row: { display: 'flex', gap: '1rem' },
  input: { padding: '0.75rem', fontSize: '1rem', borderRadius: '0.5rem', border: '1px solid #ddd', width: '100%', boxSizing: 'border-box' },
  formButtons: { display: 'flex', gap: '1rem', marginTop: '1rem' },
  orderActions: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' },
  shippingCost: { fontSize: '0.9rem', color: '#666', marginLeft: '0.5rem' },
  grandTotal: { fontSize: '1.1rem', color: '#2d5016', marginLeft: '0.5rem' },
  trackingInfo: { backgroundColor: '#f0f8ff', padding: '0.5rem 1rem', borderRadius: '0.5rem', marginTop: '0.5rem', fontSize: '0.9rem' },
  statusHistory: { marginTop: '0.5rem', fontSize: '0.85rem', color: '#888' },
  carriersSection: { backgroundColor: 'white', padding: '1.5rem', borderRadius: '1rem' },
  sectionHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' },
  carriersList: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' },
  carrierCard: { backgroundColor: '#f8f8f8', padding: '1rem', borderRadius: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  carrierInfo: { flex: 1 },
  carrierHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' },
  carrierName: { margin: 0, color: '#2d5016' },
  carrierDetail: { margin: '0.25rem 0', fontSize: '0.9rem' },
  carrierFees: { display: 'flex', gap: '1rem', marginTop: '0.5rem', fontSize: '0.85rem', color: '#666' },
  carrierActions: { display: 'flex', gap: '0.5rem', alignItems: 'center' },
  validationBadge: { padding: '0.25rem 0.5rem', borderRadius: '0.25rem', color: 'white', fontSize: '0.75rem', fontWeight: 'bold' },
  waitingText: { fontSize: '0.85rem', color: '#f39c12', fontStyle: 'italic' },
  label: { fontWeight: 'bold', color: '#333', marginBottom: '0.25rem' },
  shippingNote: { fontSize: '0.85rem', color: '#666', fontStyle: 'italic', marginTop: '0.5rem' },
  imageUploadSection: { display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  imageInput: { padding: '0.5rem', border: '1px dashed #ddd', borderRadius: '0.5rem', backgroundColor: '#f8f8f8' },
  imagePreview: { position: 'relative', display: 'inline-block', marginTop: '0.5rem' },
  previewImg: { width: '120px', height: '120px', objectFit: 'cover', borderRadius: '0.5rem', border: '1px solid #ddd' },
  removeImageBtn: { position: 'absolute', top: '-8px', right: '-8px', width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#e74c3c', color: 'white', border: 'none', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  carrierInfoBox: { backgroundColor: '#e8f5e9', padding: '1rem', borderRadius: '0.5rem', border: '2px solid #4a7c23', marginBottom: '1rem' },
  carrierAssigned: { backgroundColor: '#fff3e0', padding: '1rem', borderRadius: '0.5rem', border: '2px solid #ff9800', marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' },
};

function SellerSubscriptionModal({ user, onClose, onSuccess }: { user: any; onClose: () => void; onSuccess: () => void }) {
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'ORANGE_MONEY' | 'WAVE'>('ORANGE_MONEY');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/subscriptions/plans').then(r => r.json()).then(setPlans).catch(console.error);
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
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, amount: selectedPlan.price, provider: paymentMethod, plan: selectedPlan.id, phone }),
      });
      const result = await res.json();
      if (result.instructions) {
        alert(result.instructions);
      }
      setTimeout(() => onSuccess(), 2000);
    } catch (err: any) {
      alert(err.message || 'Erreur lors du paiement');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.modal}>
      <div style={{ ...styles.modalContent, maxWidth: '600px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2>⭐ Abonnement requis</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>✕</button>
        </div>
        <p style={{ color: '#666', marginBottom: '1.5rem' }}>
          Vous devez disposer d'un abonnement actif pour accéder à cette fonctionnalité.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
          {plans.map((plan: any) => (
            <div key={plan.id} onClick={() => setSelectedPlan(plan)} style={{ ...styles.shippingOption, ...(selectedPlan?.id === plan.id ? styles.shippingOptionSelected : {}) }}>
              <div>
                <strong>{plan.name}</strong>
                <span style={{ color: plan.price === 0 ? '#888' : '#27ae60', marginLeft: '0.5rem' }}>
                  {plan.price === 0 ? 'Gratuit' : `${new Intl.NumberFormat('fr-FR').format(plan.price)} FCFA / mois`}
                </span>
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
                  <input type="radio" name="paymentMethod" value="ORANGE_MONEY" checked={paymentMethod === 'ORANGE_MONEY'} onChange={() => setPaymentMethod('ORANGE_MONEY')} />
                  🟠 Orange Money
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input type="radio" name="paymentMethod" value="WAVE" checked={paymentMethod === 'WAVE'} onChange={() => setPaymentMethod('WAVE')} />
                  🔵 Wave
                </label>
              </div>
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={styles.label}>Numéro de téléphone</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+225 07 XX XX XX XX" style={{ ...styles.input, marginTop: '0.5rem' }} />
            </div>
          </>
        )}
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button onClick={handleSubscribe} disabled={loading || !selectedPlan} style={{ ...styles.btnPrimary, flex: 1, opacity: (!selectedPlan || loading) ? 0.5 : 1 }}>
            {loading ? 'Traitement...' : selectedPlan?.price === 0 ? 'Continuer' : 'Payer'}
          </button>
          <button onClick={onClose} style={{ ...styles.btnCancel, flex: 1 }}>Annuler</button>
        </div>
      </div>
    </div>
  );
}
