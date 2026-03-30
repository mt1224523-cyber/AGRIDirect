'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fetchPendingPayments, fetchAllPayments, fetchAdminStats, confirmPaymentAdmin, rejectPaymentAdmin, AdminPaymentTransaction, AdminStats } from '@/lib/api';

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

export default function AdminDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pendingPayments, setPendingPayments] = useState<AdminPaymentTransaction[]>([]);
  const [allPayments, setAllPayments] = useState<AdminPaymentTransaction[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');
  const [loading, setLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState<string | null>(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (!savedUser) {
      router.push('/');
      return;
    }
    const u = JSON.parse(savedUser);
    if (u.role !== 'ADMIN') {
      alert('Accès réservé aux administrateurs');
      router.push('/');
      return;
    }
    setUser(u);
  }, []);

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

  const loadData = async () => {
    try {
      const [statsData, pending, all] = await Promise.all([
        fetchAdminStats(),
        fetchPendingPayments(),
        fetchAllPayments(),
      ]);
      setStats(statsData);
      setPendingPayments(pending);
      setAllPayments(all);
    } catch (err) {
      console.error('Error loading data:', err);
    }
  };

  const handleConfirm = async (transactionId: string) => {
    if (!confirm('Confirmer ce paiement ?')) return;
    setLoading(true);
    try {
      await confirmPaymentAdmin(transactionId);
      alert('Paiement confirmé avec succès');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (transactionId: string) => {
    if (!rejectReason.trim()) {
      alert('Veuillez entrer une raison');
      return;
    }
    setLoading(true);
    try {
      await rejectPaymentAdmin(transactionId, rejectReason);
      alert('Paiement refusé');
      setShowRejectModal(null);
      setRejectReason('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
    router.push('/');
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: '#f39c12',
      COMPLETED: '#27ae60',
      REJECTED: '#e74c3c',
      CANCELLED: '#95a5a6',
    };
    const labels: Record<string, string> = {
      PENDING: 'En attente',
      COMPLETED: 'Confirmé',
      REJECTED: 'Refusé',
      CANCELLED: 'Annulé',
    };
    return (
      <span style={{ ...styles.statusBadge, backgroundColor: colors[status] || '#95a5a6' }}>
        {labels[status] || status}
      </span>
    );
  };

  const displayedPayments = activeTab === 'pending' ? pendingPayments : allPayments;

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.logo}>⚙️ AGRIDirect Administration</h1>
        <div style={styles.headerRight}>
          <span style={styles.userName}>{user?.name || 'Admin'}</span>
          <button onClick={logout} style={styles.btnOutline}>Déconnexion</button>
        </div>
      </header>

      {stats && (
        <div style={styles.statsBar}>
          <div style={styles.statCard}>
            <div style={{ ...styles.statNumber, color: '#f39c12' }}>{stats.pendingPayments}</div>
            <div style={styles.statLabel}>Paiements en attente</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statNumber, color: '#27ae60' }}>{stats.completedPayments}</div>
            <div style={styles.statLabel}>Paiements confirmés</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statNumber, color: '#3498db' }}>{formatPrice(stats.totalRevenue)}</div>
            <div style={styles.statLabel}>Revenus totaux</div>
          </div>
        </div>
      )}

      <div style={styles.tabs}>
        <button
          style={{ ...styles.tab, ...(activeTab === 'pending' ? styles.tabActive : {}) }}
          onClick={() => setActiveTab('pending')}
        >
          En attente ({pendingPayments.length})
        </button>
        <button
          style={{ ...styles.tab, ...(activeTab === 'all' ? styles.tabActive : {}) }}
          onClick={() => setActiveTab('all')}
        >
          Tous les paiements
        </button>
      </div>

      <div style={styles.content}>
        {displayedPayments.length === 0 ? (
          <div style={styles.empty}>
            <p>Aucun paiement {activeTab === 'pending' ? 'en attente' : ''}</p>
          </div>
        ) : (
          <div style={styles.table}>
            <div style={styles.tableHeader}>
              <div style={{ ...styles.tableCell, flex: 0.5 }}>Date</div>
              <div style={{ ...styles.tableCell, flex: 1 }}>Utilisateur</div>
              <div style={{ ...styles.tableCell, flex: 0.7 }}>Référence</div>
              <div style={{ ...styles.tableCell, flex: 0.7 }}>Montant</div>
              <div style={{ ...styles.tableCell, flex: 0.5 }}>Méthode</div>
              <div style={{ ...styles.tableCell, flex: 0.5 }}>Statut</div>
              <div style={{ ...styles.tableCell, flex: 1 }}>Actions</div>
            </div>
            {displayedPayments.map((payment) => (
              <div key={payment.id} style={styles.tableRow}>
                <div style={{ ...styles.tableCell, flex: 0.5 }}>{formatDate(payment.createdAt)}</div>
                <div style={{ ...styles.tableCell, flex: 1 }}>
                  <div><strong>{payment.user?.name || 'N/A'}</strong></div>
                  <div style={{ fontSize: '0.8rem', color: '#666' }}>{payment.user?.email}</div>
                  {payment.user?.phone && <div style={{ fontSize: '0.8rem', color: '#666' }}>📞 {payment.user.phone}</div>}
                </div>
                <div style={{ ...styles.tableCell, flex: 0.7, fontFamily: 'monospace', fontSize: '0.85rem' }}>
                  {payment.merchantRef}
                </div>
                <div style={{ ...styles.tableCell, flex: 0.7, fontWeight: 'bold', color: '#27ae60' }}>
                  {formatPrice(payment.amount)}
                </div>
                <div style={{ ...styles.tableCell, flex: 0.5 }}>
                  {payment.provider === 'ORANGE_MONEY' ? '🟠 Orange' : '🔵 Wave'}
                </div>
                <div style={{ ...styles.tableCell, flex: 0.5 }}>
                  {getStatusBadge(payment.status)}
                </div>
                <div style={{ ...styles.tableCell, flex: 1 }}>
                  {payment.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => handleConfirm(payment.id)}
                        disabled={loading}
                        style={styles.btnConfirm}
                      >
                        ✓ Confirmer
                      </button>
                      <button
                        onClick={() => setShowRejectModal(payment.id)}
                        style={styles.btnReject}
                      >
                        ✕ Refuser
                      </button>
                    </div>
                  )}
                  {payment.status !== 'PENDING' && (
                    <span style={{ color: '#888', fontSize: '0.85rem' }}>-</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showRejectModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <h2 style={styles.modalTitle}>Refuser le paiement</h2>
            <p style={{ marginBottom: '1rem', color: '#666' }}>
              Entrez la raison du refus (sera communiquée à l&apos;utilisateur) :
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex: Paiement non reçu, montant incorrect..."
              style={styles.textarea}
              rows={3}
            />
            <div style={styles.modalActions}>
              <button
                onClick={() => {
                  setShowRejectModal(null);
                  setRejectReason('');
                }}
                style={styles.btnCancel}
              >
                Annuler
              </button>
              <button
                onClick={() => handleReject(showRejectModal)}
                disabled={loading}
                style={styles.btnReject}
              >
                {loading ? 'Traitement...' : 'Refuser'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  container: { minHeight: '100vh', backgroundColor: '#f5f5f0' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem', backgroundColor: '#2c3e50', color: 'white' },
  logo: { fontSize: '1.5rem', fontWeight: 'bold', margin: 0 },
  headerRight: { display: 'flex', gap: '1rem', alignItems: 'center' },
  userName: { color: '#3498db', fontWeight: 'bold' },
  btnOutline: { padding: '0.5rem 1rem', backgroundColor: 'transparent', color: 'white', border: '1px solid white', borderRadius: '0.5rem', cursor: 'pointer' },
  statsBar: { display: 'flex', justifyContent: 'center', gap: '2rem', padding: '1.5rem', backgroundColor: 'white', borderBottom: '1px solid #ddd' },
  statCard: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '1rem 2rem', backgroundColor: '#f8f9fa', borderRadius: '0.5rem' },
  statNumber: { fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' },
  statLabel: { fontSize: '0.9rem', color: '#666' },
  tabs: { display: 'flex', justifyContent: 'center', gap: '0.5rem', padding: '1rem', backgroundColor: 'white' },
  tab: { padding: '0.75rem 1.5rem', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', backgroundColor: '#ecf0f1', color: '#666', fontSize: '0.95rem' },
  tabActive: { backgroundColor: '#3498db', color: 'white' },
  content: { maxWidth: '1400px', margin: '2rem auto', padding: '0 1rem' },
  empty: { textAlign: 'center', padding: '3rem', backgroundColor: 'white', borderRadius: '1rem' },
  table: { backgroundColor: 'white', borderRadius: '1rem', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },
  tableHeader: { display: 'flex', padding: '1rem', backgroundColor: '#34495e', color: 'white', fontWeight: 'bold', fontSize: '0.9rem' },
  tableRow: { display: 'flex', padding: '1rem', borderBottom: '1px solid #eee', alignItems: 'center' },
  tableCell: { padding: '0 0.5rem', fontSize: '0.9rem' },
  statusBadge: { padding: '0.25rem 0.75rem', borderRadius: '1rem', color: 'white', fontSize: '0.8rem', fontWeight: 'bold' },
  btnConfirm: { padding: '0.5rem 1rem', backgroundColor: '#27ae60', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' },
  btnReject: { padding: '0.5rem 1rem', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' },
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 },
  modal: { backgroundColor: 'white', borderRadius: '1rem', padding: '2rem', width: '90%', maxWidth: '500px' },
  modalTitle: { margin: '0 0 1rem 0', color: '#2c3e50' },
  textarea: { width: '100%', padding: '0.75rem', fontSize: '1rem', border: '2px solid #ddd', borderRadius: '0.5rem', resize: 'vertical', marginBottom: '1rem' },
  modalActions: { display: 'flex', gap: '1rem', justifyContent: 'flex-end' },
  btnCancel: { padding: '0.75rem 1.5rem', backgroundColor: '#95a5a6', color: 'white', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' },
};
