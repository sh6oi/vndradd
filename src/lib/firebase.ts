import { initializeApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  push,
  set,
  get,
  update,
  remove,
  DataSnapshot,
} from 'firebase/database';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyA1HBxjiBVqG2TTkvlrVqby6IcYMSsS34A',
  authDomain: 'vndrap1.firebaseapp.com',
  projectId: 'vndrap1',
  storageBucket: 'vndrap1.firebasestorage.app',
  messagingSenderId: '175932378246',
  appId: '1:175932378246:web:f5ae257975059706691507',
  measurementId: 'G-TEYQXZK3MP',
  databaseURL: 'https://vndrap1-default-rtdb.firebaseio.com/',
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export {
  ref,
  push,
  set,
  get,
  update,
  remove,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
};
export type { FirebaseUser };

export interface UserRecord {
  id: string;
  code: string;
  instagram: string;
  phone1: string;
  phone2?: string;
  province: string;
  location_type?: string;
  address: string;
  blocked?: boolean;
  createdAt?: string;
}

export interface ShipmentRecord {
  id: string;
  shipmentNumber: string;
  status: string;
  createdAt?: string;
}

export interface RepeatedProduct {
  url: string;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  userCode: string;
  shipmentNumber: string;
  orderNumber: string;
  cartLink: string;
  priceUSD: number;
  originalPriceIQD: number;
  deposit: number;
  deliveryFee: number;
  finalPriceIQD: number;
  uniqueProductsCount: number;
  repeatedProducts?: RepeatedProduct[];
  repeatedProductsCount?: number;
  totalProductsCount?: number;
  createdAt?: string;
}

export const IRAQ_PROVINCES = [
  'بغداد',
  'البصرة',
  'نينوى',
  'أربيل',
  'النجف',
  'كربلاء',
  'الأنبار',
  'ديالى',
  'ذي قار',
  'ميسان',
  'المثنى',
  'القادسية',
  'واسط',
  'صلاح الدين',
  'كركوك',
  'دهوك',
  'السليمانية',
  'بابل',
] as const;

export const SHIPMENT_STATUSES = [
  'قيد التجهيز',
  'قيد الشحن للإمارات',
  'قيد الشحن للعراق',
  'تم التسليم',
] as const;

export const DEPOSIT_PRESETS = [5000, 10000, 25000, 50000] as const;
export const DELIVERY_PRESETS = [0, 3000, 5000] as const;
export const USD_TO_IQD_RATE = 1520;
export const SHIPMENT_UNIQUE_LIMIT = 99;

export function snapshotToArray<T extends { id: string }>(
  snapshot: DataSnapshot
): T[] {
  const arr: T[] = [];
  if (snapshot.exists()) {
    snapshot.forEach((child) => {
      const val = child.val();
      if (val && typeof val === 'object') {
        arr.push({ id: child.key as string, ...val });
      }
    });
  }
  return arr;
}

export function generateUserCode(allUsers: UserRecord[]): string {
  const existingCodes = allUsers.map((u) => u.code);
  let code = '';
  do {
    code = 'V' + Math.floor(100000 + Math.random() * 900000);
  } while (existingCodes.includes(code));
  return code;
}

export function generateOrderNumber(allOrders: OrderRecord[]): string {
  const existingNumbers = allOrders.map((o) => o.orderNumber);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let orderNum = '';
  do {
    orderNum = '';
    for (let i = 0; i < 10; i++) {
      orderNum += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (existingNumbers.includes(orderNum));
  return orderNum;
}

export function sanitizeHttps(url: string): string {
  if (!url) return '';
  const match = url.match(/https:\/\/[^\s"'<>]+/i);
  return match ? match[0] : url.trim();
}

export function formatNumber(num: number | string | undefined | null): string {
  const n = Number(num);
  return (Number.isFinite(n) ? n : 0).toLocaleString('en-US');
}

export function isValidPhone(phone: string): boolean {
  return /^\d{11}$/.test(phone);
}

export function isPhoneUnique(
  phone: string,
  allUsers: UserRecord[],
  excludeId: string | null
): boolean {
  if (!phone) return true;
  return !allUsers.some(
    (u) => u.id !== excludeId && (u.phone1 === phone || u.phone2 === phone)
  );
}

export function getRepeatedProductsCountFromOrder(order: OrderRecord): number {
  return (order.repeatedProducts || []).reduce((sum, product) => {
    const quantity = parseInt(String(product.quantity), 10) || 0;
    return sum + Math.max(0, quantity);
  }, 0);
}

export function getOrderProductsCount(order: OrderRecord): number {
  if (
    order.totalProductsCount !== undefined &&
    order.totalProductsCount !== null &&
    Number.isFinite(Number(order.totalProductsCount))
  ) {
    return Math.max(0, parseInt(String(order.totalProductsCount), 10) || 0);
  }
  const uniqueCount = Math.max(
    0,
    parseInt(String(order.uniqueProductsCount), 10) || 0
  );
  return uniqueCount + getRepeatedProductsCountFromOrder(order);
}

export function calculateShipmentProductsCount(
  shipmentNumber: string,
  allOrders: OrderRecord[],
  excludeOrderId = ''
): number {
  if (!shipmentNumber) return 0;
  return allOrders.reduce((total, order) => {
    if (order.shipmentNumber !== shipmentNumber || order.id === excludeOrderId) {
      return total;
    }
    return (
      total + Math.max(0, parseInt(String(order.uniqueProductsCount), 10) || 0)
    );
  }, 0);
}

export function calculateShipmentTotal(
  shipmentNumber: string,
  allOrders: OrderRecord[],
  allUsers: UserRecord[]
): number {
  let total = 0;
  allOrders.forEach((order) => {
    if (order.shipmentNumber === shipmentNumber) {
      const user = allUsers.find((u) => u.code === order.userCode);
      const isThiQarCenter =
        user && user.province === 'ذي قار' && user.location_type === 'داخل المركز';
      if (isThiQarCenter) {
        total += order.originalPriceIQD || 0;
      } else {
        total += (order.originalPriceIQD || 0) - (order.deliveryFee || 0);
      }
    }
  });
  return total;
}
