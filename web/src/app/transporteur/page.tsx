'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fetchCarrierProfile, fetchCarrierOrders, pickupOrder, deliverOrder, updateCarrier, submitDeliveryProof, uploadDeliveryProof, fetchUnreadNotifications, markAllNotificationsRead, markNotificationRead, fetchSubscription, CarrierOrder, Carrier, Notification } from '@/lib/api';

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

export default function CarrierDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [carrier, setCarrier] = useState<Carrier | null>(null);
  const [orders, setOrders] = useState<CarrierOrder[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'shipped' | 'delivered' | 'tarifs'>('pending');
  const [loading, setLoading] = useState(false);
  const [showEditTariffs, setShowEditTariffs] = useState(false);
  const [tariffs, setTariffs] = useState({
    baseFee: '',
    feePerKm: '',
    maxDistance: '',
  });
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<CarrierOrder | null>(null);
  const [deliveryProof, setDeliveryProof] = useState<string | null>(null);
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [showSubscription, setShowSubscription] = useState(false);
  const [subscriptionValid, setSubscriptionValid] = useState(false);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (!savedUser) {
      router.push('/');
      return;
    }
    const u = JSON.parse(savedUser);
    if (u.role !== 'CARRIER') {
      alert('Accès réservé aux transporteurs');
      router.push('/');
      return;
    }
    setUser(u);
  }, []);

  useEffect(() => {
    if (!user) return;
    loadCarrierData(user.id);
    checkUserSubscription(user.id);
    const interval = setInterval(() => loadCarrierData(user.id), 30000);
    return () => clearInterval(interval);
  }, [user]);

  const checkUserSubscription = async (userId: string) => {
    try {
      const sub = await fetchSubscription(userId);
      const isValid = sub.status === 'ACTIVE' && (!sub.expiresAt || new Date(sub.expiresAt) > new Date());
      setSubscriptionValid(isValid);
    } catch {
      setSubscriptionValid(false);
    }
  };

  const loadCarrierData = async (userId: string) => {
    try {
      const profile = await fetchCarrierProfile(userId);
      setCarrier(profile);
      setTariffs({
        baseFee: profile.baseFee?.toString() || '0',
        feePerKm: profile.feePerKm?.toString() || '0',
        maxDistance: (profile as any).maxDistance?.toString() || '50',
      });
      if (profile?.id) {
        const ords = await fetchCarrierOrders(profile.id);
        setOrders(ords);
      }
      const notifs = await fetchUnreadNotifications(userId);
      setNotifications(notifs);
    } catch (err: any) {
      console.error('Error loading carrier data:', err);
    }
  };

  const handlePickup = async (orderId: string) => {
    if (!subscriptionValid) {
      setShowSubscription(true);
      return;
    }
    if (!confirm('Confirmer la récupération du colis?')) return;
    setLoading(true);
    try {
      await pickupOrder(orderId);
      alert('Colis récupéré avec succès!');
      if (carrier?.id) {
        const ords = await fetchCarrierOrders(carrier.id);
        setOrders(ords);
      }
    } catch (err: any) {
      if (err.message?.includes('Abonnement requis')) {
        setShowSubscription(true);
      } else {
        alert(err.message || 'Erreur');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeliver = async (orderId: string) => {
    if (!subscriptionValid) {
      setShowSubscription(true);
      return;
    }
    const order = orders.find(o => o.id === orderId);
    if (order) {
      setSelectedOrder(order);
      setShowDeliveryModal(true);
    }
  };

  const handleConfirmDelivery = async () => {
    if (!selectedOrder) return;
    setLoading(true);
    try {
      let proofUrl: string | undefined = deliveryProof || undefined;
      if (deliveryProof && deliveryProof.startsWith('data:')) {
        const result = await uploadDeliveryProof(deliveryProof, 'delivery.jpg');
        proofUrl = result.url;
      }
      await submitDeliveryProof(selectedOrder.id, proofUrl, deliveryNotes || undefined, carrier?.id);
      await deliverOrder(selectedOrder.id);
      alert('Livraison confirmée!');
      setShowDeliveryModal(false);
      setDeliveryProof(null);
      setDeliveryNotes('');
      setSelectedOrder(null);
      if (carrier?.id) {
        const ords = await fetchCarrierOrders(carrier.id);
        setOrders(ords);
      }
    } catch (err: any) {
      if (err.message?.includes('Abonnement requis')) {
        setShowSubscription(true);
      } else {
        alert(err.message || 'Erreur');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setDeliveryProof(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleNotificationClick = async (notif: Notification) => {
    if (!notif.isRead) {
      await markNotificationRead(notif.id);
      const notifs = await fetchUnreadNotifications(user?.id);
      setNotifications(notifs);
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead(user?.id);
    setNotifications([]);
  };

  const handleSaveTariffs = async () => {
    if (!carrier) return;
    setLoading(true);
    try {
      const baseFee = parseFloat(tariffs.baseFee) || 0;
      const feePerKm = parseFloat(tariffs.feePerKm) || 0;
      const maxDistance = parseInt(tariffs.maxDistance) || 50;
      
      await updateCarrier(carrier.id, {
        baseFee,
        feePerKm,
        isActive: true,
      } as any);
      
      await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/carriers/${carrier.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxDistance }),
      });
      
      alert('Tarifs mis à jour!');
      setShowEditTariffs(false);
      loadCarrierData(user.id);
    } catch (err: any) {
      alert(err.message || 'Erreur lors de la mise à jour');
    } finally {
      setLoading(false);
    }
  };

  const calculateShipping = (distance: number) => {
    const base = parseFloat(tariffs.baseFee) || 0;
    const perKm = parseFloat(tariffs.feePerKm) || 0;
    const maxDist = parseInt(tariffs.maxDistance) || 50;
    
    if (distance > maxDist) {
      return null;
    }
    return base + (perKm * distance);
  };

  const filteredOrders = orders.filter(order => {
    if (activeTab === 'pending') return order.status === 'CONFIRMED';
    if (activeTab === 'shipped') return order.status === 'SHIPPED';
    if (activeTab === 'delivered') return order.status === 'DELIVERED';
    return true;
  });

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      CONFIRMED: '#3498db',
      SHIPPED: '#9b59b6',
      DELIVERED: '#27ae60',
    };
    const labels: Record<string, string> = {
      CONFIRMED: 'En attente récupération',
      SHIPPED: 'En cours de livraison',
      DELIVERED: 'Livré',
    };
    return (
      <span style={{ ...styles.statusBadge, backgroundColor: colors[status] || '#95a5a6' }}>
        {labels[status] || status}
      </span>
    );
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
    router.push('/');
  };

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.logo}>🚚 AGRIDirect Transporteur</h1>
        <div style={styles.headerRight}>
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
                    <button onClick={handleMarkAllRead} style={styles.markAllRead}>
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
                      onClick={() => handleNotificationClick(notif)}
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
          {carrier && (
            <span style={styles.carrierName}>{carrier.name}</span>
          )}
          <button onClick={logout} style={styles.btnOutline}>Déconnexion</button>
        </div>
      </header>

      {showSubscription && (
        <CarrierSubscriptionModal
          user={user}
          onClose={() => setShowSubscription(false)}
          onSuccess={() => {
            setShowSubscription(false);
            checkUserSubscription(user.id);
          }}
        />
      )}

      <div style={styles.statsBar}>
        <div style={styles.statItem}>
          <span style={styles.statNumber}>{orders.filter(o => o.status === 'CONFIRMED').length}</span>
          <span style={styles.statLabel}>À récupérer</span>
        </div>
        <div style={styles.statItem}>
          <span style={styles.statNumber}>{orders.filter(o => o.status === 'SHIPPED').length}</span>
          <span style={styles.statLabel}>En livraison</span>
        </div>
        <div style={styles.statItem}>
          <span style={styles.statNumber}>{orders.filter(o => o.status === 'DELIVERED').length}</span>
          <span style={styles.statLabel}>Livrés</span>
        </div>
      </div>

      <div style={styles.tabs}>
        <button
          style={{ ...styles.tab, ...(activeTab === 'pending' ? styles.tabActive : {}) }}
          onClick={() => setActiveTab('pending')}
        >
          À récupérer ({orders.filter(o => o.status === 'CONFIRMED').length})
        </button>
        <button
          style={{ ...styles.tab, ...(activeTab === 'shipped' ? styles.tabActive : {}) }}
          onClick={() => setActiveTab('shipped')}
        >
          En livraison ({orders.filter(o => o.status === 'SHIPPED').length})
        </button>
        <button
          style={{ ...styles.tab, ...(activeTab === 'delivered' ? styles.tabActive : {}) }}
          onClick={() => setActiveTab('delivered')}
        >
          Livrés ({orders.filter(o => o.status === 'DELIVERED').length})
        </button>
        <button
          style={{ ...styles.tab, ...(activeTab === 'tarifs' ? styles.tabActive : {}) }}
          onClick={() => setActiveTab('tarifs')}
        >
          💰 Mes Tarifs
        </button>
      </div>

      {activeTab === 'tarifs' ? (
        <div style={styles.tariffsSection}>
          <div style={styles.tariffsCard}>
            <h2 style={styles.tariffsTitle}>💰 Configuration de mes tarifs</h2>
            <p style={styles.tariffsDesc}>
              Définissez vos tarifs de livraison basés sur la distance. Les frais sont calculés automatiquement pour vos clients.
            </p>
            
            <div style={styles.tariffsForm}>
              <div style={styles.tariffGroup}>
                <label style={styles.tariffLabel}>Frais de base (FCFA)</label>
                <p style={styles.tariffHelp}>Frais fixes pour toute livraison (manipulation, carburant initial...)</p>
                <input
                  type="number"
                  value={tariffs.baseFee}
                  onChange={(e) => setTariffs({ ...tariffs, baseFee: e.target.value })}
                  style={styles.tariffInput}
                  min="0"
                  step="100"
                />
                <span style={styles.tariffCurrent}>Actuel: {formatPrice(parseFloat(tariffs.baseFee) || 0)}</span>
              </div>

              <div style={styles.tariffGroup}>
                <label style={styles.tariffLabel}>Prix par kilomètre (FCFA/km)</label>
                <p style={styles.tariffHelp}>Tarif au km parcouru pour la livraison</p>
                <input
                  type="number"
                  value={tariffs.feePerKm}
                  onChange={(e) => setTariffs({ ...tariffs, feePerKm: e.target.value })}
                  style={styles.tariffInput}
                  min="0"
                  step="10"
                />
                <span style={styles.tariffCurrent}>Actuel: {formatPrice(parseFloat(tariffs.feePerKm) || 0)}/km</span>
              </div>

              <div style={styles.tariffGroup}>
                <label style={styles.tariffLabel}>Distance maximale (km)</label>
                <p style={styles.tariffHelp}>Distance maximale que vous acceptez pour une livraison</p>
                <input
                  type="number"
                  value={tariffs.maxDistance}
                  onChange={(e) => setTariffs({ ...tariffs, maxDistance: e.target.value })}
                  style={styles.tariffInput}
                  min="1"
                  max="500"
                />
                <span style={styles.tariffCurrent}>Actuel: {tariffs.maxDistance} km</span>
              </div>
            </div>

            <div style={styles.tariffsPreview}>
              <h3 style={styles.previewTitle}>📊 Aperçu des tarifs</h3>
              <table style={styles.previewTable}>
                <thead>
                  <tr>
                    <th style={styles.previewTh}>Distance</th>
                    <th style={styles.previewTh}>Frais de livraison</th>
                  </tr>
                </thead>
                <tbody>
                  {[5, 10, 20, 30, 50].map(dist => {
                    const cost = calculateShipping(dist);
                    return (
                      <tr key={dist}>
                        <td style={styles.previewTd}>{dist} km</td>
                        <td style={styles.previewTd}>
                          {cost !== null ? (
                            <strong style={styles.previewCost}>{formatPrice(cost)}</strong>
                          ) : (
                            <span style={styles.previewUnavailable}>Non disponible</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p style={styles.previewFormula}>
                Formule: Frais de base + (Prix/km × Distance)
              </p>
              <p style={styles.previewFormula}>
                Exemple: {formatPrice(parseFloat(tariffs.baseFee) || 0)} + ({formatPrice(parseFloat(tariffs.feePerKm) || 0)} × 10 km) = {formatPrice((parseFloat(tariffs.baseFee) || 0) + ((parseFloat(tariffs.feePerKm) || 0) * 10))}
              </p>
            </div>

            <div style={styles.tariffsActions}>
              <button
                onClick={handleSaveTariffs}
                style={styles.btnSave}
                disabled={loading}
              >
                {loading ? 'Enregistrement...' : '💾 Enregistrer mes tarifs'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div style={styles.ordersList}>
          {filteredOrders.length === 0 ? (
            <div style={styles.empty}>
              <p>Aucune commande dans cette catégorie</p>
            </div>
          ) : (
            filteredOrders.map((order) => (
              <div key={order.id} style={styles.orderCard}>
                <div style={styles.orderHeader}>
                  <div>
                    <span style={styles.orderId}>Commande #{order.id.slice(-6).toUpperCase()}</span>
                    <span style={styles.orderDate}>{formatDate(order.createdAt)}</span>
                  </div>
                  {getStatusBadge(order.status)}
                </div>

                <div style={styles.orderBody}>
                  <div style={styles.pickupInfo}>
                    <h4 style={styles.sectionTitle}>🏭 Point de récupération (Vendeur)</h4>
                    {order.items[0]?.product?.seller && (
                      <>
                        <p><strong>{order.items[0].product.seller.name}</strong></p>
                        {order.items[0].product.seller.phone && <p>📞 {order.items[0].product.seller.phone}</p>}
                        {order.items[0].product.seller.address && <p>📍 {order.items[0].product.seller.address}</p>}
                      </>
                    )}
                    {order.items.length > 1 && (
                      <p style={{ fontSize: '0.85rem', color: '#666', marginTop: '0.25rem' }}>
                        + {order.items.length - 1} autre(s) vendeur(s)
                      </p>
                    )}
                  </div>

                  <div style={styles.buyerInfo}>
                    <h4 style={styles.sectionTitle}>Destinataire</h4>
                    <p><strong>{order.buyer.name || 'Client'}</strong></p>
                    <p>📧 {order.buyer.email}</p>
                    {order.buyer.phone && <p>📞 {order.buyer.phone}</p>}
                    {order.buyer.address && <p>📍 {order.buyer.address}</p>}
                  </div>

                  <div style={styles.deliveryInfo}>
                    <h4 style={styles.sectionTitle}>Livraison</h4>
                    {order.trackingNumber && (
                      <p>📦 Suivi: <strong>{order.trackingNumber}</strong></p>
                    )}
                    <p>Adresse: {order.shippingAddress || 'Non spécifiée'}</p>
                    {order.notes && <p style={styles.notes}>Note: {order.notes}</p>}
                  </div>
                </div>

                <div style={styles.orderItems}>
                  <h4 style={styles.sectionTitle}>Contenu ({order.items.length} article(s))</h4>
                  {order.items.slice(0, 3).map((item) => (
                    <div key={item.id} style={styles.itemRow}>
                      <span>{item.product?.name} x{item.quantity}</span>
                      <span>{formatPrice(item.price * item.quantity)}</span>
                    </div>
                  ))}
                  {order.items.length > 3 && (
                    <p style={styles.moreItems}>+ {order.items.length - 3} autre(s) article(s)</p>
                  )}
                </div>

                <div style={styles.orderFooter}>
                  <div style={styles.totals}>
                    <div style={styles.totalRow}>
                      <span>Sous-total:</span>
                      <span>{formatPrice(order.subtotal || 0)}</span>
                    </div>
                    <div style={styles.totalRow}>
                      <span>Livraison:</span>
                      <span>{formatPrice(order.shippingCost || 0)}</span>
                    </div>
                    <div style={{ ...styles.totalRow, fontWeight: 'bold', fontSize: '1.1rem' }}>
                      <span>Total:</span>
                      <span style={styles.totalAmount}>
                        {formatPrice((order.subtotal || 0) + (order.shippingCost || 0))}
                      </span>
                    </div>
                  </div>

                  <div style={styles.actions}>
                    {order.status === 'CONFIRMED' && (
                      <button
                        onClick={() => handlePickup(order.id)}
                        style={styles.btnPickup}
                        disabled={loading}
                      >
                        {loading ? '...' : '✓ Récupérer le colis'}
                      </button>
                    )}
                    {order.status === 'SHIPPED' && (
                      <button
                        onClick={() => handleDeliver(order.id)}
                        style={styles.btnDeliver}
                        disabled={loading}
                      >
                        {loading ? '...' : '✓ Confirmer la livraison'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function CarrierSubscriptionModal({ user, onClose, onSuccess }: { user: any; onClose: () => void; onSuccess: () => void }) {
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
    <div style={styles.modalOverlay}>
      <div style={{ ...styles.modalContent, maxWidth: '600px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2>⭐ Abonnement requis</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>✕</button>
        </div>
        <p style={{ color: '#666', marginBottom: '1.5rem' }}>
          Vous devez disposer d'un abonnement actif pour accéder à cette fonctionnalité de transporteur.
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

const styles: { [key: string]: React.CSSProperties } = {
  container: { minHeight: '100vh', backgroundColor: '#f5f5f0' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem', backgroundColor: '#2c3e50', color: 'white' },
  logo: { fontSize: '1.5rem', fontWeight: 'bold', margin: 0 },
  headerRight: { display: 'flex', gap: '1rem', alignItems: 'center' },
  carrierName: { color: '#3498db', fontWeight: 'bold' },
  btnOutline: { padding: '0.5rem 1rem', backgroundColor: 'transparent', color: 'white', border: '1px solid white', borderRadius: '0.5rem', cursor: 'pointer' },
  notificationBell: { position: 'relative', fontSize: '1.5rem', background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem' },
  notificationBadge: { position: 'absolute', top: 0, right: 0, backgroundColor: '#e74c3c', color: 'white', borderRadius: '50%', fontSize: '0.75rem', padding: '0.15rem 0.4rem', fontWeight: 'bold' },
  notificationDropdown: { position: 'absolute', top: '100%', right: 0, width: '320px', backgroundColor: 'white', borderRadius: '0.5rem', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 1000, maxHeight: '400px', overflowY: 'auto' },
  notificationHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', borderBottom: '1px solid #eee', fontWeight: 'bold', color: '#2c3e50' },
  markAllRead: { fontSize: '0.8rem', color: '#3498db', background: 'none', border: 'none', cursor: 'pointer' },
  noNotifications: { padding: '2rem', textAlign: 'center', color: '#888' },
  notificationItem: { padding: '1rem', borderBottom: '1px solid #eee', cursor: 'pointer' },
  notificationTitle: { fontWeight: 'bold', color: '#2c3e50', marginBottom: '0.25rem' },
  notificationMessage: { fontSize: '0.9rem', color: '#666', marginBottom: '0.25rem' },
  notificationTime: { fontSize: '0.8rem', color: '#999' },
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 },
  modal: { backgroundColor: 'white', borderRadius: '1rem', padding: '2rem', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto' },
  modalTitle: { margin: '0 0 0.5rem 0', color: '#2c3e50' },
  modalOrderId: { color: '#666', marginBottom: '1.5rem' },
  modalSection: { marginBottom: '1.5rem' },
  modalLabel: { fontWeight: 'bold', color: '#2c3e50', display: 'block', marginBottom: '0.5rem' },
  modalHelp: { fontSize: '0.9rem', color: '#888', margin: '0 0 0.75rem 0' },
  fileInput: { width: '100%', padding: '0.75rem', border: '2px dashed #ddd', borderRadius: '0.5rem', cursor: 'pointer' },
  previewContainer: { position: 'relative', marginTop: '1rem' },
  previewImage: { width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '0.5rem' },
  removeImage: { position: 'absolute', top: '0.5rem', right: '0.5rem', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', fontSize: '1rem' },
  notesInput: { width: '100%', padding: '0.75rem', border: '2px solid #ddd', borderRadius: '0.5rem', fontSize: '1rem', resize: 'vertical' },
  modalActions: { display: 'flex', gap: '1rem', justifyContent: 'flex-end' },
  cancelBtn: { padding: '0.75rem 1.5rem', backgroundColor: '#95a5a6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' },
  confirmBtn: { padding: '0.75rem 1.5rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 'bold' },
  statsBar: { display: 'flex', justifyContent: 'center', gap: '3rem', padding: '1.5rem', backgroundColor: 'white', borderBottom: '1px solid #ddd' },
  statItem: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
  statNumber: { fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' },
  statLabel: { fontSize: '0.9rem', color: '#666' },
  tabs: { display: 'flex', justifyContent: 'center', gap: '0.5rem', padding: '1rem', backgroundColor: 'white', flexWrap: 'wrap' },
  tab: { padding: '0.75rem 1.5rem', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', backgroundColor: '#ecf0f1', color: '#666', fontSize: '0.95rem' },
  tabActive: { backgroundColor: '#3498db', color: 'white' },
  tariffsSection: { maxWidth: '800px', margin: '2rem auto', padding: '0 1rem' },
  tariffsCard: { backgroundColor: 'white', borderRadius: '1rem', padding: '2rem', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  tariffsTitle: { margin: '0 0 0.5rem 0', color: '#2c3e50', fontSize: '1.5rem' },
  tariffsDesc: { color: '#666', marginBottom: '2rem', lineHeight: '1.6' },
  tariffsForm: { display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '2rem' },
  tariffGroup: { display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  tariffLabel: { fontWeight: 'bold', color: '#2c3e50', fontSize: '1.1rem' },
  tariffHelp: { margin: '0', fontSize: '0.9rem', color: '#888' },
  tariffInput: { padding: '0.75rem', fontSize: '1.1rem', border: '2px solid #ddd', borderRadius: '0.5rem', width: '100%', maxWidth: '300px' },
  tariffCurrent: { fontSize: '0.85rem', color: '#888' },
  tariffsPreview: { backgroundColor: '#f8f9fa', padding: '1.5rem', borderRadius: '0.5rem', marginBottom: '1.5rem' },
  previewTitle: { margin: '0 0 1rem 0', color: '#2c3e50' },
  previewTable: { width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' },
  previewTh: { textAlign: 'left', padding: '0.75rem', borderBottom: '2px solid #ddd', color: '#666' },
  previewTd: { padding: '0.75rem', borderBottom: '1px solid #eee' },
  previewCost: { color: '#27ae60' },
  previewUnavailable: { color: '#e74c3c', fontStyle: 'italic' },
  previewFormula: { margin: '0.5rem 0', fontSize: '0.9rem', color: '#666', fontFamily: 'monospace' },
  tariffsActions: { display: 'flex', justifyContent: 'flex-end' },
  btnSave: { padding: '1rem 2rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold' },
  ordersList: { maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' },
  empty: { textAlign: 'center', padding: '3rem', backgroundColor: 'white', borderRadius: '1rem' },
  orderCard: { backgroundColor: 'white', borderRadius: '1rem', padding: '1.5rem', marginBottom: '1rem', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  orderHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid #eee' },
  orderId: { fontWeight: 'bold', color: '#333', fontSize: '1.1rem' },
  orderDate: { display: 'block', color: '#666', fontSize: '0.85rem', marginTop: '0.25rem' },
  statusBadge: { padding: '0.3rem 0.8rem', borderRadius: '0.5rem', color: 'white', fontSize: '0.85rem', fontWeight: 'bold' },
  orderBody: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '1rem' },
  pickupInfo: { backgroundColor: '#fff3cd', padding: '1rem', borderRadius: '0.5rem', border: '2px solid #ffc107' },
  buyerInfo: { backgroundColor: '#f8f8f8', padding: '1rem', borderRadius: '0.5rem' },
  deliveryInfo: { backgroundColor: '#f8f8f8', padding: '1rem', borderRadius: '0.5rem' },
  sectionTitle: { margin: '0 0 0.5rem 0', color: '#2c3e50', fontSize: '0.95rem' },
  notes: { fontStyle: 'italic', color: '#666', fontSize: '0.9rem', marginTop: '0.5rem' },
  orderItems: { marginBottom: '1rem' },
  itemRow: { display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #eee' },
  moreItems: { color: '#666', fontSize: '0.9rem', fontStyle: 'italic' },
  orderFooter: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '1rem', borderTop: '2px solid #ddd', flexWrap: 'wrap', gap: '1rem' },
  totals: { display: 'flex', flexDirection: 'column', gap: '0.25rem' },
  totalRow: { display: 'flex', justifyContent: 'space-between', gap: '2rem', fontSize: '0.95rem' },
  totalAmount: { color: '#e67e22' },
  actions: { display: 'flex', gap: '0.5rem' },
  btnPickup: { padding: '0.75rem 1.5rem', backgroundColor: '#3498db', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold' },
  btnDeliver: { padding: '0.75rem 1.5rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold' },
  modalContent: { backgroundColor: 'white', borderRadius: '1rem', padding: '2rem', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto' },
  shippingOption: { padding: '1rem', border: '2px solid #ddd', borderRadius: '0.5rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  shippingOptionSelected: { borderColor: '#27ae60', backgroundColor: '#f0fff4' },
  label: { fontWeight: 'bold', color: '#2c3e50', display: 'block', marginBottom: '0.5rem' },
  input: { width: '100%', padding: '0.75rem', fontSize: '1rem', border: '2px solid #ddd', borderRadius: '0.5rem' },
  btnPrimary: { padding: '1rem 2rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold' },
  btnCancel: { padding: '1rem 2rem', backgroundColor: '#95a5a6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '1rem' },
};
