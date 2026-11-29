import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Plus,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import {
  db,
  ref,
  get,
  set,
  push,
  update,
  UserRecord,
  ShipmentRecord,
  OrderRecord,
  RepeatedProduct,
  IRAQ_PROVINCES,
  DEPOSIT_PRESETS,
  DELIVERY_PRESETS,
  USD_TO_IQD_RATE,
  SHIPMENT_UNIQUE_LIMIT,
  snapshotToArray,
  generateUserCode,
  generateOrderNumber,
  sanitizeHttps,
  formatNumber,
  isValidPhone,
  isPhoneUnique,
  getRepeatedProductsCountFromOrder,
  getOrderProductsCount,
  calculateShipmentProductsCount,
} from '../lib/firebase';

/* ============================================================================
   Shared Modal Shell
   ============================================================================ */
interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-[580px]',
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0C0D10]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} bg-white border border-neutral-200 rounded-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-neutral-200 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#111318] tracking-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-lg text-neutral-400 hover:text-[#111318] hover:bg-neutral-100 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full h-10 px-3.5 rounded-lg border border-neutral-300 bg-white text-sm text-[#111318] placeholder:text-neutral-400 focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/35 transition-colors';
const readonlyInputCls =
  'w-full h-10 px-3.5 rounded-lg border border-neutral-200 bg-neutral-50 text-sm text-neutral-700 font-mono tabular-nums focus:outline-none';
const labelCls = 'block text-[13px] font-semibold text-neutral-700 mb-1.5';

/* ============================================================================
   1. User Add / Edit Modal
   ============================================================================ */
