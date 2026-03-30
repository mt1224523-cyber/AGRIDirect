const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface User {
  id: string;
  email: string;
  name?: string;
  role: string;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  image?: string;
  _count?: { products: number };
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  unit: string;
  stock: number;
  image?: string;
  sellerId: string;
  seller?: { id: string; name?: string; role?: string; phone?: string; address?: string };
  categoryId: string;
  category?: Category;
}

export interface CartItem {
  id: string;
  quantity: number;
  product: Product;
}

export interface Order {
  id: string;
  status: string;
  total: number;
  subtotal?: number;
  shippingCost?: number;
  shippingAddress?: string;
  trackingNumber?: string;
  carrier?: Carrier;
  items: { id: string; quantity: number; price: number; product: Product }[];
  createdAt: string;
  statusHistory?: { id: string; status: string; note?: string; createdAt: string }[];
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await fetch(`${API_URL}/api/categories`);
  return res.json();
}

export async function fetchProducts(categoryId?: string, search?: string): Promise<Product[]> {
  const params = new URLSearchParams();
  if (categoryId) params.set('categoryId', categoryId);
  if (search) params.set('search', search);
  const res = await fetch(`${API_URL}/api/products?${params}`);
  return res.json();
}

export async function fetchProduct(id: string): Promise<Product> {
  const res = await fetch(`${API_URL}/api/products/${id}`);
  return res.json();
}

export async function login(email: string, password: string): Promise<User> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function register(email: string, password: string, name: string, role: string = 'BUYER', phone?: string, address?: string): Promise<User> {
  const res = await fetch(`${API_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name, role, phone, address }),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function fetchCart(userId: string): Promise<CartItem[]> {
  const res = await fetch(`${API_URL}/api/cart?userId=${userId}`);
  return res.json();
}

export async function addToCart(userId: string, productId: string, quantity: number = 1): Promise<CartItem> {
  const res = await fetch(`${API_URL}/api/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, productId, quantity }),
  });
  return res.json();
}

export async function removeFromCart(id: string): Promise<void> {
  await fetch(`${API_URL}/api/cart/${id}`, { method: 'DELETE' });
}

export async function updateCartItem(id: string, quantity: number): Promise<CartItem> {
  const res = await fetch(`${API_URL}/api/cart/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quantity }),
  });
  return res.json();
}

export async function createOrder(buyerId: string, shippingAddress: string, notes: string, items: { productId: string; quantity: number }[], shippingCost: number = 0, carrierId?: string): Promise<Order> {
  const res = await fetch(`${API_URL}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buyerId, shippingAddress, notes, items, shippingCost, carrierId }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Erreur lors de la commande');
  }
  return res.json();
}

export async function fetchOrders(userId: string): Promise<Order[]> {
  const res = await fetch(`${API_URL}/api/orders?userId=${userId}`);
  return res.json();
}

export interface SellerOrder {
  id: string;
  status: string;
  total: number;
  subtotal?: number;
  shippingCost?: number;
  shippingAddress: string | null;
  notes: string | null;
  trackingNumber?: string;
  carrier?: Carrier;
  createdAt: string;
  buyer: { id: string; name: string | null; email: string; phone: string | null; address: string | null };
  items: { id: string; quantity: number; price: number; product: Product }[];
}

export async function fetchSellerOrders(sellerId: string): Promise<SellerOrder[]> {
  const res = await fetch(`${API_URL}/api/seller/orders?sellerId=${sellerId}`);
  return res.json();
}

