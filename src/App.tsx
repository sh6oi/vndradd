import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Package,
  ClipboardList,
  Calculator,
  Search,
  Plus,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Pencil,
  Trash2,
  ShieldBan,
  ShieldCheck,
  Eye,
  Layers,
  CheckCircle2,
  AlertCircle,
  ArrowLeftRight,
  Loader2,
} from 'lucide-react';
import {
  auth,
  db,
  ref,
  get,
  update,
  remove,
  signOut,
  onAuthStateChanged,
  FirebaseUser,
  UserRecord,
  ShipmentRecord,
  OrderRecord,
  SHIPMENT_STATUSES,
  USD_TO_IQD_RATE,
  SHIPMENT_UNIQUE_LIMIT,
  snapshotToArray,
  formatNumber,
  calculateShipmentProductsCount,
  calculateShipmentTotal,
} from './lib/firebase';
import { LoginScreen } from './components/LoginScreen';
import {
  UserModal,
  UserInfoModal,
  ShipmentModal,
  OrderModal,
  RepeatedProductsModal,
  OrderDetailsModal,
  ConfirmModal,
} from './components/Modals';

type SectionKey = 'users' | 'shipments' | 'orders' | 'calculator';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => Promise<void> | void;
}

const SECTION_META: Record<
  SectionKey,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  users: { label: 'إدارة المستخدمين', icon: Users },
  shipments: { label: 'إدارة الشحنات', icon: Package },
  orders: { label: 'إدارة الطلبات', icon: ClipboardList },
  calculator: { label: 'حساب السعر', icon: Calculator },
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);

  const [activeSection, setActiveSection] = useState<SectionKey>('users');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [allUsers, setAllUsers] = useState<UserRecord[]>([]);
  const [allShipments, setAllShipments] = useState<ShipmentRecord[]>([]);
  const [allOrders, setAllOrders] = useState<OrderRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Search filters
  const [userSearch, setUserSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');

  // Calculator
  const [calcUsd, setCalcUsd] = useState('');

  // Modals state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [infoUser, setInfoUser] = useState<UserRecord | null>(null);

  const [shipmentModalOpen, setShipmentModalOpen] = useState(false);

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [detailsOrder, setDetailsOrder] = useState<OrderRecord | null>(null);
  const [repeatedOrder, setRepeatedOrder] = useState<OrderRecord | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      const id = Date.now();
      setToast({ id, message, type });
      setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const loadUsers = useCallback(async () => {
    const snapshot = await get(ref(db, 'users'));
    const list = snapshotToArray<UserRecord>(snapshot);
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    setAllUsers(list);
  }, []);

  const loadOrders = useCallback(async () => {
    const snapshot = await get(ref(db, 'orders'));
    const list = snapshotToArray<OrderRecord>(snapshot);
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    setAllOrders(list);
  }, []);

  const loadShipments = useCallback(async () => {
    const snapshot = await get(ref(db, 'shipments'));
    const list = snapshotToArray<ShipmentRecord>(snapshot);
    setAllShipments(list);
  }, []);

  const loadAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      await Promise.all([loadUsers(), loadOrders(), loadShipments()]);
    } catch (err) {
      console.error(err);
      notify('تعذر تحميل البيانات من قاعدة البيانات', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [loadUsers, loadOrders, loadShipments, notify]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (user) {
        loadAllData();
      } else {
        setAllUsers([]);
        setAllShipments([]);
        setAllOrders([]);
      }
    });
    return () => unsubscribe();
  }, [loadAllData]);

  function handleSelectSection(section: SectionKey) {
    setActiveSection(section);
    setSidebarOpen(false);
    if (section === 'users') loadUsers();
    if (section === 'shipments') loadShipments();
    if (section === 'orders') loadOrders();
  }

  async function handleLogout() {
    try {
      await signOut(auth);
    } catch (err) {
      console.error(err);
      notify('حدث خطأ أثناء تسجيل الخروج', 'error');
    }
  }

  // User actions
  function openAddUser() {
    setEditingUser(null);
    setUserModalOpen(true);
  }

  function openEditUser(user: UserRecord) {
    setEditingUser(user);
    setUserModalOpen(true);
  }

  function showUserInfoByCode(code: string) {
    const found = allUsers.find((u) => u.code === code);
    if (found) setInfoUser(found);
  }

  async function toggleBlockUser(user: UserRecord) {
    try {
      await update(ref(db, 'users/' + user.id), { blocked: !user.blocked });
      await loadUsers();
      notify(
        user.blocked ? 'تم فك الحظر عن المستخدم' : 'تم حظر المستخدم',
        'success'
      );
    } catch (err) {
      console.error(err);
      notify('تعذر تحديث حالة المستخدم', 'error');
    }
  }

  function requestDeleteUser(user: UserRecord) {
    setConfirmDialog({
      open: true,
      title: 'حذف المستخدم',
      message: `هل تريد حذف المستخدم (${user.code})؟ لا يمكن التراجع عن هذا الإجراء.`,
      onConfirm: async () => {
        setConfirmDialog((c) => ({ ...c, open: false }));
        try {
          await remove(ref(db, 'users/' + user.id));
          await loadUsers();
          notify('تم حذف المستخدم', 'success');
        } catch (err) {
          console.error(err);
          notify('تعذر حذف المستخدم', 'error');
        }
      },
    });
  }

  // Shipment actions
  async function updateShipmentStatus(id: string, status: string) {
    try {
      await update(ref(db, 'shipments/' + id), { status });
      await loadShipments();
      notify('تم تحديث حالة الشحنة', 'success');
    } catch (err) {
      console.error(err);
      notify('تعذر تحديث حالة الشحنة', 'error');
    }
  }

  function requestDeleteShipment(shipment: ShipmentRecord) {
    setConfirmDialog({
      open: true,
      title: 'حذف الشحنة',
      message: `هل تريد حذف الشحنة (${shipment.shipmentNumber})؟`,
      onConfirm: async () => {
        setConfirmDialog((c) => ({ ...c, open: false }));
        try {
          await remove(ref(db, 'shipments/' + shipment.id));
          await loadShipments();
          notify('تم حذف الشحنة', 'success');
        } catch (err) {
          console.error(err);
          notify('تعذر حذف الشحنة', 'error');
        }
      },
    });
  }

  // Order actions
  function openAddOrder() {
    setEditingOrder(null);
    setOrderModalOpen(true);
  }

  function openEditOrder(order: OrderRecord) {
    setEditingOrder(order);
    setOrderModalOpen(true);
  }

  function requestDeleteOrder(order: OrderRecord) {
    setConfirmDialog({
      open: true,
      title: 'حذف الطلب',
      message: `هل تريد حذف الطلب (${order.orderNumber})؟`,
      onConfirm: async () => {
        setConfirmDialog((c) => ({ ...c, open: false }));
        try {
          await remove(ref(db, 'orders/' + order.id));
          await loadOrders();
          notify('تم حذف الطلب', 'success');
        } catch (err) {
          console.error(err);
          notify('تعذر حذف الطلب', 'error');
        }
      },
    });
  }

  // Filtered lists
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        (u.code || '').toLowerCase().includes(q) ||
        (u.instagram || '').toLowerCase().includes(q) ||
        (u.province || '').includes(userSearch.trim())
    );
  }, [allUsers, userSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return allOrders;
    return allOrders.filter(
      (o) =>
        (o.orderNumber || '').toLowerCase().includes(q) ||
        (o.shipmentNumber || '').toLowerCase().includes(q) ||
        (o.userCode || '').toLowerCase().includes(q)
    );
  }, [allOrders, orderSearch]);

  // Real derived totals for section summaries (no fabricated metrics)
  const activeUsersCount = useMemo(
    () => allUsers.filter((u) => !u.blocked).length,
    [allUsers]
  );
  const blockedUsersCount = allUsers.length - activeUsersCount;

  const totalShipmentsValue = useMemo(
    () =>
      allShipments.reduce(
        (sum, s) =>
          sum + calculateShipmentTotal(s.shipmentNumber, allOrders, allUsers),
        0
      ),
    [allShipments, allOrders, allUsers]
  );

  const deliveredShipmentsCount = useMemo(
    () => allShipments.filter((s) => s.status === 'تم التسليم').length,
    [allShipments]
  );

  const totalOrdersFinalIQD = useMemo(
    () => allOrders.reduce((sum, o) => sum + (o.finalPriceIQD || 0), 0),
    [allOrders]
  );

  const totalOrdersUniqueProducts = useMemo(
    () =>
      allOrders.reduce(
        (sum, o) => sum + (Number(o.uniqueProductsCount) || 0),
        0
      ),
    [allOrders]
  );

  const calcIqdValue = (parseFloat(calcUsd) || 0) * USD_TO_IQD_RATE;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0C0D10] flex items-center justify-center">
        <div className="flex items-center gap-3 text-neutral-300">
          <Loader2 className="w-5 h-5 animate-spin text-[#EAB308]" />
          <span className="text-sm font-medium">جاري تحميل لوحة الإدارة...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  const CurrentIcon = SECTION_META[activeSection].icon;

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-[#111318]">
      {/* Mobile drawer backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0C0D10]/55 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Obsidian Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-50 h-screen w-[264px] shrink-0 bg-[#0C0D10] text-white flex flex-col border-l border-white/10 transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EAB308] text-[#0C0D10] flex items-center justify-center font-mono text-lg font-bold">
              V
            </div>
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="font-mono text-base font-bold tracking-wider text-white">
                VNDR
              </span>
              <span className="text-xs font-medium text-neutral-400">
                الإدارة
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="إغلاق القائمة"
            className="lg:hidden w-8 h-8 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {(Object.keys(SECTION_META) as SectionKey[]).map((key) => {
            const { label, icon: Icon } = SECTION_META[key];
            const isActive = activeSection === key;
            const count =
              key === 'users'
                ? allUsers.length
                : key === 'shipments'
                ? allShipments.length
                : key === 'orders'
                ? allOrders.length
                : null;

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectSection(key)}
                className={`w-full h-11 px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white/[0.09] text-[#EAB308]'
                    : 'text-neutral-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? 'text-[#EAB308]' : 'text-neutral-400'
                    }`}
                  />
                  <span>{label}</span>
                </span>
                {count !== null && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-[#EAB308]' : 'text-neutral-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account & Sign-out */}
        <div className="p-4 border-t border-white/10 space-y-3 shrink-0">
          {currentUser.email && (
            <div className="px-2">
              <div className="text-[11px] text-neutral-500 mb-0.5">
                حساب المشرف
              </div>
              <div
                dir="ltr"
                className="text-xs font-mono text-neutral-300 truncate text-right"
              >
                {currentUser.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-10 px-3.5 rounded-xl border border-white/15 hover:border-[#EAB308]/60 hover:bg-white/[0.05] text-neutral-200 hover:text-[#EAB308] text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل خروج</span>
          </button>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (3-zone clean contract) */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-neutral-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden w-10 h-10 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-[#111318] flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-neutral-400 whitespace-nowrap">
                لوحة الإدارة
              </span>
              <span className="hidden sm:inline text-neutral-300">/</span>
              <span className="flex items-center gap-2 font-bold text-[#111318] truncate">
                <CurrentIcon className="w-4 h-4 text-neutral-500 shrink-0" />
                <span className="truncate">
                  {SECTION_META[activeSection].label}
                </span>
              </span>
            </div>
          </div>

          <div className="shrink-0">
            {activeSection === 'users' && (
              <button
                type="button"
                onClick={openAddUser}
                className="h-10 px-4 rounded-xl bg-[#EAB308] hover:bg-[#CA8A04] text-[#0C0D10] text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مستخدم</span>
              </button>
            )}
            {activeSection === 'shipments' && (
              <button
                type="button"
                onClick={() => setShipmentModalOpen(true)}
                className="h-10 px-4 rounded-xl bg-[#EAB308] hover:bg-[#CA8A04] text-[#0C0D10] text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة شحنة</span>
              </button>
            )}
            {activeSection === 'orders' && (
              <button
                type="button"
                onClick={openAddOrder}
                className="h-10 px-4 rounded-xl bg-[#EAB308] hover:bg-[#CA8A04] text-[#0C0D10] text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة طلب</span>
              </button>
            )}
            {activeSection === 'calculator' && (
              <button
                type="button"
                onClick={() => setCalcUsd('')}
                className="h-10 px-4 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-sm font-semibold whitespace-nowrap transition-colors"
              >
                تصفير الحاسبة
              </button>
            )}
          </div>
        </header>

        {/* Main content viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {/* ==================== USERS SECTION ==================== */}
          {activeSection === 'users' && (
            <section className="space-y-6">
              {/* Unboxed KPI strip */}
              <div className="bg-white border border-neutral-200 rounded-xl grid grid-cols-3 divide-x divide-x-reverse divide-neutral-200">
                <SummaryMetric
                  label="إجمالي المستخدمين"
                  value={formatNumber(allUsers.length)}
                />
                <SummaryMetric
                  label="الحسابات النشطة"
                  value={formatNumber(activeUsersCount)}
                  tone="success"
                />
                <SummaryMetric
                  label="الحسابات المحظورة"
                  value={formatNumber(blockedUsersCount)}
                  tone={blockedUsersCount > 0 ? 'danger' : 'default'}
                />
              </div>

              {/* Table panel */}
              <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="بحث بالكود، انستغرام، محافظة..."
                      className="w-full h-10 pr-10 pl-3.5 rounded-lg border border-neutral-200 bg-neutral-50/70 focus:bg-white text-sm text-[#111318] placeholder:text-neutral-400 focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/30 transition-colors"
                    />
                  </div>
                  <div className="text-xs text-neutral-500 font-medium tabular-nums">
                    عرض {formatNumber(filteredUsers.length)} من{' '}
                    {formatNumber(allUsers.length)} مستخدم
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] border-collapse text-right">
                    <thead>
                      <tr className="bg-neutral-50/90 border-b border-neutral-200 text-xs font-semibold text-neutral-500">
                        <th className="py-3 px-4">الكود</th>
                        <th className="py-3 px-4">انستغرام</th>
                        <th className="py-3 px-4">هاتف 1</th>
                        <th className="py-3 px-4">هاتف 2</th>
                        <th className="py-3 px-4">المحافظة</th>
                        <th className="py-3 px-4">الموقع</th>
                        <th className="py-3 px-4">العنوان</th>
                        <th className="py-3 px-4">الحالة</th>
                        <th className="py-3 px-4">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {loadingData && allUsers.length === 0 ? (
                        <TableSkeletonRows cols={9} />
                      ) : filteredUsers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="py-14 text-center text-neutral-500"
                          >
                            <p className="text-sm font-medium mb-3">
                              {userSearch
                                ? 'لا توجد نتائج مطابقة لبحثك'
                                : 'لا يوجد مستخدمون مسجلون بعد'}
                            </p>
                            {!userSearch && (
                              <button
                                type="button"
                                onClick={openAddUser}
                                className="h-9 px-4 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0C0D10] text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>إضافة أول مستخدم</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => (
                          <tr
                            key={u.id}
                            className="hover:bg-neutral-50/80 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-[#111318] tabular-nums whitespace-nowrap">
                              {u.code}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <a
                                href={u.instagram}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 px-2.5 rounded-lg border border-neutral-200 hover:border-[#0C0D10] text-xs font-semibold text-[#111318] inline-flex items-center gap-1 transition-colors"
                              >
                                <span>فتح</span>
                                <ExternalLink className="w-3 h-3 text-neutral-400" />
                              </a>
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 px-4 font-mono text-xs text-neutral-700 tabular-nums text-right whitespace-nowrap"
                            >
                              {u.phone1 || '-'}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 px-4 font-mono text-xs text-neutral-500 tabular-nums text-right whitespace-nowrap"
                            >
                              {u.phone2 || '-'}
                            </td>
                            <td className="py-3 px-4 text-neutral-800 whitespace-nowrap">
                              {u.province}
                            </td>
                            <td className="py-3 px-4 text-neutral-600 whitespace-nowrap">
                              {u.province === 'ذي قار'
                                ? u.location_type || 'داخل المركز'
                                : '-'}
                            </td>
                            <td className="py-3 px-4 text-neutral-700 max-w-[200px] truncate">
                              {u.address}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`text-xs font-semibold ${
                                  u.blocked
                                    ? 'text-red-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {u.blocked ? 'محظور' : 'نشط'}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditUser(u)}
                                  className="h-8 px-2.5 rounded-lg bg-[#0C0D10] hover:bg-[#1E2028] text-white text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>تعديل</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleBlockUser(u)}
                                  className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                                    u.blocked
                                      ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                                      : 'border-neutral-200 bg-white hover:border-red-300 hover:text-red-700 text-neutral-700'
                                  }`}
                                >
                                  {u.blocked ? (
                                    <>
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                      <span>فك الحظر</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShieldBan className="w-3.5 h-3.5" />
                                      <span>حظر</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => showUserInfoByCode(u.code)}
                                  className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>معلومات</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestDeleteUser(u)}
                                  aria-label="حذف المستخدم"
                                  className="h-8 w-8 rounded-lg border border-neutral-200 bg-white hover:border-red-300 hover:bg-red-50 text-neutral-500 hover:text-red-600 inline-flex items-center justify-center transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ==================== SHIPMENTS SECTION ==================== */}
          {activeSection === 'shipments' && (
            <section className="space-y-6">
              <div className="bg-white border border-neutral-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-neutral-200">
                <SummaryMetric
                  label="إجمالي الشحنات"
                  value={formatNumber(allShipments.length)}
                />
                <SummaryMetric
                  label="تم تسليمها"
                  value={formatNumber(deliveredShipmentsCount)}
                  tone="success"
                />
                <SummaryMetric
                  label="القيمة الإجمالية للشحنات"
                  value={`${formatNumber(totalShipmentsValue)} د.ع`}
                />
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-right">
                    <thead>
                      <tr className="bg-neutral-50/90 border-b border-neutral-200 text-xs font-semibold text-neutral-500">
                        <th className="py-3 px-4">رقم الشحنة</th>
                        <th className="py-3 px-4">الحالة</th>
                        <th className="py-3 px-4">السعر الإجمالي</th>
                        <th className="py-3 px-4">المنتجات بدون المكرر</th>
                        <th className="py-3 px-4">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {loadingData && allShipments.length === 0 ? (
                        <TableSkeletonRows cols={5} />
                      ) : allShipments.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-14 text-center text-neutral-500"
                          >
                            <p className="text-sm font-medium mb-3">
                              لا توجد شحنات مضافة حالياً
                            </p>
                            <button
                              type="button"
                              onClick={() => setShipmentModalOpen(true)}
                              className="h-9 px-4 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0C0D10] text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>إضافة أول شحنة</span>
                            </button>
                          </td>
                        </tr>
                      ) : (
                        allShipments.map((s) => {
                          const total = calculateShipmentTotal(
                            s.shipmentNumber,
                            allOrders,
                            allUsers
                          );
                          const productsCount = calculateShipmentProductsCount(
                            s.shipmentNumber,
                            allOrders
                          );
                          const pct = Math.min(
                            100,
                            Math.round(
                              (productsCount / SHIPMENT_UNIQUE_LIMIT) * 100
                            )
                          );
                          const isFull = productsCount >= SHIPMENT_UNIQUE_LIMIT;
                          const isNear = !isFull && productsCount >= 85;

                          return (
                            <tr
                              key={s.id}
                              className="hover:bg-neutral-50/80 transition-colors"
                            >
                              <td className="py-3.5 px-4 font-mono font-semibold text-[#111318] whitespace-nowrap">
                                {s.shipmentNumber}
                              </td>
                              <td className="py-3.5 px-4">
                                <select
                                  value={s.status}
                                  onChange={(e) =>
                                    updateShipmentStatus(s.id, e.target.value)
                                  }
                                  className="h-9 min-w-[180px] px-3 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-[#111318] focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/35 transition-colors"
                                >
                                  {SHIPMENT_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3.5 px-4 font-mono font-semibold text-[#111318] tabular-nums whitespace-nowrap">
                                {formatNumber(total)} د.ع
                              </td>
                              <td className="py-3.5 px-4 min-w-[200px]">
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <span
                                      className={`font-mono font-semibold tabular-nums ${
                                        isFull
                                          ? 'text-red-700'
                                          : isNear
                                          ? 'text-amber-700'
                                          : 'text-[#111318]'
                                      }`}
                                      dir="ltr"
                                    >
                                      {productsCount} / {SHIPMENT_UNIQUE_LIMIT}
                                    </span>
                                    <span
                                      className={`text-[11px] font-medium ${
                                        isFull
                                          ? 'text-red-700'
                                          : isNear
                                          ? 'text-amber-700'
                                          : 'text-neutral-500'
                                      }`}
                                    >
                                      {isFull
                                        ? 'ممتلئة'
                                        : isNear
                                        ? 'قريبة من الحد'
                                        : 'بدون المكرر'}
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full transition-all duration-300 ${
                                        isFull
                                          ? 'bg-red-600'
                                          : isNear
                                          ? 'bg-amber-500'
                                          : 'bg-[#0C0D10]'
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => requestDeleteShipment(s)}
                                  className="h-8 px-3 rounded-lg border border-neutral-200 bg-white hover:border-red-300 hover:bg-red-50 text-neutral-600 hover:text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>حذف</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ==================== ORDERS SECTION ==================== */}
          {activeSection === 'orders' && (
            <section className="space-y-6">
              <div className="bg-white border border-neutral-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-neutral-200">
                <SummaryMetric
                  label="إجمالي الطلبات"
                  value={formatNumber(allOrders.length)}
                />
                <SummaryMetric
                  label="إجمالي المنتجات بدون المكرر"
                  value={formatNumber(totalOrdersUniqueProducts)}
                />
                <SummaryMetric
                  label="مجموع الأسعار النهائية"
                  value={`${formatNumber(totalOrdersFinalIQD)} د.ع`}
                />
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="بحث برقم الطلب، رقم الشحنة، كود المستخدم..."
                      className="w-full h-10 pr-10 pl-3.5 rounded-lg border border-neutral-200 bg-neutral-50/70 focus:bg-white text-sm text-[#111318] placeholder:text-neutral-400 focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/30 transition-colors"
                    />
                  </div>
                  <div className="text-xs text-neutral-500 font-medium tabular-nums">
                    عرض {formatNumber(filteredOrders.length)} من{' '}
                    {formatNumber(allOrders.length)} طلب
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] border-collapse text-right">
                    <thead>
                      <tr className="bg-neutral-50/90 border-b border-neutral-200 text-xs font-semibold text-neutral-500">
                        <th className="py-3 px-4">رقم الطلب</th>
                        <th className="py-3 px-4">كود المستخدم</th>
                        <th className="py-3 px-4">رقم الشحنة</th>
                        <th className="py-3 px-4">السعر النهائي</th>
                        <th className="py-3 px-4">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {loadingData && allOrders.length === 0 ? (
                        <TableSkeletonRows cols={5} />
                      ) : filteredOrders.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-14 text-center text-neutral-500"
                          >
                            <p className="text-sm font-medium mb-3">
                              {orderSearch
                                ? 'لا توجد طلبات مطابقة للبحث'
                                : 'لا توجد طلبات مسجلة بعد'}
                            </p>
                            {!orderSearch && (
                              <button
                                type="button"
                                onClick={openAddOrder}
                                className="h-9 px-4 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0C0D10] text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>إضافة أول طلب</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((o) => (
                          <tr
                            key={o.id}
                            className="hover:bg-neutral-50/80 transition-colors"
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setDetailsOrder(o)}
                                className="font-mono text-xs font-semibold text-[#111318] hover:text-[#CA8A04] underline underline-offset-4 decoration-neutral-300 hover:decoration-[#CA8A04] transition-colors"
                              >
                                {o.orderNumber}
                              </button>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => showUserInfoByCode(o.userCode)}
                                className="font-mono text-xs font-semibold text-neutral-700 hover:text-[#111318] underline underline-offset-4 decoration-neutral-300 transition-colors"
                              >
                                {o.userCode}
                              </button>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-semibold text-[#111318]">
                                  {o.shipmentNumber}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="text-neutral-300"
                                >
                                  ·
                                </span>
                                <span className="text-neutral-500 tabular-nums">
                                  {Number(o.uniqueProductsCount) || 0} بدون
                                  المكرر
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-[#111318] tabular-nums whitespace-nowrap">
                              {formatNumber(o.finalPriceIQD || 0)} د.ع
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditOrder(o)}
                                  className="h-8 px-2.5 rounded-lg bg-[#0C0D10] hover:bg-[#1E2028] text-white text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>تعديل</span>
                                </button>
                                <a
                                  href={o.cartLink || '#'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                >
                                  <span>رؤية السلة</span>
                                  <ExternalLink className="w-3 h-3 text-neutral-400" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => setRepeatedOrder(o)}
                                  className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                >
                                  <Layers className="w-3.5 h-3.5 text-neutral-400" />
                                  <span>المكررة</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestDeleteOrder(o)}
                                  aria-label="حذف الطلب"
                                  className="h-8 w-8 rounded-lg border border-neutral-200 bg-white hover:border-red-300 hover:bg-red-50 text-neutral-500 hover:text-red-600 inline-flex items-center justify-center transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ==================== CALCULATOR SECTION ==================== */}
          {activeSection === 'calculator' && (
            <section className="max-w-2xl mx-auto">
              <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
                <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#111318]">
                      حاسبة السعر
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      تحويل فوري من الدولار الأمريكي إلى الدينار العراقي
                    </p>
                  </div>
                  <div className="text-xs text-neutral-500 font-mono tabular-nums flex items-center gap-1.5">
                    <span>1 USD</span>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-neutral-400" />
                    <span>{formatNumber(USD_TO_IQD_RATE)} IQD</span>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  <div>
                    <label
                      htmlFor="admin-usd-input"
                      className="block text-[13px] font-semibold text-neutral-700 mb-2"
                    >
                      السعر بالدولار ($)
                    </label>
                    <input
                      id="admin-usd-input"
                      type="number"
                      dir="ltr"
                      min="0"
                      step="0.01"
                      value={calcUsd}
                      onChange={(e) => setCalcUsd(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-14 px-4 rounded-xl border border-neutral-300 bg-white font-mono text-2xl font-semibold text-[#111318] tabular-nums text-left focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/40 transition-colors"
                    />
                  </div>

                  {/* Quick value buttons */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-neutral-500 ml-1">
                      قيم سريعة:
                    </span>
                    {[10, 25, 50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCalcUsd(String(preset))}
                        className="h-8 px-3 rounded-lg border border-neutral-200 hover:border-[#0C0D10] bg-neutral-50 hover:bg-white font-mono text-xs font-semibold text-neutral-700 tabular-nums transition-colors"
                      >
                        ${preset}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl bg-[#0C0D10] text-white p-6 text-center space-y-1.5">
                    <div className="text-xs font-medium text-neutral-400">
                      السعر بالدينار العراقي
                    </div>
                    <div
                      id="admin-iqd-result"
                      className="font-mono text-3xl sm:text-4xl font-bold text-[#EAB308] tabular-nums tracking-tight"
                    >
                      {formatNumber(calcIqdValue)}
                      <span className="text-base font-sans font-semibold text-neutral-400 mr-2">
                        د.ع
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* ==================== MODALS ==================== */}
      <UserModal
        open={userModalOpen}
        editingUser={editingUser}
        allUsers={allUsers}
        onClose={() => setUserModalOpen(false)}
        onSaved={loadUsers}
        onNotify={notify}
      />

      <UserInfoModal user={infoUser} onClose={() => setInfoUser(null)} />

      <ShipmentModal
        open={shipmentModalOpen}
        onClose={() => setShipmentModalOpen(false)}
        onSaved={loadShipments}
        onNotify={notify}
      />

      <OrderModal
        open={orderModalOpen}
        editingOrder={editingOrder}
        allUsers={allUsers}
        allOrders={allOrders}
        onClose={() => setOrderModalOpen(false)}
        onSaved={async () => {
          await loadOrders();
          await loadShipments();
        }}
        onNotify={notify}
      />

      <RepeatedProductsModal
        order={repeatedOrder}
        onClose={() => setRepeatedOrder(null)}
      />

      <OrderDetailsModal
        order={detailsOrder}
        onClose={() => setDetailsOrder(null)}
      />

      <ConfirmModal
        open={confirmDialog.open}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onCancel={() => setConfirmDialog((c) => ({ ...c, open: false }))}
        onConfirm={confirmDialog.onConfirm}
      />

      {/* Non-blocking Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-5 z-[60] max-w-sm px-4 py-3 rounded-xl border shadow-lg flex items-start gap-2.5 text-sm font-medium ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-[#0C0D10] border-white/10 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#EAB308] shrink-0 mt-0.5" />
          )}
          <span className="leading-snug">{toast.message}</span>
        </div>
      )}
    </div>
  );
}

function SummaryMetric({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'success' | 'danger';
}) {
  const toneClass =
    tone === 'success'
      ? 'text-emerald-700'
      : tone === 'danger'
      ? 'text-red-700'
      : 'text-[#111318]';

  return (
    <div className="px-5 py-4">
      <div className="text-xs font-medium text-neutral-500 mb-1">{label}</div>
      <div className={`font-mono text-xl font-bold tabular-nums ${toneClass}`}>
        {value}
      </div>
    </div>
  );
}

function TableSkeletonRows({ cols }: { cols: number }) {
  return (
    <>
      {[0, 1, 2, 3].map((row) => (
        <tr key={row}>
          {Array.from({ length: cols }).map((_, idx) => (
            <td key={idx} className="py-3.5 px-4">
              <div className="h-4 bg-neutral-100 rounded animate-pulse w-3/4" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
