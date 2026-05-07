import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from '@prisma/client';
import { randomBytes, pbkdf2Sync } from 'crypto';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const newHash = pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return hash === newHash;
}

const prisma = new PrismaClient();

const fastify = Fastify({
  logger: true,
});

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'En attente',
  CONFIRMED: 'Confirmée',
  SHIPPED: 'Expédiée',
  DELIVERED: 'Livrée',
  CANCELLED: 'Annulée',
};

async function checkSubscription(userId: string): Promise<{ valid: boolean; subscription: any }> {
  const subscription = await prisma.subscription.findUnique({ where: { userId } });
  
  if (!subscription) {
    return { valid: false, subscription: null };
  }
  
  if (subscription.status === 'ACTIVE' && subscription.expiresAt && new Date(subscription.expiresAt) > new Date()) {
    return { valid: true, subscription };
  }
  
  return { valid: false, subscription };
}

async function sendEmailNotification(to: string, subject: string, body: string) {
  console.log(`[EMAIL] To: ${to}`);
  console.log(`[EMAIL] Subject: ${subject}`);
  console.log(`[EMAIL] Body: ${body}`);
  console.log('[EMAIL] ---');
  return true;
}

async function notifyOrderStatusChange(order: any) {
  if (!order.buyer?.notifyEmail && !order.buyer?.email) return;
  
  const statusLabel = STATUS_LABELS[order.status] || order.status;
  let message = `Votre commande #${order.id.slice(-8).toUpperCase()} est maintenant: ${statusLabel}`;
  
  if (order.status === 'SHIPPED' && order.trackingNumber) {
    message += `\n\nNuméro de suivi: ${order.trackingNumber}`;
    if (order.carrier) {
      message += `\nTransporteur: ${order.carrier.name}`;
    }
  }
  
  await sendEmailNotification(
    order.buyer.email,
    `AGRIDirect - Commande ${statusLabel}`,
    message
  );
  
  await createInAppNotification(order.buyerId, 'ORDER_STATUS', `Commande ${statusLabel}`, message, { orderId: order.id });
}

async function createInAppNotification(userId: string, type: string, title: string, message: string, data?: any) {
  return prisma.notification.create({
    data: {
      userId,
      type,
      title,
      message,
      data: data ? JSON.stringify(data) : null,
    },
  });
}

async function sendSmsNotification(phone: string, message: string) {
  console.log(`[SMS] To: ${phone}`);
  console.log(`[SMS] Message: ${message}`);
  console.log('[SMS] ---');
  return true;
}

const SUBSCRIPTION_PLANS = {
  FREE: { name: 'Gratuit', price: 0, duration: null },
  BASIC: { name: 'Basic', price: 5000, duration: 30 },
  PREMIUM: { name: 'Premium', price: 15000, duration: 30 },
};

const ORANGE_MONEY_API = 'https://api.orange.com/orange-money-webpay/dev/v1';
const WAVE_API = 'https://api.wave.com';