interface UserModalProps {
  open: boolean;
  editingUser: UserRecord | null;
  allUsers: UserRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function UserModal({
  open,
  editingUser,
  allUsers,
  onClose,
  onSaved,
  onNotify,
}: UserModalProps) {
  const [code, setCode] = useState('');
  const [instagram, setInstagram] = useState('');
  const [phone1, setPhone1] = useState('');
  const [phone2, setPhone2] = useState('');
  const [province, setProvince] = useState('');
  const [locationType, setLocationType] = useState('داخل المركز');
  const [address, setAddress] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    if (editingUser) {
      setCode(editingUser.code || '');
      setInstagram(editingUser.instagram || '');
      setPhone1(editingUser.phone1 || '');
      setPhone2(editingUser.phone2 || '');
      setProvince(editingUser.province || '');
      setLocationType(editingUser.location_type || 'داخل المركز');
      setAddress(editingUser.address || '');
    } else {
      setCode(generateUserCode(allUsers));
      setInstagram('');
      setPhone1('');
      setPhone2('');
      setProvince('');
      setLocationType('داخل المركز');
      setAddress('');
    }
  }, [open, editingUser, allUsers]);

  async function handleCopyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onNotify('تم نسخ الكود', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('تعذر نسخ الكود', 'error');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedInsta = instagram.trim();
    const trimmedPhone1 = phone1.trim();
    const trimmedPhone2 = phone2.trim();
    const trimmedAddress = address.trim();
    const resolvedLocation = province === 'ذي قار' ? locationType : '';

    if (
      !trimmedCode ||
      !trimmedInsta ||
      !trimmedPhone1 ||
      !province ||
      !trimmedAddress
    ) {
      onNotify('الرجاء ملء جميع الحقول الإلزامية', 'error');
      return;
    }
    if (!isValidPhone(trimmedPhone1)) {
      onNotify('رقم الهاتف الأول يجب أن يتكون من 11 رقمًا', 'error');
      return;
    }
    if (trimmedPhone2 && !isValidPhone(trimmedPhone2)) {
      onNotify('رقم الهاتف الثاني يجب أن يتكون من 11 رقمًا', 'error');
      return;
    }

    const editId = editingUser?.id || null;
    if (!isPhoneUnique(trimmedPhone1, allUsers, editId)) {
      onNotify('هذا الرقم مستخدم سابقًا', 'error');
      return;
    }
    if (trimmedPhone2 && !isPhoneUnique(trimmedPhone2, allUsers, editId)) {
      onNotify('هذا الرقم مستخدم سابقًا', 'error');
      return;
    }

    const userData: Omit<UserRecord, 'id'> = {
      code: trimmedCode,
      instagram: trimmedInsta,
      phone1: trimmedPhone1,
      phone2: trimmedPhone2,
      province,
      address: trimmedAddress,
      blocked: editingUser ? Boolean(editingUser.blocked) : false,
      location_type: resolvedLocation,
    };

    setSaving(true);
    try {
      if (editId) {
        await update(ref(db, 'users/' + editId), userData);
      } else {
        userData.createdAt = new Date().toISOString();
        await set(push(ref(db, 'users')), userData);
      }
      onClose();
      await onSaved();
      onNotify(
        editId ? 'تم تحديث بيانات المستخدم بنجاح' : 'تمت إضافة المستخدم بنجاح',
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify('خطأ في الحفظ', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editingUser ? 'تعديل مستخدم' : 'إضافة مستخدم جديد'}
      subtitle="أدخل بيانات التواصل والعنوان لتسجيل العميل في النظام."
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className={labelCls}>كود المستخدم</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={code}
              readOnly
              dir="ltr"
              className={`${readonlyInputCls} text-left`}
            />
            <button
              type="button"
              onClick={handleCopyCode}
              className="h-10 px-3.5 rounded-lg bg-[#0C0D10] hover:bg-[#1E2028] text-[#EAB308] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div>
          <label className={labelCls}>حساب الإنستغرام</label>
          <input
            type="text"
            dir="ltr"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="https://instagram.com/..."
            className={`${inputCls} text-left`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>رقم الهاتف الأول (11 رقم)</label>
            <input
              type="tel"
              dir="ltr"
              maxLength={11}
              inputMode="numeric"
              value={phone1}
              onChange={(e) =>
                setPhone1(e.target.value.replace(/[^0-9]/g, '').slice(0, 11))
              }
              placeholder="07XXXXXXXXX"
              className={`${inputCls} font-mono tabular-nums text-left`}
            />
          </div>
          <div>
            <label className={labelCls}>رقم الهاتف الثاني (اختياري)</label>
            <input
              type="tel"
              dir="ltr"
              maxLength={11}
              inputMode="numeric"
              value={phone2}
              onChange={(e) =>
                setPhone2(e.target.value.replace(/[^0-9]/g, '').slice(0, 11))
              }
              placeholder="07XXXXXXXXX"
              className={`${inputCls} font-mono tabular-nums text-left`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={province === 'ذي قار' ? '' : 'sm:col-span-2'}>
            <label className={labelCls}>المحافظة</label>
            <select
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className={inputCls}
            >
              <option value="">اختر المحافظة</option>
              {IRAQ_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {province === 'ذي قار' && (
            <div>
              <label className={labelCls}>الموقع داخل ذي قار</label>
              <select
                value={locationType}
                onChange={(e) => setLocationType(e.target.value)}
                className={inputCls}
              >
                <option value="داخل المركز">داخل المركز</option>
                <option value="اقضية">أقضية</option>
              </select>
            </div>
          )}
        </div>

        <div>
          <label className={labelCls}>العنوان</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="المنطقة، أقرب نقطة دالة..."
            className={inputCls}
          />
        </div>

        <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 text-sm font-medium transition-colors"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-6 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-50 text-[#0C0D10] text-sm font-bold inline-flex items-center gap-2 transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>حفظ</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ============================================================================
   2. User Info Modal
   ============================================================================ */
interface UserInfoModalProps {
  user: UserRecord | null;
  onClose: () => void;
}

export function UserInfoModal({ user, onClose }: UserInfoModalProps) {
  return (
    <ModalShell
      open={Boolean(user)}
      onClose={onClose}
      title="معلومات المستخدم"
      subtitle={user ? `الكود المرجعي ${user.code}` : undefined}
      maxWidthClass="max-w-[500px]"
    >
      {user && (
        <dl className="divide-y divide-neutral-200 text-sm">
          <DetailRow label="الكود" value={user.code} mono />
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-neutral-500 font-medium">الإنستغرام</dt>
            <dd className="min-w-0 text-left">
              <a
                href={user.instagram}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="text-[#111318] hover:text-[#CA8A04] underline underline-offset-4 font-medium inline-flex items-center gap-1.5 max-w-[260px] truncate"
              >
                <span className="truncate">{user.instagram}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </dd>
          </div>
          <DetailRow label="هاتف 1" value={user.phone1 || '-'} mono />
          <DetailRow label="هاتف 2" value={user.phone2 || '-'} mono />
          <DetailRow label="المحافظة" value={user.province || '-'} />
          <DetailRow
            label="الموقع"
            value={
              user.province === 'ذي قار'
                ? user.location_type || 'داخل المركز'
                : '-'
            }
          />
          <DetailRow label="العنوان" value={user.address || '-'} />
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-neutral-500 font-medium">الحالة</dt>
            <dd
              className={`font-semibold ${
                user.blocked ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {user.blocked ? 'محظور' : 'نشط'}
            </dd>
          </div>
        </dl>
      )}
    </ModalShell>
  );
}

/* ============================================================================
   3. Shipment Modal
   ============================================================================ */
interface ShipmentModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function ShipmentModal({
  open,
  onClose,
  onSaved,
  onNotify,
}: ShipmentModalProps) {
  const [shipmentNumber, setShipmentNumber] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setShipmentNumber('');
  }, [open]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = shipmentNumber.trim();
    if (!trimmed) {
      onNotify('الرجاء إدخال رقم الشحنة', 'error');
      return;
    }

    setSaving(true);
    try {
      await set(push(ref(db, 'shipments')), {
        shipmentNumber: trimmed,
        status: 'قيد التجهيز',
        createdAt: new Date().toISOString(),
      });
      onClose();
      await onSaved();
      onNotify('تمت إضافة الشحنة بنجاح', 'success');
    } catch (err) {
      console.error(err);
      onNotify('خطأ في الحفظ', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="إضافة شحنة جديدة"
      subtitle="تُنشأ الشحنة بحالة «قيد التجهيز» بسعة قصوى 99 منتجًا بدون المكرر."
      maxWidthClass="max-w-[440px]"
    >
      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <label className={labelCls}>رقم الشحنة</label>
          <input
            type="text"
            value={shipmentNumber}
            onChange={(e) => setShipmentNumber(e.target.value)}
            placeholder="مثال: SH-104"
            autoFocus
            className={inputCls}
          />
        </div>

        <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 text-sm font-medium transition-colors"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-6 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-50 text-[#0C0D10] text-sm font-bold inline-flex items-center gap-2 transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>حفظ</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ============================================================================
   4. Order Add / Edit Modal
   ============================================================================ */
interface OrderModalProps {
  open: boolean;
  editingOrder: OrderRecord | null;
  allUsers: UserRecord[];
  allOrders: OrderRecord[];
  onClose: () => void;
  onSaved: (freshOrders?: OrderRecord[]) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface DraftProductRow {
  key: string;
  url: string;
  quantity: string;
}

export function OrderModal({
  open,
  editingOrder,
  allUsers,
  allOrders,
  onClose,
  onSaved,
  onNotify,
}: OrderModalProps) {
  const [shipmentsList, setShipmentsList] = useState<ShipmentRecord[]>([]);
  const [userCode, setUserCode] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [shipmentNumber, setShipmentNumber] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [cartLink, setCartLink] = useState('');
  const [priceUSD, setPriceUSD] = useState('');
  const [originalPriceIQD, setOriginalPriceIQD] = useState('');
  const [depositSelect, setDepositSelect] = useState('5000');
  const [depositCustom, setDepositCustom] = useState('');
  const [deliverySelect, setDeliverySelect] = useState('0');
  const [deliveryCustom, setDeliveryCustom] = useState('');
  const [uniqueCountStr, setUniqueCountStr] = useState('');
  const [productRows, setProductRows] = useState<DraftProductRow[]>([]);
  const [saving, setSaving] = useState(false);

  const autocompleteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    (async () => {
      try {
        const snapshot = await get(ref(db, 'shipments'));
        if (!cancelled) {
          setShipmentsList(snapshotToArray<ShipmentRecord>(snapshot));
        }
      } catch (err) {
        console.error(err);
      }
    })();

    setShowSuggestions(false);
    if (editingOrder) {
      setOrderNumber(editingOrder.orderNumber);
      setUserCode(editingOrder.userCode || '');
      setShipmentNumber(editingOrder.shipmentNumber || '');
      setCartLink(editingOrder.cartLink || '');
      setPriceUSD(
        editingOrder.priceUSD !== undefined && editingOrder.priceUSD !== null
          ? String(editingOrder.priceUSD)
          : ''
      );
      setOriginalPriceIQD(
        editingOrder.originalPriceIQD !== undefined &&
          editingOrder.originalPriceIQD !== null
          ? String(editingOrder.originalPriceIQD)
          : ''
      );
      setUniqueCountStr(String(Number(editingOrder.uniqueProductsCount) || 0));

      if (
        !(DEPOSIT_PRESETS as readonly number[]).includes(editingOrder.deposit)
      ) {
        setDepositSelect('custom');
        setDepositCustom(String(editingOrder.deposit || ''));
      } else {
        setDepositSelect(String(editingOrder.deposit || 5000));
        setDepositCustom('');
      }

      if (
        !(DELIVERY_PRESETS as readonly number[]).includes(
          editingOrder.deliveryFee
        )
      ) {
        setDeliverySelect('custom');
        setDeliveryCustom(String(editingOrder.deliveryFee || ''));
      } else {
        setDeliverySelect(String(editingOrder.deliveryFee || 0));
        setDeliveryCustom('');
      }

      const existing = editingOrder.repeatedProducts || [];
      if (existing.length === 0) {
        setProductRows([
          { key: crypto.randomUUID(), url: '', quantity: '1' },
        ]);
      } else {
        setProductRows(
          existing.map((p) => ({
            key: crypto.randomUUID(),
            url: p.url || '',
            quantity: String(p.quantity || 1),
          }))
        );
      }
    } else {
      setOrderNumber(generateOrderNumber(allOrders));
      setUserCode('');
      setShipmentNumber('');
      setCartLink('');
      setPriceUSD('');
      setOriginalPriceIQD('');
      setDepositSelect('5000');
      setDepositCustom('');
      setDeliverySelect('0');
      setDeliveryCustom('');
      setUniqueCountStr('');
      setProductRows([{ key: crypto.randomUUID(), url: '', quantity: '1' }]);
    }

    return () => {
      cancelled = true;
    };
  }, [open, editingOrder, allOrders]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        autocompleteRef.current &&
        !autocompleteRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const userMatches = userCode.trim()
    ? allUsers.filter(
        (u) =>
          !u.blocked &&
          u.code.toLowerCase().startsWith(userCode.trim().toLowerCase())
      )
    : [];

  const depositVal =
    depositSelect === 'custom'
      ? parseFloat(depositCustom) || 0
      : parseFloat(depositSelect) || 0;
  const deliveryVal =
    deliverySelect === 'custom'
      ? parseFloat(deliveryCustom) || 0
      : parseFloat(deliverySelect) || 0;
  const originalVal = parseFloat(originalPriceIQD) || 0;
  const finalPricePreview = originalVal - depositVal + deliveryVal;

  const editId = editingOrder?.id || '';
  const uniqueCount = Math.max(0, parseInt(uniqueCountStr, 10) || 0);
  const existingInShipment = calculateShipmentProductsCount(
    shipmentNumber,
    allOrders,
    editId
  );
  const projectedShipmentTotal = existingInShipment + uniqueCount;
  const remaining = Math.max(0, SHIPMENT_UNIQUE_LIMIT - projectedShipmentTotal);
  const overLimit =
    uniqueCount > SHIPMENT_UNIQUE_LIMIT ||
    projectedShipmentTotal > SHIPMENT_UNIQUE_LIMIT;

  function handleUsdChange(value: string) {
    setPriceUSD(value);
    const usd = parseFloat(value) || 0;
    const iqd = usd * USD_TO_IQD_RATE;
    setOriginalPriceIQD(value === '' ? '' : String(iqd));
  }

  function addProductRow() {
    setProductRows((prev) => [
      ...prev,
      { key: crypto.randomUUID(), url: '', quantity: '1' },
    ]);
  }

  function updateProductRow(
    key: string,
    field: 'url' | 'quantity',
    val: string
  ) {
    setProductRows((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        if (field === 'url') {
          return { ...row, url: sanitizeHttps(val) };
        }
        const parsed = parseInt(val, 10);
        return {
          ...row,
          quantity: val === '' ? '' : String(Math.max(1, parsed || 1)),
        };
      })
    );
  }

  function removeProductRow(key: string) {
    setProductRows((prev) => prev.filter((r) => r.key !== key));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanedUserCode = userCode.trim();
    const cleanedCartLink = sanitizeHttps(cartLink);
    const usdNum = parseFloat(priceUSD) || 0;
    const iqdNum = parseFloat(originalPriceIQD) || 0;

    if (
      !cleanedUserCode ||
      !shipmentNumber ||
      !orderNumber ||
      !cleanedCartLink
    ) {
      onNotify('الرجاء ملء الحقول الأساسية', 'error');
      return;
    }

    if (uniqueCountStr === '') {
      onNotify('الرجاء إدخال عدد المنتجات بدون المكرر', 'error');
      return;
    }

    const parsedUnique = parseInt(uniqueCountStr, 10);
    if (
      !Number.isInteger(parsedUnique) ||
      parsedUnique < 0 ||
      parsedUnique > SHIPMENT_UNIQUE_LIMIT
    ) {
      onNotify(
        'عدد المنتجات بدون المكرر يجب أن يكون رقمًا صحيحًا من 0 إلى 99',
        'error'
      );
      return;
    }

    const userExists = allUsers.some(
      (u) => u.code === cleanedUserCode && !u.blocked
    );
    if (!userExists) {
      onNotify('كود المستخدم غير صحيح أو محظور', 'error');
      return;
    }

    const repeatedProducts: RepeatedProduct[] = [];
    let repeatedProductsCount = 0;

    for (const row of productRows) {
      const cleanedUrl = sanitizeHttps(row.url);
      if (!cleanedUrl) continue;
      const qty = parseInt(row.quantity, 10);
      if (!Number.isInteger(qty) || qty < 1) {
        onNotify('كمية كل منتج مكرر يجب أن تكون 1 أو أكثر', 'error');
        return;
      }
      repeatedProducts.push({ url: cleanedUrl, quantity: qty });
      repeatedProductsCount += qty;
    }

    const totalProductsCount = parsedUnique + repeatedProductsCount;
    if (totalProductsCount < 1) {
      onNotify('يجب أن يحتوي الطلب على منتج واحد على الأقل', 'error');
      return;
    }

    setSaving(true);
    try {
      // Fresh read from RTDB before enforcing 99 unique product limit
      const freshSnap = await get(ref(db, 'orders'));
      const freshOrders = snapshotToArray<OrderRecord>(freshSnap);

      const shipmentProductsBefore = calculateShipmentProductsCount(
        shipmentNumber,
        freshOrders,
        editId
      );
      const shipmentProductsAfter = shipmentProductsBefore + parsedUnique;

      if (shipmentProductsAfter > SHIPMENT_UNIQUE_LIMIT) {
        const rem = Math.max(0, SHIPMENT_UNIQUE_LIMIT - shipmentProductsBefore);
        onNotify(
          `لا يمكن إضافة هذا الطلب إلى الشحنة ${shipmentNumber}. المتبقي فيها ${rem} منتج بدون المكرر فقط، بينما هذا الطلب يحتوي على ${parsedUnique} منتج بدون المكرر.`,
          'error'
        );
        setSaving(false);
        return;
      }

      const finalPriceIQD = iqdNum - depositVal + deliveryVal;
      const orderData: Omit<OrderRecord, 'id'> = {
        userCode: cleanedUserCode,
        shipmentNumber,
        orderNumber,
        cartLink: cleanedCartLink,
        priceUSD: usdNum,
        originalPriceIQD: iqdNum,
        deposit: depositVal,
        deliveryFee: deliveryVal,
        finalPriceIQD,
        uniqueProductsCount: parsedUnique,
        repeatedProducts,
        repeatedProductsCount,
        totalProductsCount,
      };

      if (editId) {
        await update(ref(db, 'orders/' + editId), orderData);
      } else {
        orderData.createdAt = new Date().toISOString();
        await set(push(ref(db, 'orders')), orderData);
      }

      onClose();
      await onSaved();
      onNotify(
        editId ? 'تم تحديث الطلب بنجاح' : 'تمت إضافة الطلب بنجاح',
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify('خطأ في حفظ الطلب', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editingOrder ? 'تعديل طلب' : 'إضافة طلب جديد'}
      subtitle={`رقم الطلب المرجعي ${orderNumber}`}
      maxWidthClass="max-w-[640px]"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div ref={autocompleteRef} className="relative">
            <label className={labelCls}>كود المستخدم (ابحث بالكتابة)</label>
            <input
              type="text"
              dir="ltr"
              value={userCode}
              onChange={(e) => {
                setUserCode(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              placeholder="V123456"
              autoComplete="off"
              className={`${inputCls} font-mono text-left`}
            />
            {showSuggestions && userMatches.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-lg shadow-lg max-h-44 overflow-y-auto z-20 divide-y divide-neutral-100">
                {userMatches.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setUserCode(u.code);
                      setShowSuggestions(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-right hover:bg-neutral-50 flex items-center justify-between text-sm transition-colors"
                  >
                    <span className="font-mono font-semibold text-[#111318]">
                      {u.code}
                    </span>
                    <span className="text-xs text-neutral-500">
                      {u.province}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>رقم الطلب</label>
            <input
              type="text"
              dir="ltr"
              value={orderNumber}
              readOnly
              className={`${readonlyInputCls} text-left`}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>رقم الشحنة</label>
          <select
            value={shipmentNumber}
            onChange={(e) => setShipmentNumber(e.target.value)}
            className={inputCls}
          >
            <option value="">اختر رقم الشحنة</option>
            {shipmentsList.map((s) => {
              const used = calculateShipmentProductsCount(
                s.shipmentNumber,
                allOrders,
                editId
              );
              const rem = Math.max(0, SHIPMENT_UNIQUE_LIMIT - used);
              return (
                <option key={s.id} value={s.shipmentNumber}>
                  {`${s.shipmentNumber} — ${used}/99 بدون المكرر (متبقي ${rem})`}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className={labelCls}>رابط السلة</label>
          <input
            type="text"
            dir="ltr"
            value={cartLink}
            onChange={(e) => setCartLink(sanitizeHttps(e.target.value))}
            placeholder="https://..."
            className={`${inputCls} text-left`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>السعر بالدولار ($)</label>
            <input
              type="number"
              dir="ltr"
              step="0.01"
              min="0"
              value={priceUSD}
              onChange={(e) => handleUsdChange(e.target.value)}
              placeholder="0.00"
              className={`${inputCls} font-mono tabular-nums text-left`}
            />
          </div>
          <div>
            <label className={labelCls}>السعر الأصلي بالدينار العراقي</label>
            <input
              type="number"
              dir="ltr"
              value={originalPriceIQD}
              readOnly
              placeholder="0"
              className={`${readonlyInputCls} text-left`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>العربون</label>
            <select
              value={depositSelect}
              onChange={(e) => setDepositSelect(e.target.value)}
              className={inputCls}
            >
              <option value="5000">5,000 دينار</option>
              <option value="10000">10,000 دينار</option>
              <option value="25000">25,000 دينار</option>
              <option value="50000">50,000 دينار</option>
              <option value="custom">مبلغ مخصص</option>
            </select>
            {depositSelect === 'custom' && (
              <input
                type="number"
                dir="ltr"
                min="0"
                step="1000"
                value={depositCustom}
                onChange={(e) => setDepositCustom(e.target.value)}
                placeholder="مبلغ العربون"
                className={`${inputCls} mt-2 font-mono tabular-nums text-left`}
              />
            )}
          </div>

          <div>
            <label className={labelCls}>سعر التوصيل</label>
            <select
              value={deliverySelect}
              onChange={(e) => setDeliverySelect(e.target.value)}
              className={inputCls}
            >
              <option value="0">مجاني</option>
              <option value="3000">3,000 دينار</option>
              <option value="5000">5,000 دينار</option>
              <option value="custom">مبلغ مخصص</option>
            </select>
            {deliverySelect === 'custom' && (
              <input
                type="number"
                dir="ltr"
                min="0"
                step="1000"
                value={deliveryCustom}
                onChange={(e) => setDeliveryCustom(e.target.value)}
                placeholder="مبلغ التوصيل"
                className={`${inputCls} mt-2 font-mono tabular-nums text-left`}
              />
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-neutral-200">
          <label className={labelCls}>عدد المنتجات بدون المكرر</label>
          <input
            type="number"
            dir="ltr"
            min="0"
            max="99"
            step="1"
            inputMode="numeric"
            value={uniqueCountStr}
            onChange={(e) => setUniqueCountStr(e.target.value)}
            placeholder="مثال: 12"
            className={`${inputCls} font-mono tabular-nums text-left`}
          />
          <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">
            اكتب عدد المنتجات غير المكررة في هذا الطلب. سيتم جمعها مع كميات
            المنتجات المكررة لحساب إجمالي منتجات الطلب.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-[13px] font-semibold text-neutral-700">
              المنتجات المكررة
            </label>
            <button
              type="button"
              onClick={addProductRow}
              className="h-8 px-3 rounded-lg bg-[#0C0D10] hover:bg-[#1E2028] text-[#EAB308] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة منتج مكرر</span>
            </button>
          </div>
          <div className="space-y-2">
            {productRows.map((row) => (
              <div
                key={row.key}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <input
                  type="text"
                  dir="ltr"
                  value={row.url}
                  onChange={(e) =>
                    updateProductRow(row.key, 'url', e.target.value)
                  }
                  placeholder="رابط المنتج https://..."
                  className={`${inputCls} flex-1 text-left`}
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    dir="ltr"
                    min="1"
                    step="1"
                    value={row.quantity}
                    onChange={(e) =>
                      updateProductRow(row.key, 'quantity', e.target.value)
                    }
                    placeholder="العدد"
                    className={`${inputCls} sm:w-24 font-mono tabular-nums text-center`}
                  />
                  <button
                    type="button"
                    onClick={() => removeProductRow(row.key)}
                    title="حذف المنتج"
                    className="h-10 w-10 rounded-lg border border-neutral-200 text-neutral-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Shipment capacity summary strip (single-level surface, zero nested shadows) */}
        <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-neutral-200 text-center">
            <div className="px-2">
              <div className="text-[11px] font-medium text-neutral-500 mb-1">
                في هذا الطلب
              </div>
              <div className="font-mono text-lg font-bold text-[#111318] tabular-nums">
                {uniqueCount}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[11px] font-medium text-neutral-500 mb-1">
                الحالي بالشحنة
              </div>
              <div className="font-mono text-lg font-bold text-[#111318] tabular-nums">
                {existingInShipment}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[11px] font-medium text-neutral-500 mb-1">
                الإجمالي بعد الحفظ
              </div>
              <div
                className={`font-mono text-lg font-bold tabular-nums ${
                  overLimit ? 'text-red-700' : 'text-[#111318]'
                }`}
                dir="ltr"
              >
                {projectedShipmentTotal} / 99
              </div>
            </div>
          </div>

          <div
            className={`text-xs font-medium pt-2.5 border-t border-neutral-200 flex items-start gap-2 ${
              overLimit ? 'text-red-700' : 'text-neutral-600'
            }`}
          >
            {overLimit && (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>
              {!shipmentNumber
                ? 'اختر رقم الشحنة لرؤية السعة المتبقية. الحد الأقصى هو 99 منتجًا بدون المكرر فقط.'
                : overLimit
                ? `لا يمكن الحفظ: عدد المنتجات بدون المكرر سيجعل الشحنة تتجاوز الحد بمقدار ${
                    projectedShipmentTotal - SHIPMENT_UNIQUE_LIMIT
                  } منتج.`
                : `يمكن الحفظ. المتبقي للشحنة: ${remaining} منتج بدون المكرر. المنتجات المكررة لا تدخل في حد 99.`}
            </span>
          </div>
        </div>

        {/* Final price summary */}
        <div className="rounded-xl bg-[#0C0D10] text-white px-5 py-3.5 flex items-center justify-between">
          <span className="text-sm font-medium text-neutral-300">
            السعر النهائي للطلب
          </span>
          <span className="font-mono text-lg font-bold text-[#EAB308] tabular-nums">
            {formatNumber(finalPricePreview)} د.ع
          </span>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 text-sm font-medium transition-colors"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving || overLimit}
            className="h-10 px-6 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-45 disabled:cursor-not-allowed text-[#0C0D10] text-sm font-bold inline-flex items-center gap-2 transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>حفظ الطلب</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ============================================================================
   5. Repeated Products Modal
   ============================================================================ */
interface RepeatedProductsModalProps {
  order: OrderRecord | null;
  onClose: () => void;
}

export function RepeatedProductsModal({
  order,
  onClose,
}: RepeatedProductsModalProps) {
  const products = order?.repeatedProducts || [];
  return (
    <ModalShell
      open={Boolean(order)}
      onClose={onClose}
      title="المنتجات المكررة"
      subtitle={order ? `الطلب ${order.orderNumber}` : undefined}
      maxWidthClass="max-w-[480px]"
    >
      {products.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-500">
          لا توجد منتجات مكررة في هذا الطلب
        </p>
      ) : (
        <div className="divide-y divide-neutral-200">
          {products.map((p, idx) => (
            <div
              key={`${p.url}-${idx}`}
              className="py-3 flex items-center justify-between gap-4"
            >
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-lg bg-[#0C0D10] hover:bg-[#1E2028] text-[#EAB308] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>عرض المنتج</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <span className="text-sm font-semibold text-[#111318] tabular-nums">
                العدد: {p.quantity || 1}
              </span>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
}

/* ============================================================================
   6. Order Details Modal
   ============================================================================ */
interface OrderDetailsModalProps {
  order: OrderRecord | null;
  onClose: () => void;
}

export function OrderDetailsModal({ order, onClose }: OrderDetailsModalProps) {
  return (
    <ModalShell
      open={Boolean(order)}
      onClose={onClose}
      title="تفاصيل الطلب"
      subtitle={order ? `المرجع ${order.orderNumber}` : undefined}
      maxWidthClass="max-w-[540px]"
    >
      {order && (
        <div className="space-y-5">
          <dl className="divide-y divide-neutral-200 text-sm">
            <DetailRow label="رقم الطلب" value={order.orderNumber} mono />
            <DetailRow label="كود المستخدم" value={order.userCode} mono />
            <DetailRow label="رقم الشحنة" value={order.shipmentNumber} mono />
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-neutral-500 font-medium">رابط السلة</dt>
              <dd>
                <a
                  href={order.cartLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#111318] hover:text-[#CA8A04] underline underline-offset-4 font-semibold inline-flex items-center gap-1"
                >
                  <span>فتح الرابط</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </dd>
            </div>
            <DetailRow
              label="السعر بالدولار"
              value={`$${order.priceUSD || 0}`}
              mono
            />
            <DetailRow
              label="السعر الأصلي بالدينار"
              value={`${formatNumber(order.originalPriceIQD || 0)} د.ع`}
              mono
            />
            <DetailRow
              label="العربون"
              value={`${formatNumber(order.deposit || 0)} د.ع`}
              mono
            />
            <DetailRow
              label="سعر التوصيل"
              value={`${formatNumber(order.deliveryFee || 0)} د.ع`}
              mono
            />
            <DetailRow
              label="السعر النهائي"
              value={`${formatNumber(order.finalPriceIQD || 0)} د.ع`}
              mono
              emphasize
            />
            <DetailRow
              label="المنتجات بدون المكرر"
              value={String(Number(order.uniqueProductsCount) || 0)}
              mono
            />
            <DetailRow
              label="عدد المنتجات المكررة"
              value={String(getRepeatedProductsCountFromOrder(order))}
              mono
            />
            <DetailRow
              label="إجمالي منتجات الطلب"
              value={String(getOrderProductsCount(order))}
              mono
              emphasize
            />
          </dl>

          <div className="pt-2 border-t border-neutral-200">
            <h3 className="text-xs font-bold text-neutral-600 mb-2.5">
              المنتجات المكررة
            </h3>
            {(order.repeatedProducts || []).length === 0 ? (
              <p className="text-sm text-neutral-500">لا يوجد</p>
            ) : (
              <div className="divide-y divide-neutral-200 text-sm">
                {(order.repeatedProducts || []).map((p, idx) => (
                  <div
                    key={`${p.url}-${idx}`}
                    className="py-2 flex items-center justify-between gap-4"
                  >
                    {p.url ? (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#111318] hover:text-[#CA8A04] underline underline-offset-4 font-medium inline-flex items-center gap-1"
                      >
                        <span>رابط المنتج</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-neutral-400">لا يوجد رابط</span>
                    )}
                    <span className="font-mono tabular-nums text-neutral-700">
                      العدد: {p.quantity || 1}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
}

/* ============================================================================
   7. Non-blocking Confirm Dialog (replaces window.confirm cleanly)
   ============================================================================ */
interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'تأكيد الحذف',
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onCancel}
      title={title}
      maxWidthClass="max-w-[400px]"
    >
      <p className="text-sm text-neutral-600 leading-relaxed mb-6">{message}</p>
      <div className="flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 px-4 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 text-sm font-medium transition-colors"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-10 px-5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors"
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
  emphasize = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  emphasize?: boolean;
}) {
  return (
    <div className="py-2.5 flex items-center justify-between gap-4">
      <dt className="text-neutral-500 font-medium">{label}</dt>
      <dd
        className={`${mono ? 'font-mono tabular-nums' : ''} ${
          emphasize ? 'font-bold text-[#111318]' : 'font-medium text-[#111318]'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