export async function updateOrderStatus(orderId: string, status: string, sellerId?: string): Promise<SellerOrder> {
  const res = await fetch(`${API_URL}/api/orders/${orderId}/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, sellerId }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Erreur');
  }
  return res.json();
}

export async function fetchSellerProducts(sellerId: string): Promise<Product[]> {
  const res = await fetch(`${API_URL}/api/products?sellerId=${sellerId}`);
  return res.json();
}

export async function createProduct(data: { name: string; description: string; price: number; unit: string; stock: number; categoryId: string; sellerId: string; image?: string }): Promise<Product> {
  const res = await fetch(`${API_URL}/api/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function updateProduct(id: string, data: Partial<Product>): Promise<Product> {
  const res = await fetch(`${API_URL}/api/products/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function deleteProduct(id: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/products/${id}`, { method: 'DELETE' });
  if (!res.ok) throw await res.json();
}

export async function updateUser(id: string, data: { name?: string; phone?: string; address?: string; notifyEmail?: boolean }): Promise<User> {
  const res = await fetch(`${API_URL}/api/users/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export interface Carrier {
  id: string;
  name: string;
  code: string;
  phone?: string;
  email?: string;
  baseFee: number;
  feePerKm: number;
  maxDistance: number;
  isActive: boolean;
  isValidated: boolean;
  userId?: string;
}

export async function fetchCarriers(): Promise<Carrier[]> {
  const res = await fetch(`${API_URL}/api/carriers`);
  return res.json();
}

export async function createCarrier(data: { name: string; code: string; phone?: string; email?: string; baseFee?: number; feePerKm?: number; maxDistance?: number }): Promise<Carrier> {
  const res = await fetch(`${API_URL}/api/carriers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function updateCarrier(id: string, data: Partial<Carrier>): Promise<Carrier> {
  const res = await fetch(`${API_URL}/api/carriers/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function deleteCarrier(id: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/carriers/${id}`, { method: 'DELETE' });
  if (!res.ok) throw await res.json();
}

export async function validateCarrier(id: string): Promise<Carrier> {
  const res = await fetch(`${API_URL}/api/carriers/${id}/validate`, {
    method: 'PUT',
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function rejectCarrier(id: string): Promise<Carrier> {
  const res = await fetch(`${API_URL}/api/carriers/${id}/reject`, {
    method: 'PUT',
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function calculateShipping(distance: number = 10): Promise<{ carrier: Carrier; cost: number; available: boolean }[]> {
  const res = await fetch(`${API_URL}/api/shipping/calculate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ distance }),
  });
  return res.json();
}

export interface OrderStatusHistory {
  id: string;
  status: string;
  note?: string;
  createdAt: string;
}

export interface FullOrder extends Order {
  carrier?: Carrier;
  subtotal: number;
  shippingCost: number;
  trackingNumber?: string;
  statusHistory: OrderStatusHistory[];
}

export async function cancelOrder(orderId: string, reason?: string): Promise<FullOrder> {
  const res = await fetch(`${API_URL}/api/orders/${orderId}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function updateOrderShipping(orderId: string, data: { trackingNumber?: string; carrierId?: string }): Promise<FullOrder> {
  const res = await fetch(`${API_URL}/api/orders/${orderId}/shipping`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export interface CarrierOrder extends FullOrder {
  buyer: { id: string; name?: string; email: string; phone?: string; address?: string };
  notes?: string | null;
}

export async function fetchCarrierOrders(carrierId: string): Promise<CarrierOrder[]> {
  const res = await fetch(`${API_URL}/api/carrier/orders?carrierId=${carrierId}`);
  return res.json();
}

export async function fetchCarrierProfile(userId: string): Promise<Carrier> {
  const res = await fetch(`${API_URL}/api/carrier/profile?userId=${userId}`);
  return res.json();
}

export async function pickupOrder(orderId: string): Promise<CarrierOrder> {
  const res = await fetch(`${API_URL}/api/carrier/orders/${orderId}/pickup`, {
    method: 'PUT',
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function deliverOrder(orderId: string, proofImage?: string): Promise<CarrierOrder> {
  const res = await fetch(`${API_URL}/api/carrier/orders/${orderId}/deliver`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ proofImage }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Erreur');
  }
  return res.json();
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  data?: string;
  createdAt: string;
}

export async function fetchNotifications(userId: string): Promise<Notification[]> {
  const res = await fetch(`${API_URL}/api/notifications?userId=${userId}`);
  return res.json();
}

export async function fetchUnreadNotifications(userId: string): Promise<Notification[]> {
  const res = await fetch(`${API_URL}/api/notifications/unread?userId=${userId}`);
  return res.json();
}

export async function markNotificationRead(id: string): Promise<void> {
  await fetch(`${API_URL}/api/notifications/${id}/read`, { method: 'PUT' });
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await fetch(`${API_URL}/api/notifications/read-all`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
}

export async function uploadDeliveryProof(base64: string, filename: string): Promise<{ url: string }> {
  const res = await fetch(`${API_URL}/api/upload/base64`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: base64, filename }),
  });
  return res.json();
}

export async function submitDeliveryProof(orderId: string, deliveryProof?: string, deliveryNotes?: string, carrierId?: string): Promise<CarrierOrder> {
  const res = await fetch(`${API_URL}/api/orders/${orderId}/delivery`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deliveryProof, deliveryNotes, carrierId }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || 'Erreur');
  }
  return res.json();
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  duration: number | null;
}

export interface Subscription {
  id: string;
  userId: string;
  plan: string;
  paymentMethod?: string;
  status: string;
  expiresAt?: string;
}

export interface PaymentTransaction {
  id: string;
  type: string;
  provider: string;
  amount: number;
  currency: string;
  status: string;
  merchantRef: string;
  createdAt: string;
}

export async function fetchSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  const res = await fetch(`${API_URL}/api/subscriptions/plans`);
  return res.json();
}

export async function fetchSubscription(userId: string): Promise<Subscription> {
  const res = await fetch(`${API_URL}/api/subscriptions/${userId}`);
  return res.json();
}

export async function initiatePayment(userId: string, amount: number, provider: string, plan: string, phone?: string): Promise<{
  transaction: PaymentTransaction;
  subscription: Subscription;
  checkoutUrl?: string;
  merchantRef: string;
  instructions: string;
}> {
  const res = await fetch(`${API_URL}/api/payments/initiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, amount, provider, plan, phone }),
  });
  if (!res.ok) throw await res.json();
  return res.json();
}

export async function confirmPayment(merchantRef: string, otpCode?: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_URL}/api/payments/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ merchantRef, otpCode }),
  });
  return res.json();
}

export async function fetchPaymentHistory(userId: string): Promise<PaymentTransaction[]> {
  const res = await fetch(`${API_URL}/api/payments/history?userId=${userId}`);
  return res.json();
}

export interface AdminPaymentTransaction extends PaymentTransaction {
  user: { id: string; name?: string; email: string; phone?: string };
}

export interface AdminStats {
  pendingPayments: number;
  completedPayments: number;
  totalRevenue: number;
}

export async function fetchPendingPayments(): Promise<AdminPaymentTransaction[]> {
  const res = await fetch(`${API_URL}/api/admin/pending-payments`);
  return res.json();
}

export async function fetchAllPayments(): Promise<AdminPaymentTransaction[]> {
  const res = await fetch(`${API_URL}/api/admin/all-payments`);
  return res.json();
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const res = await fetch(`${API_URL}/api/admin/stats`);
  return res.json();
}

export async function confirmPaymentAdmin(transactionId: string, adminNote?: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_URL}/api/admin/confirm-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transactionId, adminNote }),
  });
  return res.json();
}

export async function rejectPaymentAdmin(transactionId: string, reason?: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_URL}/api/admin/reject-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transactionId, reason }),
  });
  return res.json();
}