function generatePaymentRef() {
  return `AGRID-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
}

const corsOrigins = process.env.CORS_ORIGIN?.split(',').map(s => s.trim()) || ['*'];

await fastify.register(cors, {
  origin: corsOrigins[0] === '*' ? true : corsOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Key'],
  credentials: true,
});

fastify.get('/', async () => {
  return { 
    name: 'AGRIDirect API', 
    version: '1.0.0',
    status: 'running',
    docs: '/api/categories, /api/products, /api/auth/*'
  };
});

fastify.get('/health', async () => {
  return { status: 'ok', timestamp: new Date().toISOString() };
});

const SELLER_ROLES = ['SELLER', 'COOPERATIVE'];
const BUYER_ROLES = ['BUYER', 'RESTAURANT', 'HYPERMARKET', 'SUPERMARKET', 'WHOLESALER'];
const CARRIER_ROLES = ['CARRIER'];

fastify.post('/api/auth/register', async (request) => {
  const { email, password, name, role, phone, address, carrierId } = request.body as any;
  
  const validRoles = [...SELLER_ROLES, ...BUYER_ROLES, ...CARRIER_ROLES];
  const userRole = validRoles.includes(role) ? role : 'BUYER';
  
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw { statusCode: 400, message: 'Email déjà utilisé' };
  }
  
  const user = await prisma.user.create({
    data: { email, password: hashPassword(password), name, role: userRole, phone, address },
  });
  
  if (userRole === 'CARRIER') {
    if (carrierId) {
      await prisma.carrier.update({
        where: { id: carrierId },
        data: { userId: user.id },
      });
    } else {
      const carrierName = name || email.split('@')[0];
      const carrierCode = `CAR-${Date.now().toString(36).toUpperCase()}`;
      await prisma.carrier.create({
        data: {
          name: carrierName,
          code: carrierCode,
          phone: phone,
          email: email,
          userId: user.id,
          isValidated: false,
          isActive: true,
        },
      });
    }
  }
  
  return { id: user.id, email: user.email, name: user.name, role: user.role };
});

fastify.post('/api/auth/login', async (request) => {
  const { email, password } = request.body as any;
  
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !verifyPassword(password, user.password)) {
    throw { statusCode: 401, message: 'Identifiants invalides' };
  }
  
  return { id: user.id, email: user.email, name: user.name, role: user.role };
});

fastify.get('/api/categories', async () => {
  return prisma.category.findMany({ include: { _count: { select: { products: true } } } });
});

fastify.post('/api/categories', async (request) => {
  const { name, description, image } = request.body as any;
  return prisma.category.create({ data: { name, description, image } });
});

fastify.get('/api/products', async (request) => {
  const { categoryId, search, sellerId } = request.query as any;
  
  const where: any = { isActive: true };
  if (categoryId) where.categoryId = categoryId;
  if (sellerId) where.sellerId = sellerId;
  if (search) where.name = { contains: search };
  
  return prisma.product.findMany({
    where,
    include: { seller: { select: { id: true, name: true, phone: true, address: true, role: true } }, category: true },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.get('/api/products/:id', async (request) => {
  const { id } = request.params as any;
  return prisma.product.findUnique({
    where: { id },
    include: { seller: { select: { id: true, name: true, address: true, phone: true } }, category: true },
  });
});

fastify.post('/api/products', async (request) => {
  const { name, description, price, unit, stock, image, categoryId, sellerId } = request.body as any;
  
  const { valid } = await checkSubscription(sellerId);
  if (!valid) {
    throw { statusCode: 403, message: 'Abonnement requis pour ajouter des produits.' };
  }
  
  if (!name || !description || price === undefined || !categoryId || !sellerId) {
    throw { statusCode: 400, message: 'Données invalides: name, description, price, categoryId, et sellerId sont requis' };
  }
  
  const seller = await prisma.user.findUnique({ where: { id: sellerId } });
  if (!seller) {
    throw { statusCode: 404, message: 'Vendeur non trouvé' };
  }
  
  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    throw { statusCode: 404, message: 'Catégorie non trouvée' };
  }
  
  return prisma.product.create({
    data: { name, description, price, unit, stock, image, categoryId, sellerId, isActive: true },
  });
});

fastify.put('/api/products/:id', async (request) => {
  const { id } = request.params as any;
  const data = request.body as any;
  return prisma.product.update({ where: { id }, data });
});

fastify.delete('/api/products/:id', async (request) => {
  const { id } = request.params as any;
  return prisma.product.delete({ where: { id } });
});

fastify.get('/api/cart', async (request) => {
  const { userId } = request.query as any;
  return prisma.cartItem.findMany({
    where: { userId },
    include: { product: { include: { category: true } } },
  });
});

fastify.post('/api/cart', async (request) => {
  const { userId, productId, quantity } = request.body as any;
  
  const existing = await prisma.cartItem.findUnique({
    where: { userId_productId: { userId, productId } },
  });
  
  if (existing) {
    return prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + quantity },
    });
  }
  
  return prisma.cartItem.create({ data: { userId, productId, quantity } });
});

fastify.put('/api/cart/:id', async (request) => {
  const { id } = request.params as any;
  const { quantity } = request.body as any;
  return prisma.cartItem.update({ where: { id }, data: { quantity } });
});

fastify.delete('/api/cart/:id', async (request) => {
  const { id } = request.params as any;
  return prisma.cartItem.delete({ where: { id } });
});

fastify.post('/api/orders', async (request) => {
  const { buyerId, shippingAddress, notes, items, shippingCost = 0, carrierId } = request.body as any;
  
  const { valid, subscription } = await checkSubscription(buyerId);
  if (!valid) {
    throw { statusCode: 403, message: 'Abonnement requis. Veuillez vous abonner pour passer une commande.' };
  }
  
  let subtotal = 0;
  const orderItems = [];
  
  for (const item of items) {
    const product = await prisma.product.findUnique({ where: { id: item.productId } });
    if (product) {
      subtotal += product.price * item.quantity;
      orderItems.push({ productId: item.productId, quantity: item.quantity, price: product.price });
    }
  }
  
  const total = subtotal + shippingCost;
  
  const order = await prisma.order.create({
    data: {
      buyerId,
      shippingAddress,
      notes,
      subtotal,
      shippingCost,
      total,
      carrierId,
      statusHistory: {
        create: { status: 'PENDING', note: 'Commande créée' }
      },
      items: { create: orderItems },
    },
    include: { 
      items: { include: { product: true } },
      statusHistory: true,
      carrier: true,
    },
  });
  
  await prisma.cartItem.deleteMany({ where: { userId: buyerId } });
  
  const buyer = await prisma.user.findUnique({ where: { id: buyerId } });
  if (buyer?.notifyEmail) {
    await sendEmailNotification(
      buyer.email,
      'AGRIDirect - Commande confirmée',
      `Votre commande #${order.id.slice(-8).toUpperCase()} a été enregistrée.\n\nTotal: ${total.toLocaleString()} FCFA\n\nLe vendeur va bientôt la traiter.`
    );
  }
  
  return order;
});

fastify.get('/api/orders', async (request) => {
  const { userId } = request.query as any;
  return prisma.order.findMany({
    where: { buyerId: userId },
    include: { 
      items: { include: { product: { include: { seller: { select: { id: true, name: true } } } } } },
      carrier: true,
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.get('/api/seller/orders', async (request) => {
  const { sellerId } = request.query as any;
  const orders = await prisma.order.findMany({
    include: { 
      buyer: { select: { id: true, name: true, email: true, phone: true, address: true, notifyEmail: true } },
      carrier: true,
      items: { 
        include: { 
          product: { include: { category: true } }
        } 
      },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return orders.filter(order => 
    order.items.some(item => item.product?.sellerId === sellerId)
  ).map(order => ({
    ...order,
    items: order.items.filter(item => item.product?.sellerId === sellerId)
  }));
});

fastify.put('/api/orders/:id/shipping', async (request) => {
  const { id } = request.params as any;
  const { trackingNumber, carrierId } = request.body as any;
  
  const updateData: any = {};
  if (trackingNumber !== undefined) updateData.trackingNumber = trackingNumber;
  if (carrierId !== undefined) updateData.carrierId = carrierId;
  
  const order = await prisma.order.update({
    where: { id },
    data: updateData,
    include: { 
      buyer: { select: { id: true, name: true, email: true, phone: true, notifyEmail: true } }, 
      carrier: true,
      items: { include: { product: true } },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
  });
  
  return order;
});

fastify.put('/api/orders/:id/status', async (request) => {
  const { id } = request.params as any;
  const { status, note, sellerId } = request.body as any;
  const validStatuses = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
  if (!validStatuses.includes(status)) {
    throw { statusCode: 400, message: 'Statut invalide' };
  }
  
  if (sellerId) {
    const { valid } = await checkSubscription(sellerId);
    if (!valid) {
      throw { statusCode: 403, message: 'Abonnement requis pour gérer les commandes.' };
    }
  }
  
  const order = await prisma.order.update({
    where: { id },
    data: {
      status,
      statusHistory: {
        create: { status, note: note || STATUS_LABELS[status] }
      }
    },
    include: { 
      buyer: { select: { id: true, name: true, email: true, phone: true, notifyEmail: true } }, 
      carrier: true,
      items: { include: { product: true } },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
  });
  
  await notifyOrderStatusChange(order);
  
  return order;
});

fastify.post('/api/orders/:id/cancel', async (request) => {
  const { id } = request.params as any;
  const { reason } = request.body as any;
  
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    throw { statusCode: 404, message: 'Commande non trouvée' };
  }
  if (order.status !== 'PENDING' && order.status !== 'CONFIRMED') {
    throw { statusCode: 400, message: 'Impossible d\'annuler cette commande' };
  }
  
  const updated = await prisma.order.update({
    where: { id },
    data: {
      status: 'CANCELLED',
      statusHistory: {
        create: { status: 'CANCELLED', note: reason || 'Annulée par le client' }
      }
    },
    include: { 
      buyer: { select: { id: true, name: true, email: true, phone: true, notifyEmail: true } }, 
      carrier: true,
      items: { include: { product: true } },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
  });
  
  await notifyOrderStatusChange(updated);
  
  return updated;
});

fastify.put('/api/orders/:id/delivery', async (request) => {
  const { id } = request.params as any;
  const { deliveryProof, deliveryNotes, carrierId } = request.body as any;
  
  if (carrierId) {
    const { valid } = await checkSubscription(carrierId);
    if (!valid) {
      throw { statusCode: 403, message: 'Abonnement requis pour gérer les livraisons.' };
    }
  }
  
  const order = await prisma.order.update({
    where: { id },
    data: {
      deliveryProof: deliveryProof || null,
      deliveryNotes: deliveryNotes || null,
    },
    include: { 
      buyer: { select: { id: true, name: true, email: true, phone: true, notifyEmail: true } }, 
      carrier: true,
      items: { include: { product: true } },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
  });
  
  if (order.buyer?.notifyEmail) {
    await sendEmailNotification(
      order.buyer.email,
      'AGRIDirect - Preuve de livraison',
      `Votre commande #${order.id.slice(-8).toUpperCase()} a été livrée.\n\n${deliveryNotes ? 'Notes: ' + deliveryNotes : ''}`
    );
  }
  
  await createInAppNotification(order.buyerId, 'DELIVERY_PROOF', 'Livraison confirmée', `Votre commande #${order.id.slice(-8).toUpperCase()} a été livrée`);
  
  return order;
});

fastify.get('/api/notifications', async (request) => {
  const { userId } = request.query as any;
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
});

fastify.get('/api/notifications/unread', async (request) => {
  const { userId } = request.query as any;
  return prisma.notification.findMany({
    where: { userId, isRead: false },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.put('/api/notifications/:id/read', async (request) => {
  const { id } = request.params as any;
  return prisma.notification.update({
    where: { id },
    data: { isRead: true },
  });
});

fastify.put('/api/notifications/read-all', async (request) => {
  const { userId } = request.body as any;
  return prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
});

fastify.post('/api/upload/base64', async (request) => {
  const { data, filename } = request.body as any;
  const uploadDir = './uploads';
  const fs = await import('fs');
  
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  
  const ext = filename?.split('.').pop() || 'jpg';
  const savedFilename = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}.${ext}`;
  const filepath = `${uploadDir}/${savedFilename}`;
  
  const base64Data = data.replace(/^data:image\/\w+;base64,/, '');
  fs.writeFileSync(filepath, Buffer.from(base64Data, 'base64'));
  
  return { url: `/uploads/${savedFilename}`, filename: savedFilename };
});

fastify.get('/api/subscriptions/plans', async () => {
  return Object.entries(SUBSCRIPTION_PLANS).map(([key, plan]: [string, any]) => ({
    id: key,
    ...plan,
  }));
});

fastify.get('/api/subscriptions/:userId', async (request) => {
  const { userId } = request.params as any;
  const subscription = await prisma.subscription.findUnique({
    where: { userId },
  });
  
  if (!subscription) {
    return { userId, plan: 'FREE', status: 'INACTIVE' };
  }
  
  return subscription;
});

fastify.post('/api/payments/initiate', async (request) => {
  const { userId, amount, currency = 'XOF', provider, plan, phone } = request.body as any;
  
  const merchantRef = generatePaymentRef();
  const merchantPhone = process.env.MERCHANT_PHONE || '+2250707840989';
  
  let paymentData: any = {
    userId,
    type: 'SUBSCRIPTION',
    provider,
    amount,
    currency,
    status: 'PENDING',
    merchantRef,
  };
  
  if (provider === 'ORANGE_MONEY') {
    const orangeConfig = {
      merchantKey: process.env.ORANGE_MERCHANT_KEY || 'test_merchant_key',
      callbackUrl: process.env.PAYMENT_CALLBACK_URL || 'http://localhost:3002/api/payments/callback/orange',
    };
    
    paymentData.checkoutUrl = `${ORANGE_MONEY_API}/checkout`;
    paymentData.merchantRef = merchantRef;
    paymentData.customerRef = phone || '';
    paymentData.merchantPhone = merchantPhone;
    
    console.log('[ORANGE_MONEY] Payment initiation:', {
      merchantRef,
      amount,
      currency,
      customerRef: phone,
      merchantPhone,
    });
    
  } else if (provider === 'WAVE') {
    paymentData.checkoutUrl = `${WAVE_API}/checkout`;
    paymentData.customerRef = phone || '';
    paymentData.merchantPhone = merchantPhone;
    
    console.log('[WAVE] Payment initiation:', {
      merchantRef,
      amount,
      currency,
      customerRef: phone,
      merchantPhone,
    });
  }
  
  const transaction = await prisma.paymentTransaction.create({
    data: paymentData,
  });
  
  const subscription = await prisma.subscription.upsert({
    where: { userId },
    create: {
      userId,
      plan: plan || 'BASIC',
      paymentMethod: provider,
      paymentRef: merchantRef,
      amount,
      currency,
      status: 'PENDING',
    },
    update: {
      plan: plan || 'BASIC',
      paymentMethod: provider,
      paymentRef: merchantRef,
      amount,
      currency,
      status: 'PENDING',
    },
  });
  
  return {
    transaction,
    subscription,
    checkoutUrl: transaction.checkoutUrl,
    merchantRef,
    instructions: provider === 'ORANGE_MONEY' 
      ? `Dial #144#88#${merchantRef}#${amount}# pour payer avec Orange Money`
      : `Utilisez l'application Wave pour payer ${amount} FCFA (Réf: ${merchantRef})`,
  };
});

fastify.post('/api/payments/callback/:provider', async (request) => {
  const { provider } = request.params as any;
  const callbackData = request.body;
  
  console.log(`[${provider}] Payment callback:`, callbackData);
  
  const merchantRef = callbackData.merchantRef || callbackData.reference;
  
  if (merchantRef) {
    const transaction = await prisma.paymentTransaction.updateMany({
      where: { merchantRef },
      data: {
        status: 'COMPLETED',
        providerRef: callbackData.transactionId || callbackData.payment_ref,
        callbackData: JSON.stringify(callbackData),
      },
    });
    
    await prisma.subscription.updateMany({
      where: { paymentRef: merchantRef },
      data: {
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    
    console.log(`[${provider}] Payment confirmed for:`, merchantRef);
  }
  
  return { status: 'OK' };
});

fastify.post('/api/payments/confirm', async (request) => {
  const { merchantRef, otpCode } = request.body as any;
  
  const transaction = await prisma.paymentTransaction.update({
    where: { merchantRef },
    data: {
      otpCode,
      status: 'VERIFIED',
    },
  });
  
  await prisma.subscription.updateMany({
    where: { paymentRef: merchantRef },
    data: {
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
  
  return { success: true, message: 'Paiement vérifié avec succès' };
});

fastify.get('/api/payments/history', async (request) => {
  const { userId } = request.query as any;
  return prisma.paymentTransaction.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.post('/api/setup/admin', async (request) => {
  const { email, password, name } = request.body as any;
  const adminKey = request.headers['x-admin-key'];
  
  if (!process.env.ADMIN_SECRET_KEY || adminKey !== process.env.ADMIN_SECRET_KEY) {
    return { error: 'Clé admin invalide' };
  }
  
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.user.update({
      where: { email },
      data: { role: 'ADMIN' },
    });
    return { message: 'Utilisateur promu admin', email };
  }
  
  const user = await prisma.user.create({
    data: {
      email,
      password: hashPassword(password),
      name: name || 'Administrateur',
      role: 'ADMIN',
    },
  });
  
  return { message: 'Admin créé', email: user.email };
});

fastify.get('/api/users', async (request) => {
  const { role } = request.query as any;
  return prisma.user.findMany({
    where: role ? { role } : undefined,
    select: { id: true, email: true, name: true, phone: true, role: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.get('/api/users/:id', async (request) => {
  const { id } = request.params as any;
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, phone: true, address: true, role: true },
  });
});

fastify.get('/api/admin/pending-payments', async (request) => {
  const { status = 'PENDING' } = request.query as any;
  return prisma.paymentTransaction.findMany({
    where: { status },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.get('/api/admin/all-payments', async (request) => {
  return prisma.paymentTransaction.findMany({
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.post('/api/admin/confirm-payment', async (request) => {
  const { transactionId, adminNote } = request.body as any;
  
  const transaction = await prisma.paymentTransaction.update({
    where: { id: transactionId },
    data: { status: 'COMPLETED' },
    include: { user: true },
  });
  
  await prisma.subscription.updateMany({
    where: { userId: transaction.userId, paymentRef: transaction.merchantRef },
    data: {
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
  
  await prisma.notification.create({
    data: {
      userId: transaction.userId,
      type: 'PAYMENT_CONFIRMED',
      title: 'Paiement confirmé',
      message: `Votre paiement de ${transaction.amount} FCFA a été confirmé par l'administrateur. Votre abonnement est maintenant actif.`,
    },
  });
  
  return { success: true, message: 'Paiement confirmé avec succès', transaction };
});

fastify.post('/api/admin/reject-payment', async (request) => {
  const { transactionId, reason } = request.body as any;
  
  const transaction = await prisma.paymentTransaction.update({
    where: { id: transactionId },
    data: { status: 'REJECTED' },
    include: { user: true },
  });
  
  await prisma.subscription.updateMany({
    where: { userId: transaction.userId, paymentRef: transaction.merchantRef },
    data: { status: 'CANCELLED' },
  });
  
  await prisma.notification.create({
    data: {
      userId: transaction.userId,
      type: 'PAYMENT_REJECTED',
      title: 'Paiement refusé',
      message: `Votre paiement de ${transaction.amount} FCFA a été refusé. Raison: ${reason || 'Non spécifiée'}. Veuillez réessayer.`,
    },
  });
  
  return { success: true, message: 'Paiement refusé', transaction };
});

fastify.get('/api/admin/stats', async (request) => {
  const [pendingCount, completedCount, totalRevenue] = await Promise.all([
    prisma.paymentTransaction.count({ where: { status: 'PENDING' } }),
    prisma.paymentTransaction.count({ where: { status: 'COMPLETED' } }),
    prisma.paymentTransaction.aggregate({
      where: { status: 'COMPLETED' },
      _sum: { amount: true },
    }),
  ]);
  
  return {
    pendingPayments: pendingCount,
    completedPayments: completedCount,
    totalRevenue: totalRevenue._sum.amount || 0,
  };
});

fastify.put('/api/users/:id', async (request) => {
  const { id } = request.params as any;
  const data = request.body as any;
  return prisma.user.update({
    where: { id },
    data: { name: data.name, phone: data.phone, address: data.address, notifyEmail: data.notifyEmail },
    select: { id: true, email: true, name: true, phone: true, address: true, role: true, notifyEmail: true },
  });
});

fastify.get('/api/carriers', async (request) => {
  const { validated } = request.query as any;
  const where: any = { isActive: true };
  if (validated === 'true') {
    where.isValidated = true;
  }
  return prisma.carrier.findMany({
    where,
    orderBy: { name: 'asc' },
  });
});

fastify.post('/api/carriers', async (request) => {
  const { name, code, phone, email, baseFee, feePerKm, maxDistance } = request.body as any;
  if (!name || !code) {
    throw { statusCode: 400, message: 'Nom et code requis' };
  }
  return prisma.carrier.create({
    data: { 
      name, 
      code, 
      phone, 
      email, 
      baseFee: baseFee || 0, 
      feePerKm: feePerKm || 0,
      maxDistance: maxDistance || 50,
      isValidated: false 
    },
  });
});

fastify.put('/api/carriers/:id', async (request) => {
  const { id } = request.params as any;
  const data = request.body as any;
  return prisma.carrier.update({
    where: { id },
    data: {
      name: data.name,
      phone: data.phone,
      email: data.email,
      baseFee: data.baseFee,
      feePerKm: data.feePerKm,
      maxDistance: data.maxDistance,
      isActive: data.isActive,
      isValidated: data.isValidated,
    },
  });
});

fastify.put('/api/carriers/:id/validate', async (request) => {
  const { id } = request.params as any;
  return prisma.carrier.update({
    where: { id },
    data: { isValidated: true },
  });
});

fastify.put('/api/carriers/:id/reject', async (request) => {
  const { id } = request.params as any;
  return prisma.carrier.update({
    where: { id },
    data: { isValidated: false, isActive: false },
  });
});

fastify.delete('/api/carriers/:id', async (request) => {
  const { id } = request.params as any;
  return prisma.carrier.update({
    where: { id },
    data: { isActive: false },
  });
});

fastify.get('/api/carriers/:id', async (request) => {
  const { id } = request.params as any;
  return prisma.carrier.findUnique({ where: { id } });
});

fastify.get('/api/carrier/orders', async (request) => {
  const { carrierId } = request.query as any;
  
  if (!carrierId) {
    throw { statusCode: 400, message: 'carrierId requis' };
  }
  
  return prisma.order.findMany({
    where: { 
      carrierId,
      status: { in: ['CONFIRMED', 'SHIPPED', 'DELIVERED'] }
    },
    include: {
      buyer: { select: { id: true, name: true, email: true, phone: true, address: true } },
      carrier: true,
      items: { 
        include: { 
          product: { 
            include: { seller: { select: { name: true, phone: true, address: true } } }
          } 
        } 
      },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
});

fastify.put('/api/carrier/orders/:id/pickup', async (request) => {
  const { id } = request.params as any;
  const { carrierId } = request.body as any;
  
  if (carrierId) {
    const { valid } = await checkSubscription(carrierId);
    if (!valid) {
      throw { statusCode: 403, message: 'Abonnement requis pour gérer les livraisons.' };
    }
  }
  
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    throw { statusCode: 404, message: 'Commande non trouvée' };
  }
  
  return prisma.order.update({
    where: { id },
    data: {
      status: 'SHIPPED',
      statusHistory: {
        create: { status: 'SHIPPED', note: 'Colis récupéré par le transporteur' }
      }
    },
    include: {
      buyer: { select: { id: true, name: true, email: true, phone: true, notifyEmail: true } },
      carrier: true,
    },
  });
});

fastify.put('/api/carrier/orders/:id/deliver', async (request) => {
  const { id } = request.params as any;
  const { proofImage, carrierId } = request.body as any;
  
  if (carrierId) {
    const { valid } = await checkSubscription(carrierId);
    if (!valid) {
      throw { statusCode: 403, message: 'Abonnement requis pour gérer les livraisons.' };
    }
  }
  
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    throw { statusCode: 404, message: 'Commande non trouvée' };
  }
  if (order.status !== 'SHIPPED') {
    throw { statusCode: 400, message: 'La commande doit être expédiée' };
  }
  
  return prisma.order.update({
    where: { id },
    data: {
      status: 'DELIVERED',
      statusHistory: {
        create: { status: 'DELIVERED', note: proofImage ? 'Livré (preuve jointe)' : 'Livré' }
      }
    },
    include: {
      buyer: { select: { id: true, name: true, email: true, phone: true, notifyEmail: true } },
      carrier: true,
    },
  });
});

fastify.get('/api/carrier/profile', async (request) => {
  const { userId } = request.query as any;
  
  if (!userId) {
    throw { statusCode: 400, message: 'userId requis' };
  }
  
  const carrier = await prisma.carrier.findFirst({
    where: { userId },
    include: {
      _count: { select: { orders: true } },
    },
  });
  
  return carrier;
});

function calculateShippingCost(carrier: any, distance: number) {
  if (distance > carrier.maxDistance) {
    return null;
  }
  return carrier.baseFee + (carrier.feePerKm * distance);
}

fastify.post('/api/shipping/calculate', async (request) => {
  const { carrierId, distance = 10 } = request.body as any;
  
  if (!carrierId) {
    const carriers = await prisma.carrier.findMany({ where: { isActive: true, isValidated: true } });
    return carriers.map(c => {
      const cost = calculateShippingCost(c, distance);
      return {
        carrier: c,
        cost,
        available: cost !== null,
      };
    });
  }
  
  const carrier = await prisma.carrier.findUnique({ where: { id: carrierId } });
  if (!carrier || !carrier.isValidated) {
    throw { statusCode: 404, message: 'Transporteur non trouvé ou non validé' };
  }
  
  const cost = calculateShippingCost(carrier, distance);
  return { carrier, cost, available: cost !== null };
});

const start = async () => {
  try {
    await prisma.$connect();
    
    const catCount = await prisma.category.count();
    if (catCount === 0) {
      await prisma.category.createMany({
        data: [
          { name: 'Légumes', description: 'Légumes frais du maraîchage' },
          { name: 'Fruits', description: 'Fruits de saison' },
          { name: 'Céréales', description: 'Blé, riz, maïs...' },
          { name: 'Produits laitiers', description: 'Lait, fromage, beurre...' },
          { name: 'Viande', description: 'Bœuf, poulet, agneau...' },
          { name: 'Œufs & Volailles', description: 'Poules, canards, œufs...' },
        ],
      });
    }
    
    let seller = await prisma.user.findFirst({ where: { role: 'SELLER' } });
    if (!seller) {
      seller = await prisma.user.create({
        data: { email: 'fermier@agridirect.fr', password: hashPassword('test123'), name: 'Ferme du Soleil', role: 'SELLER', address: '123 chemin des champs', phone: '0601020304' },
      });
    }
    
    let cooperative = await prisma.user.findFirst({ where: { role: 'COOPERATIVE' } });
    if (!cooperative) {
      cooperative = await prisma.user.create({
        data: { email: 'coop@cagridirect.fr', password: hashPassword('test123'), name: 'Coopérative Agricole du Sahel', role: 'COOPERATIVE', address: 'Avenue de la Paix, Bamako', phone: '+223 76 12 34 56' },
      });
    }
    
    const carrierCount = await prisma.carrier.count();
    if (carrierCount === 0) {
      await prisma.carrier.createMany({
        data: [
          { name: 'DHL Express', code: 'DHL', phone: '+225 07 00 00 00 00', email: 'contact@dhl-ci.com', baseFee: 5000, feePerKm: 100, isValidated: true },
          { name: 'UPS', code: 'UPS', phone: '+225 07 00 00 00 00', email: 'contact@ups-ci.com', baseFee: 4500, feePerKm: 90, isValidated: true },
          { name: 'FedEx', code: 'FEDEX', phone: '+225 07 00 00 00 00', email: 'contact@fedex-ci.com', baseFee: 5500, feePerKm: 110, isValidated: true },
          { name: 'Transport Local', code: 'LOCAL', phone: '+225 07 00 00 00 00', email: 'contact@transportlocal.ci', baseFee: 2000, feePerKm: 50, isValidated: true },
          { name: 'Chronopost', code: 'CHRONO', phone: '+225 07 00 00 00 00', email: 'contact@chronopost.ci', baseFee: 3500, feePerKm: 75, isValidated: true },
        ],
      });
    } else {
      await prisma.carrier.updateMany({
        where: { isValidated: false },
        data: { isValidated: true },
      });
    }
    
    let carrierUser = await prisma.user.findFirst({ where: { role: 'CARRIER' } });
    if (!carrierUser) {
      carrierUser = await prisma.user.create({
        data: { email: 'livreur@agridirect.fr', password: hashPassword('test123'), name: 'Transport Local', role: 'CARRIER', phone: '+225 07 00 00 00 00', address: 'Rue du Transport, Abidjan' },
      });
      const transportLocal = await prisma.carrier.findFirst({ where: { code: 'LOCAL' } });
      if (transportLocal) {
        await prisma.carrier.update({
          where: { id: transportLocal.id },
          data: { userId: carrierUser.id },
        });
      }
    }
    
    const productCount = await prisma.product.count();
    if (productCount === 0) {
      const categories = await prisma.category.findMany();
      const catMap: Record<string, string> = {};
      categories.forEach(c => catMap[c.name] = c.id);
      
      await prisma.product.createMany({
        data: [
          { name: 'Tomates Bio', description: 'Tomates cerises cultivées sans pesticides', price: 2297, unit: 'kg', stock: 500, categoryId: catMap['Légumes'], sellerId: seller.id, isActive: true },
          { name: 'Carottes Primeur', description: 'Carottes nouvelles, tendres et douces', price: 1837, unit: 'kg', stock: 800, categoryId: catMap['Légumes'], sellerId: seller.id, isActive: true },
          { name: 'Salade Romaine', description: 'Laitue croquante du jardin', price: 985, unit: 'pièce', stock: 1000, categoryId: catMap['Légumes'], sellerId: seller.id, isActive: true },
          { name: 'Oignons Rouges', description: 'Oignons rouges frais de saison', price: 1640, unit: 'kg', stock: 600, categoryId: catMap['Légumes'], sellerId: cooperative.id, isActive: true },
          { name: 'Manioc Frais', description: 'Manioc root fraîche, calibre moyen', price: 985, unit: 'kg', stock: 400, categoryId: catMap['Légumes'], sellerId: cooperative.id, isActive: true },
          { name: 'Pommes de Terre', description: 'Pommes de terre de conservation', price: 1313, unit: 'kg', stock: 700, categoryId: catMap['Légumes'], sellerId: cooperative.id, isActive: true },
          { name: 'Pommes Gala', description: 'Pommes douces et juteuses', price: 1443, unit: 'kg', stock: 600, categoryId: catMap['Fruits'], sellerId: seller.id, isActive: true },
          { name: 'Fraises du Tarn', description: 'Fraises fraîches cueillies à la main', price: 3214, unit: 'plateau', stock: 300, categoryId: catMap['Fruits'], sellerId: seller.id, isActive: true },
          { name: 'Bananes Plantains', description: 'Bananes plantains mûres', price: 656, unit: 'kg', stock: 500, categoryId: catMap['Fruits'], sellerId: cooperative.id, isActive: true },
          { name: 'Mangues Sèches', description: 'Mangues séchées naturelles', price: 2952, unit: 'kg', stock: 200, categoryId: catMap['Fruits'], sellerId: cooperative.id, isActive: true },
          { name: 'Riz Local', description: 'Riz produit localement, qualité supérieure', price: 984, unit: 'kg', stock: 1000, categoryId: catMap['Céréales'], sellerId: cooperative.id, isActive: true },
          { name: 'Mil', description: 'Mil pour la consommation quotidienne', price: 656, unit: 'kg', stock: 800, categoryId: catMap['Céréales'], sellerId: cooperative.id, isActive: true },
          { name: 'Sorgho', description: 'Sorgho blanc de bonne qualité', price: 722, unit: 'kg', stock: 600, categoryId: catMap['Céréales'], sellerId: cooperative.id, isActive: true },
          { name: 'Blé Complet', description: 'Farine de blé complet, idéale pour le pain', price: 1968, unit: 'kg', stock: 500, categoryId: catMap['Céréales'], sellerId: seller.id, isActive: true },
          { name: 'Fromage de Chèvre', description: 'Chèvre fermier affiné, goût prononcé', price: 5576, unit: 'pièce', stock: 100, categoryId: catMap['Produits laitiers'], sellerId: seller.id, isActive: true },
          { name: 'Lait Frais', description: 'Lait frais pasteurisé', price: 1313, unit: 'litre', stock: 200, categoryId: catMap['Produits laitiers'], sellerId: seller.id, isActive: true },
          { name: 'Poulet Fermier', description: 'Poulet élevé en plein air, chair ferme', price: 7872, unit: 'kg', stock: 150, categoryId: catMap['Viande'], sellerId: seller.id, isActive: true },
          { name: 'Viande de Bœuf', description: 'Bœuf frais, morceaux selectionnés', price: 5576, unit: 'kg', stock: 100, categoryId: catMap['Viande'], sellerId: cooperative.id, isActive: true },
          { name: 'Œufs Fermiers', description: 'Œufs frais de poules élevées en plein air', price: 2624, unit: 'douzaine', stock: 300, categoryId: catMap['Œufs & Volailles'], sellerId: seller.id, isActive: true },
          { name: 'Poules Locales', description: 'Poules locales élevées en liberté', price: 4592, unit: 'pièce', stock: 100, categoryId: catMap['Œufs & Volailles'], sellerId: cooperative.id, isActive: true },
        ],
      });
    }
    
    await fastify.listen({ port: 3002, host: '0.0.0.0' });
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
