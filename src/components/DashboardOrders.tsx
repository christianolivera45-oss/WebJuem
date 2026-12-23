import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ShopState, Order, Product, ProductVariant, calculateMlCommission } from "../types";
import { normalizeText } from "../utils/shopLogic.tsx";
import {
  buildProductLookup,
  calculateOrderFinancials,
  computeComboCostFromLookup,
  getOrderReturnedQtyByIndex,
  isFinancialActiveStatus,
  isMercadoLibreChannel,
  isReturnedOrder,
  resolveOrderItemUnitCost
} from "../utils/finance";
import { OrderReturnModal } from "./OrderReturnModal";
import { 
  Search, 
  Clock, 
  CheckCircle, 
  AlertTriangle, 
  XCircle, 
  Phone, 
  Mail, 
  Calendar, 
  ChevronDown, 
  ChevronUp, 
  DollarSign, 
  ShoppingBag,
  ExternalLink,
  Tag as TagIcon,
  Trash2,
  Plus,
  X,
  Percent,
  Store,
  Filter,
  ArrowRight,
  User,
  MapPin,
  AlertCircle,
  Edit,
  Truck,
  Handshake,
  Scale,
  RefreshCw,
  RotateCcw,
  Copy,
  Check
} from "lucide-react";

interface DashboardOrdersProps {
  store: ShopState;
  authToken?: string;
  onUpdateStatus: (id: string, status: string) => Promise<void>;
  onDeleteOrder: (id: string) => Promise<void>;
  onOrderCreated?: (newOrder: Order) => void;
  onOrderUpdated?: (updatedOrder: Order) => void;
  onOrderReturnProcessed?: (payload: { order?: Order; state?: ShopState; message?: string }) => void;
  onRefreshStore?: () => Promise<void>;
  initialStatusFilter?: string;
  initialExpandedOrderId?: string | null;
  onNavigateAdminSection?: (section: any) => void;
}

const formatUYU = (val: number): string => {
  const num = Number(val || 0);
  const hasDecimals = Math.abs(num - Math.round(num)) > 0.004;
  return num.toLocaleString("es-AR", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2
  });
};

export const DashboardOrders: React.FC<DashboardOrdersProps> = ({ 
  store, 
  authToken,
  onUpdateStatus, 
  onDeleteOrder,
  onOrderCreated,
  onOrderUpdated,
  onOrderReturnProcessed,
  onRefreshStore,
  initialStatusFilter,
  initialExpandedOrderId,
  onNavigateAdminSection
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter || "all");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");

  const nowRef = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(nowRef.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(nowRef.getFullYear());
  const [isHistoricView, setIsHistoricView] = useState<boolean>(false);
  
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // New sale modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [newSaleCustomerName, setNewSaleCustomerName] = useState("Cliente WhatsApp / Consumidor final");
  const [newSaleCustomerEmail, setNewSaleCustomerEmail] = useState("");
  const [newSaleCustomerPhone, setNewSaleCustomerPhone] = useState("");
  const [newSaleCustomerAddress, setNewSaleCustomerAddress] = useState("");
  const [newSaleDeliveryHours, setNewSaleDeliveryHours] = useState("");
  const [newSaleShippingStatus, setNewSaleShippingStatus] = useState<string>("Pendiente");
  const [newSaleShippingCost, setNewSaleShippingCost] = useState<number>(0);
  const [newSaleMlShippingFee, setNewSaleMlShippingFee] = useState<string | number>(0);
  const [newSaleDiscountAmount, setNewSaleDiscountAmount] = useState<string | number>(0);
  const [newSaleCouponCode, setNewSaleCouponCode] = useState("");
  const [newSaleNotes, setNewSaleNotes] = useState("");
  const [newSaleDeposito, setNewSaleDeposito] = useState<"Pinamar" | "Montevideo">("Pinamar");
  const [newSaleCanal, setNewSaleCanal] = useState("WhatsApp");
  const [newSaleStatus, setNewSaleStatus] = useState<"pago_aprobado" | "pago_pendiente" | "pago_rechazado">("pago_aprobado");
  const [newSaleBypassStockDeduction, setNewSaleBypassStockDeduction] = useState(false);
  const [newSaleDate, setNewSaleDate] = useState(() => {
    const d = new Date();
    const offset = d.getTimezoneOffset();
    const localDate = new Date(d.getTime() - (offset * 60 * 1000));
    return localDate.toISOString().split("T")[0];
  });
  const [newSaleItems, setNewSaleItems] = useState<any[]>([]);
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSubmittingNewSale, setIsSubmittingNewSale] = useState(false);
  const [newSaleErrorMessage, setNewSaleErrorMessage] = useState<string | null>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const modalBackdropMouseDownRef = useRef(false);

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(initialExpandedOrderId || null);

  // Prevent background scroll and support ESC to close modal
  useEffect(() => {
    if (!isModalOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsModalOpen(false);
        setEditingOrderId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isModalOpen]);

  useEffect(() => {
    if (initialStatusFilter !== undefined) {
      setStatusFilter(initialStatusFilter);
      setCurrentPage(1);
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialExpandedOrderId) {
      setExpandedOrderId(initialExpandedOrderId);
      setTimeout(() => {
        const el = document.getElementById(`order-row-${initialExpandedOrderId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 250);
    }
  }, [initialExpandedOrderId]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeletingLoading, setIsDeletingLoading] = useState<string | null>(null);
  const [returnModalOrder, setReturnModalOrder] = useState<Order | null>(null);

  // Mercado Pago on-demand sync state
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<{ id: string; msg: string } | null>(null);
  const [syncErrorMsg, setSyncErrorMsg] = useState<{ id: string; msg: string } | null>(null);

  const handleSyncMercadoPago = async (orderId: string) => {
    setSyncingOrderId(orderId);
    setSyncSuccessMsg(null);
    setSyncErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/sync-mercadopago`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken || localStorage.getItem("apex_admin_token") || ""}`
        }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Error al sincronizar con Mercado Pago.");
      }
      setSyncSuccessMsg({ id: orderId, msg: "¡Sincronizado con Mercado Pago con éxito!" });
      if (onOrderUpdated && data.order) {
        onOrderUpdated(data.order);
      }
      if (onRefreshStore) {
        await onRefreshStore();
      }
      setTimeout(() => {
        setSyncSuccessMsg(null);
      }, 4000);
    } catch (err: any) {
      setSyncErrorMsg({ id: orderId, msg: err.message || "No se pudo sincronizar con Mercado Pago." });
      setTimeout(() => {
        setSyncErrorMsg(null);
      }, 6000);
    } finally {
      setSyncingOrderId(null);
    }
  };

  const orders: Order[] = store.orders || [];
  const productsList: Product[] = store.products || [];
  const productLookup = React.useMemo(
    () => buildProductLookup(productsList, store.historicalProductCosts),
    [productsList, store.historicalProductCosts]
  );

  // Pre-compute and memoize financial breakdowns per order to avoid recalculating on filter/search/expand
  const orderFinancialsMap = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateOrderFinancials>>();
    for (const o of orders) {
      map.set(o.id, calculateOrderFinancials(o, productLookup));
    }
    return map;
  }, [orders, productLookup]);

  // Formula helper to compute cost, net profit, and branch splits via unified JUEM finance engine
  const getOrderCostAndProfit = (order: Order, _products?: Product[]) => {
    const b = orderFinancialsMap.get(order.id) || calculateOrderFinancials(order, productLookup);
    return {
      totalCost: b.cmv,
      gananciaNeta: b.netOperatingProfit,
      totalPriceProducts: b.productSalesNet,
      totalComisionML: b.comisionML,
      mlShippingFee: b.mlShippingFee,
      mlNetTotal: b.mlNetTotal,
      paymentFee: b.paymentFee,
      missingCostItemsCount: b.missingCostItemsCount,
      franquiciaTotal: b.franquiciaTotal,
      juemTotal: b.juemTotal,
      hasReturns: b.hasReturns,
      isTotalReturn: b.isTotalReturn,
      isPartialReturn: b.isPartialReturn,
      refundedProductAmount: b.refundedProductAmount,
      extraReturnShippingCost: b.extraReturnShippingCost,
      nonRefundedPlatformFees: b.nonRefundedPlatformFees,
      damagedMerchandiseCost: b.damagedMerchandiseCost,
      returnedUnitsCount: b.returnedUnitsCount
    };
  };

  // Metrics (computed over all financially active orders: approved + refunded/returned so non-refunded ML fees remain accounted)
  const approvedOrders = React.useMemo(
    () => orders.filter(o => o.status === "pago_aprobado"),
    [orders]
  );

  const financialOrders = React.useMemo(
    () => orders.filter(o => isFinancialActiveStatus(o.status)),
    [orders]
  );

  const totalReturnedCount = React.useMemo(
    () => orders.filter(o => isReturnedOrder(o)).length,
    [orders]
  );

  const {
    totalApprovedCount,
    totalFacturado,
    totalGananciaNeta,
    totalFranquicia,
    totalJuem
  } = React.useMemo(() => {
    let fact = 0;
    let gan = 0;
    let franq = 0;
    let juem = 0;
    for (const o of financialOrders) {
      const b = orderFinancialsMap.get(o.id) || calculateOrderFinancials(o, productLookup);
      fact += b.productSalesNet;
      gan += b.netOperatingProfit;
      franq += b.franquiciaTotal;
      juem += b.juemTotal;
    }
    return {
      totalApprovedCount: approvedOrders.length,
      totalFacturado: fact,
      totalGananciaNeta: gan,
      totalFranquicia: franq,
      totalJuem: juem
    };
  }, [approvedOrders.length, financialOrders, orderFinancialsMap, productLookup]);

  // MONTHLY METRICS CALCULATIONS (Selected Month & Year)
  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];
  const selectedMonthName = monthNames[selectedMonth];

  // Dynamic selector options based on existing orders
  const monthYearOptions = React.useMemo(() => {
    const options: { year: number; month: number; label: string }[] = [];
    const seen = new Set<string>();

    // Always include current month/year
    const curY = nowRef.getFullYear();
    const curM = nowRef.getMonth();
    const curKey = `${curY}-${curM}`;
    options.push({
      year: curY,
      month: curM,
      label: `${monthNames[curM]} ${curY}`
    });
    seen.add(curKey);

    // Scan financially active orders
    for (const o of financialOrders) {
      if (!o.createdAt) continue;
      const d = new Date(o.createdAt);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${m}`;
      if (!seen.has(key)) {
        seen.add(key);
        options.push({
          year: y,
          month: m,
          label: `${monthNames[m]} ${y}`
        });
      }
    }

    // Sort descending chronologically
    return options.sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });
  }, [financialOrders]);

  const {
    monthlyApprovedCount,
    monthlyReturnedCount,
    monthlyFacturado,
    monthlyGananciaNeta,
    monthlyFranquicia,
    monthlyJuem
  } = React.useMemo(() => {
    const filtered = financialOrders.filter(o => {
      if (!o.createdAt) return false;
      const d = new Date(o.createdAt);
      return d.getFullYear() === selectedYear && d.getMonth() === selectedMonth;
    });
    let fact = 0;
    let gan = 0;
    let franq = 0;
    let juem = 0;
    let approvedInMonth = 0;
    let returnedInMonth = 0;
    for (const o of filtered) {
      if (o.status === "pago_aprobado") approvedInMonth += 1;
      if (isReturnedOrder(o)) returnedInMonth += 1;
      const b = orderFinancialsMap.get(o.id) || calculateOrderFinancials(o, productLookup);
      fact += b.productSalesNet;
      gan += b.netOperatingProfit;
      franq += b.franquiciaTotal;
      juem += b.juemTotal;
    }
    return {
      monthlyApprovedCount: approvedInMonth,
      monthlyReturnedCount: returnedInMonth,
      monthlyFacturado: fact,
      monthlyGananciaNeta: gan,
      monthlyFranquicia: franq,
      monthlyJuem: juem
    };
  }, [financialOrders, selectedYear, selectedMonth, orderFinancialsMap, productLookup]);

  // Human-readable status badges
  const getStatusLabelAndStyle = (status: string) => {
    switch (status) {
      case "pago_aprobado":
        return {
          label: "Aprobado ✓",
          colors: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900/50",
          icon: <CheckCircle className="h-3 w-3 inline mr-1" />
        };
      case "pedido_reembolsado":
        return {
          label: "Devolución ↩",
          colors: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50",
          icon: <RotateCcw className="h-3 w-3 inline mr-1" />
        };
      case "pago_pendiente":
        return {
          label: "Pendiente ⌚",
          colors: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900/50",
          icon: <Clock className="h-3 w-3 inline mr-1" />
        };
      case "pedido_iniciado":
        return {
          label: "Lead 📝",
          colors: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-900/50",
          icon: <Clock className="h-3 w-3 inline mr-1" />
        };
      case "pago_rechazado":
      case "pedido_cancelado":
        return {
          label: status === "pedido_cancelado" ? "Cancelado ✗" : "Rechazado ✗",
          colors: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50",
          icon: <XCircle className="h-3 w-3 inline mr-1" />
        };
      default:
        return {
          label: status || "Registrado",
          colors: "bg-zinc-50 text-zinc-700 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800",
          icon: null
        };
    }
  };

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    setUpdatingId(orderId);
    try {
      await onUpdateStatus(orderId, newStatus);
      if (newStatus === "pago_pendiente") {
        const targetOrder = (store.orders || []).find(o => o.id === orderId);
        if (targetOrder) {
          // Explicitly pass the updated status so the WhatsApp generator uses the correct template
          handleWhatsAppChat({ ...targetOrder, status: newStatus as any });
        }
      }
    } finally {
      setUpdatingId(null);
    }
  };

  // Autocomplete / suggestions search inside the modal (supports loose words like "funda turquesa" or "funda y turquesa")
  const handleProductSearch = (query: string) => {
    setProductSearchQuery(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    const normalize = (text: string) =>
      (text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

    const normalizedQuery = normalize(query);
    const rawTokens = normalizedQuery
      .split(/[\s,+/]+/)
      .map(t => t.trim())
      .filter(Boolean);

    // Stop words to ignore when searching multiple terms (e.g. "funda y turquesa")
    const stopWords = new Set(["y", "de", "del", "la", "el", "los", "las", "en", "con", "a", "para", "o"]);
    const tokens = rawTokens.length > 1 ? rawTokens.filter(t => !stopWords.has(t)) : rawTokens;
    if (tokens.length === 0) {
      setSearchResults([]);
      return;
    }

    const matches: any[] = [];

    for (const prod of productsList) {
      if (prod.active === false) continue;
      
      const normProdName = normalize(prod.name);
      const normProdCode = normalize(prod.codigo || "");
      const normProdCat = normalize(prod.category || "");

      if (prod.variants && prod.variants.length > 0) {
        // Search across variants including their color, size and sku combined with product name
        for (const variant of prod.variants) {
          const normVarSku = normalize(variant.sku || "");
          const normVarSize = normalize(variant.size || "");
          const normVarColor = normalize(variant.color || "");

          const fullVariantText = `${normProdName} ${normProdCode} ${normVarSku} ${normVarSize} ${normVarColor} ${normProdCat}`;

          const allTokensMatch = tokens.every(token => fullVariantText.includes(token));
          if (allTokensMatch) {
            let score = 0;
            // Exact SKU / code match
            if (normVarSku === normalizedQuery || normProdCode === normalizedQuery) score += 1000;
            // Full phrase matched inside name
            if (normProdName.includes(normalizedQuery)) score += 400;
            // Name matches all tokens
            if (tokens.every(t => normProdName.includes(t))) score += 200;
            // Variant color matches a token
            if (tokens.some(t => normVarColor.includes(t))) score += 150;
            // Variant size matches a token
            if (tokens.some(t => normVarSize.includes(t))) score += 100;
            // In-stock items prioritized
            if ((variant.stock || 0) > 0) score += 20;

            const variantLabelParts = [variant.size, variant.color].filter(Boolean);
            const variantSuffix = variantLabelParts.length > 0 ? ` (${variantLabelParts.join(" / ")})` : "";

            matches.push({
              product: prod,
              variant: variant,
              displayName: `${prod.name}${variantSuffix}`,
              sku: variant.sku || prod.codigo,
              price: variant.price || prod.precioWeb || prod.price || 0,
              cost: prod.precioCompra || 0,
              score
            });
          }
        }
      } else {
        const fullProdText = `${normProdName} ${normProdCode} ${normProdCat}`;
        const allTokensMatch = tokens.every(token => fullProdText.includes(token));
        if (allTokensMatch) {
          let score = 0;
          if (normProdCode === normalizedQuery) score += 1000;
          if (normProdName.includes(normalizedQuery)) score += 400;
          if ((prod.stock || 0) > 0) score += 20;

          matches.push({
            product: prod,
            variant: null,
            displayName: prod.name,
            sku: prod.codigo,
            price: prod.precioWeb || prod.price || 0,
            cost: prod.precioCompra || 0,
            score
          });
        }
      }
    }

    matches.sort((a, b) => b.score - a.score);
    setSearchResults(matches.slice(0, 12)); // Max 12 suggestions
  };

  const parseDecimalInput = (val: string | number | undefined): number => {
    if (val === undefined || val === null || val === "") return 0;
    const num = Number(String(val).replace(",", "."));
    return Number.isFinite(num) ? Math.max(0, num) : 0;
  };

  // Recalculate % ML commissions against net price after order-level coupon discount
  const applyCouponDiscountToItems = (itemsList: any[], discountRaw: string | number, isML: boolean) => {
    if (!isML) return itemsList;
    const grossSubtotal = itemsList.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
    const cleanDiscount = Math.min(grossSubtotal, parseDecimalInput(discountRaw));
    const netFactor = grossSubtotal > 0 ? Math.max(0, (grossSubtotal - cleanDiscount) / grossSubtotal) : 1;
    return itemsList.map((it) => {
      const pctRate = Number(it.comisionMLPorcentaje || 0);
      if (pctRate > 0) {
        const effectiveUnitPrice = (Number(it.unitPrice) || 0) * netFactor;
        const fixedFee = it.costoFijoML !== undefined && it.costoFijoML !== "" ? Number(it.costoFijoML) : 15;
        return {
          ...it,
          comisionML: calculateMlCommission(effectiveUnitPrice, pctRate, fixedFee),
          comisionMLTotalInput: undefined
        };
      }
      return it;
    });
  };

  // Add suggestion to transaction cart
  const handleAddProductToSale = (item: any) => {
    const isML = isMercadoLibreChannel(newSaleCanal);
    const initialPrice = (isML && item.product.precioVentaML) ? item.product.precioVentaML : item.price;
    const ratePct = item.product.comisionMLPorcentaje;
    const fixedFee = item.product.costoFijoML !== undefined && item.product.costoFijoML !== null ? Number(item.product.costoFijoML) : 15;
    const initialComisionML = isML
      ? ((ratePct && Number(ratePct) > 0)
          ? calculateMlCommission(initialPrice, Number(ratePct), fixedFee)
          : (item.product.comisionML || 0))
      : 0;
    const resolvedUnitCost = Number(item.cost) > 0
      ? Number(item.cost)
      : (item.product.isCombo && item.product.comboComponents?.length
          ? computeComboCostFromLookup(item.product.comboComponents, productLookup)
          : 0);

    const isAlreadyAdded = newSaleItems.some(
      i => i.productId === item.product.id && 
           (!item.variant || i.variantId === item.variant.id)
    );

    if (isAlreadyAdded) {
      // Just increment quantity of existing item
      setNewSaleItems(prev => {
        const next = prev.map(i => {
          if (i.productId === item.product.id && (!item.variant || i.variantId === item.variant.id)) {
            const newQty = i.quantity + 1;
            const numPrice = Number(i.unitPrice) || 0;
            return { ...i, quantity: newQty, totalPrice: Number((newQty * numPrice).toFixed(2)) };
          }
          return i;
        });
        return applyCouponDiscountToItems(next, newSaleDiscountAmount, isML);
      });
    } else {
      setNewSaleItems(prev => {
        const next = [
          ...prev,
          {
            _uid: `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            productId: item.product.id,
            variantId: item.variant?.id || undefined,
            productName: item.product.name,
            sku: item.sku || undefined,
            sizeSelected: item.variant?.size || undefined,
            colorSelected: item.variant?.color || undefined,
            unitPrice: initialPrice,
            costPrice: resolvedUnitCost, // kept for preview calculation
            comisionML: initialComisionML,
            comisionMLPorcentaje: ratePct && Number(ratePct) > 0 ? ratePct : "",
            costoFijoML: fixedFee,
            promoDiscountPct: "",
            quantity: 1,
            totalPrice: initialPrice
          }
        ];
        return applyCouponDiscountToItems(next, newSaleDiscountAmount, isML);
      });
    }

    setProductSearchQuery("");
    setSearchResults([]);
    setNewSaleErrorMessage(null);
  };

  // Remove item from transaction cart
  const handleRemoveItemFromSale = (index: number) => {
    const isML = isMercadoLibreChannel(newSaleCanal);
    setNewSaleItems(prev => applyCouponDiscountToItems(prev.filter((_, idx) => idx !== index), newSaleDiscountAmount, isML));
  };

  // Update item price, quantity, promo discount, or ML commission in transaction cart
  const handleUpdateSaleItem = (
    index: number,
    field: "quantity" | "unitPrice" | "comisionML" | "comisionMLTotal" | "comisionMLPorcentaje" | "costoFijoML" | "promoDiscountPct",
    value: string | number
  ) => {
    const isMLCanal = isMercadoLibreChannel(newSaleCanal);
    setNewSaleItems(prev => {
      let shouldRecalcForCoupon = false;
      const mapped = prev.map((item, idx) => {
        if (idx !== index) return item;

        const updatedItem: any = { ...item };

        if (field === "quantity") {
          const qtyVal = Math.max(0, parseInt(value as string) || 0);
          updatedItem.quantity = qtyVal;
          const numPrice = Number(updatedItem.unitPrice) || 0;
          updatedItem.totalPrice = Number((qtyVal * numPrice).toFixed(2));
          updatedItem.comisionMLTotalInput = undefined;
          shouldRecalcForCoupon = true;
          return updatedItem;
        }

        if (field === "promoDiscountPct") {
          updatedItem.promoDiscountPct = value;
          const pctNum = Number(value);
          if (value !== "" && Number.isFinite(pctNum) && pctNum >= 0 && pctNum <= 100) {
            const matchedProd = productsList.find(p => String(p.id) === String(item.productId));
            const listBase = isMLCanal
              ? Number(matchedProd?.precioVentaML || matchedProd?.precioWeb || matchedProd?.price || item.unitPrice || 0)
              : Number(matchedProd?.precioWeb || matchedProd?.price || item.unitPrice || 0);
            if (listBase > 0) {
              const newPrice = Number((listBase * (1 - pctNum / 100)).toFixed(2));
              updatedItem.unitPrice = newPrice;
              updatedItem.totalPrice = Number((updatedItem.quantity * newPrice).toFixed(2));
              updatedItem.comisionMLTotalInput = undefined;
              shouldRecalcForCoupon = true;
            }
          }
          return updatedItem;
        }

        if (field === "unitPrice") {
          updatedItem.unitPrice = value;
          updatedItem.promoDiscountPct = "";
          const numPrice = Number(value) || 0;
          updatedItem.totalPrice = Number((updatedItem.quantity * numPrice).toFixed(2));
          updatedItem.comisionMLTotalInput = undefined;
          shouldRecalcForCoupon = true;
          return updatedItem;
        }

        if (field === "comisionMLPorcentaje") {
          updatedItem.comisionMLPorcentaje = value;
          updatedItem.comisionMLTotalInput = undefined;
          if (value !== "" && Number(value) > 0) {
            shouldRecalcForCoupon = true;
          }
          return updatedItem;
        }

        if (field === "costoFijoML") {
          updatedItem.costoFijoML = value;
          updatedItem.comisionMLTotalInput = undefined;
          if (Number(updatedItem.comisionMLPorcentaje || 0) > 0) {
            shouldRecalcForCoupon = true;
          }
          return updatedItem;
        }

        if (field === "comisionMLTotal") {
          const totalRaw = String(value);
          updatedItem.comisionMLTotalInput = totalRaw;
          const totalNum = parseDecimalInput(totalRaw);
          const qtyNum = Math.max(1, Number(updatedItem.quantity) || 1);
          updatedItem.comisionML = Number((totalNum / qtyNum).toFixed(2));
          return updatedItem;
        }

        // Direct override on comisionML (per unit)
        updatedItem.comisionML = value;
        updatedItem.comisionMLTotalInput = undefined;
        return updatedItem;
      });

      return shouldRecalcForCoupon
        ? applyCouponDiscountToItems(mapped, newSaleDiscountAmount, isMLCanal)
        : mapped;
    });
  };

  // Set up modal state to edit an existing order
  const handleEditOrder = (order: Order) => {
    setEditingOrderId(order.id);
    setNewSaleCustomerName(order.customerName || "");
    setNewSaleCustomerEmail(order.customerEmail === "cliente@gmail.com" ? "" : (order.customerEmail || ""));
    setNewSaleCustomerPhone(order.customerPhone || "");
    
    const existingShip = store.shippings?.find(s => s.orderId === order.id);
    setNewSaleCustomerAddress(existingShip ? existingShip.deliveryAddress : "");
    setNewSaleDeliveryHours(existingShip ? (existingShip.deliveryHours || "") : "");
    setNewSaleShippingStatus(existingShip ? (existingShip.status || "Pendiente") : "Pendiente");

    setNewSaleShippingCost(order.shippingCost || 0);
    setNewSaleMlShippingFee(order.mlShippingFee || 0);
    setNewSaleDiscountAmount(order.discountAmount || 0);
    setNewSaleCouponCode(order.couponCode || "");
    setNewSaleNotes(order.notes || "");
    setNewSaleDeposito(order.depositoOrigen || "Pinamar");
    setNewSaleCanal(order.canal || "WhatsApp");
    setNewSaleStatus(order.status as any || "pago_aprobado");
    setNewSaleBypassStockDeduction(!!order.bypassStockDeduction);
    
    if (order.createdAt) {
      setNewSaleDate(order.createdAt.split("T")[0]);
    }

    const orderIsML = isMercadoLibreChannel(order.canal);
    const prefilledItems = (order.items || []).map((i, itemIdx) => {
      const prod = productsList.find(p => String(p.id) === String(i.productId));
      const costInfo = resolveOrderItemUnitCost(i, productLookup);
      return {
        _uid: i.id || `edit-${order.id}-${i.productId || "p"}-${i.variantId || "v"}-${itemIdx}`,
        productId: i.productId,
        variantId: i.variantId,
        productName: i.productName,
        sku: i.sku,
        sizeSelected: i.sizeSelected,
        colorSelected: i.colorSelected,
        unitPrice: i.unitPrice,
        totalPrice: i.totalPrice,
        quantity: i.quantity,
        costPrice: costInfo.unitCost,
        comisionML: orderIsML ? (i.comisionML !== undefined ? i.comisionML : (prod ? (prod.comisionML || 0) : 0)) : 0,
        comisionMLPorcentaje: prod?.comisionMLPorcentaje && Number(prod.comisionMLPorcentaje) > 0 ? prod.comisionMLPorcentaje : "",
        costoFijoML: prod?.costoFijoML !== undefined && prod?.costoFijoML !== null ? Number(prod.costoFijoML) : 15,
        promoDiscountPct: ""
      };
    });
    setNewSaleItems(prefilledItems);
    setNewSaleErrorMessage(null);
    setIsModalOpen(true);
  };

  // Dispatch sale/invoice creation
  const handleDispatchSale = async () => {
    if (newSaleItems.length === 0) {
      setNewSaleErrorMessage("Debe agregar al menos un artículo a la transacción antes de confirmar la venta.");
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!newSaleCustomerName.trim()) {
      setNewSaleErrorMessage("El nombre del cliente es obligatorio para registrar la venta.");
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setIsSubmittingNewSale(true);
    setNewSaleErrorMessage(null);

    const activeToken = authToken || localStorage.getItem("apex_admin_token") || "admin-token-preview";
    const subtotal = Number(newSaleItems.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0).toFixed(2));
    const discountAmount = Number(Math.min(subtotal, parseDecimalInput(newSaleDiscountAmount)).toFixed(2));

    const finalCreatedAt = newSaleDate ? new Date(newSaleDate + "T12:00:00").toISOString() : new Date().toISOString();
    const sanitizedMlShippingFee = isMercadoLibreChannel(newSaleCanal)
      ? Math.max(0, Number(Number(String(newSaleMlShippingFee || 0).replace(",", ".")).toFixed(2)) || 0)
      : 0;

    const payload = {
      customerName: newSaleCustomerName.trim(),
      customerEmail: newSaleCustomerEmail.trim() || "cliente@juem.com.uy",
      customerPhone: newSaleCustomerPhone.trim() || undefined,
      shippingCost: Number(newSaleShippingCost) || 0,
      mlShippingFee: sanitizedMlShippingFee,
      discountAmount,
      couponCode: newSaleCouponCode ? newSaleCouponCode.trim() : undefined,
      notes: newSaleNotes,
      paymentMethod: "Venta Directa",
      depositoOrigen: newSaleDeposito,
      canal: newSaleCanal,
      status: newSaleStatus, // converted server-side or immediate deduction
      bypassStockDeduction: newSaleBypassStockDeduction,
      createdAt: finalCreatedAt,
      items: newSaleItems.map(i => {
        const qty = Math.max(1, parseInt(String(i.quantity), 10) || 1);
        const uPrice = Number(i.unitPrice) || 0;
        const commML = Number(i.comisionML) || 0;
        return {
          productId: i.productId,
          variantId: i.variantId,
          productName: i.productName,
          sku: i.sku,
          sizeSelected: i.sizeSelected,
          colorSelected: i.colorSelected,
          unitPrice: uPrice,
          quantity: qty,
          totalPrice: Number((qty * uPrice).toFixed(2)),
          comisionML: commML
        };
      })
    };

    const isEdit = !!editingOrderId;
    const url = isEdit ? `/api/orders/${editingOrderId}` : "/api/orders";
    const method = isEdit ? "PUT" : "POST";

    try {
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${activeToken}`
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (response.ok && data.success) {
        const orderId = isEdit ? editingOrderId! : data.orderId;
        const orderNumber = orderId ? orderId.substring(0, 6).toUpperCase() : "MANUAL";

        const resolvedDiscountAmount = data.discountAmount !== undefined ? Number(data.discountAmount) : discountAmount;
        const resolvedSubtotal = data.subtotal !== undefined ? Number(data.subtotal) : subtotal;
        const resolvedTotal = data.total !== undefined
          ? Number(data.total)
          : Number(Math.max(0, resolvedSubtotal - resolvedDiscountAmount + Number(payload.shippingCost)).toFixed(2));

        if (isEdit) {
          const updatedOrder: Order = {
            id: editingOrderId!,
            customerName: payload.customerName,
            customerEmail: payload.customerEmail,
            customerPhone: payload.customerPhone || undefined,
            subtotal: resolvedSubtotal,
            discountAmount: resolvedDiscountAmount,
            shippingCost: Number(payload.shippingCost),
            mlShippingFee: sanitizedMlShippingFee,
            total: resolvedTotal,
            couponCode: payload.couponCode,
            status: payload.status,
            notes: payload.notes || undefined,
            bypassStockDeduction: payload.bypassStockDeduction,
            paymentMethod: payload.paymentMethod,
            depositoOrigen: payload.depositoOrigen,
            canal: payload.canal,
            createdAt: finalCreatedAt,
            items: payload.items.map((it, idx) => {
              const orig = newSaleItems[idx] || {};
              return {
                id: `edited-item-${idx}`,
                productId: String(it.productId),
                variantId: it.variantId ? String(it.variantId) : undefined,
                productName: it.productName,
                sku: it.sku || undefined,
                sizeSelected: it.sizeSelected || undefined,
                colorSelected: it.colorSelected || undefined,
                unitPrice: it.unitPrice,
                quantity: it.quantity,
                totalPrice: it.totalPrice,
                comisionML: Number(it.comisionML) || 0,
                costPrice: orig.costPrice
              };
            })
          };

          if (onOrderUpdated) {
            onOrderUpdated(updatedOrder);
          }
          setEditingOrderId(null);
        } else {
          // Construct Order object for instant local React state inclusion
          const createdOrder: Order = {
            id: data.orderId || "manual-" + Math.random().toString(36).substring(2, 9),
            customerName: payload.customerName,
            customerEmail: payload.customerEmail,
            customerPhone: payload.customerPhone || undefined,
            subtotal: resolvedSubtotal,
            discountAmount: resolvedDiscountAmount,
            shippingCost: Number(payload.shippingCost),
            mlShippingFee: sanitizedMlShippingFee,
            total: resolvedTotal,
            couponCode: payload.couponCode,
            status: payload.status,
            notes: payload.notes || undefined,
            bypassStockDeduction: payload.bypassStockDeduction,
            paymentMethod: payload.paymentMethod,
            depositoOrigen: payload.depositoOrigen,
            canal: payload.canal,
            createdAt: finalCreatedAt,
            items: payload.items.map((it, idx) => {
              const orig = newSaleItems[idx] || {};
              return {
                id: `manual-item-${idx}`,
                productId: String(it.productId),
                variantId: it.variantId ? String(it.variantId) : undefined,
                productName: it.productName,
                sku: it.sku || undefined,
                sizeSelected: it.sizeSelected || undefined,
                colorSelected: it.colorSelected || undefined,
                unitPrice: it.unitPrice,
                quantity: it.quantity,
                totalPrice: it.totalPrice,
                comisionML: Number(it.comisionML) || 0,
                costPrice: orig.costPrice
              };
            })
          };

          if (onOrderCreated) {
            onOrderCreated(createdOrder);
          }
        }

        // Close modal and reset state immediately for instant feedback
        setIsModalOpen(false);
        setNewSaleItems([]);
        setNewSaleCustomerPhone("");
        setNewSaleCustomerAddress("");
        setNewSaleDeliveryHours("");
        setNewSaleShippingStatus("Pendiente");
        setNewSaleNotes("");
        setNewSaleShippingCost(0);
        setNewSaleMlShippingFee(0);
        setNewSaleDiscountAmount(0);
        setNewSaleCouponCode("");
        setNewSaleBypassStockDeduction(false);
        const todayStr = (() => {
          const d = new Date();
          const offset = d.getTimezoneOffset();
          const localDate = new Date(d.getTime() - (offset * 60 * 1000));
          return localDate.toISOString().split("T")[0];
        })();
        setNewSaleDate(todayStr);

        // Background synchronization for shipping and store state without blocking the UI
        (async () => {
          if (orderId) {
            const existingShip = store.shippings?.find(s => s.orderId === orderId);
            if (newSaleCustomerAddress.trim()) {
              const shipPayload = {
                orderNumber: orderNumber,
                customerName: payload.customerName,
                customerPhone: payload.customerPhone || "",
                deliveryHours: newSaleDeliveryHours.trim(),
                deliveryAddress: newSaleCustomerAddress.trim(),
                comments: payload.notes || "",
                branch: payload.depositoOrigen,
                shippingCost: payload.shippingCost,
                status: newSaleShippingStatus,
                orderId: orderId
              };

              try {
                const shipUrl = existingShip ? `/api/shippings/${existingShip.id}` : "/api/shippings";
                const shipMethod = existingShip ? "PUT" : "POST";
                await fetch(shipUrl, {
                  method: shipMethod,
                  headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${activeToken}`
                  },
                  body: JSON.stringify(shipPayload)
                });
              } catch (shipErr) {
                console.error("Error creating/updating shipping record auto:", shipErr);
              }
            } else if (existingShip) {
              try {
                await fetch(`/api/shippings/${existingShip.id}`, {
                  method: "DELETE",
                  headers: {
                    "Authorization": `Bearer ${activeToken}`
                  }
                });
              } catch (delShipErr) {
                console.error("Error deleting shipping record auto:", delShipErr);
              }
            }
          }

          if (onRefreshStore) {
            try {
              await onRefreshStore();
            } catch (refreshErr) {
              console.error("Error invoking onRefreshStore in background:", refreshErr);
            }
          }
        })();
      } else {
        setNewSaleErrorMessage(data.message || "Error al registrar la venta en el servidor.");
        modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err: any) {
      setNewSaleErrorMessage("Error de comunicación con el servidor. Verifique su conexión.");
      modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setIsSubmittingNewSale(false);
    }
  };

  // Filter orders according to UI dropdowns
  const filteredOrders = orders.filter(order => {
    // Search filter
    let matchesSearch = true;
    if (searchTerm.trim() !== "") {
      const normQ = normalizeText(searchTerm);
      const collapsedQ = normQ.replace(/\s+/g, "");

      const orderIdNorm = normalizeText(order.id || "");
      const customerNameNorm = normalizeText(order.customerName || "");
      const customerEmailNorm = normalizeText(order.customerEmail || "");
      const customerPhoneNorm = normalizeText(order.customerPhone || "");
      const couponCodeNorm = normalizeText(order.couponCode || "");
      const canalNorm = normalizeText(order.canal || "");

      matchesSearch = 
        orderIdNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && orderIdNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        customerNameNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && customerNameNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        customerEmailNorm.includes(normQ) ||
        customerPhoneNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && customerPhoneNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        couponCodeNorm.includes(normQ) ||
        canalNorm.includes(normQ);
    }

    // Status filter
    let matchesStatus = true;
    if (statusFilter !== "all") {
      if (statusFilter === "aprobado") matchesStatus = order.status === "pago_aprobado";
      else if (statusFilter === "pendiente") matchesStatus = order.status === "pago_pendiente" || order.status === "pedido_iniciado";
      else if (statusFilter === "reembolsado") matchesStatus = isReturnedOrder(order);
      else if (statusFilter === "rechazado") matchesStatus = order.status === "pago_rechazado" || order.status === "pedido_cancelado";
    }

    // Branch filter (Sucursal)
    let matchesBranch = true;
    if (branchFilter !== "all") {
      const orderBranch = order.depositoOrigen || "Pinamar";
      matchesBranch = orderBranch.toLowerCase() === branchFilter.toLowerCase();
    }

    // Channel filter (Canal)
    let matchesChannel = true;
    if (channelFilter !== "all") {
      const orderChannel = order.canal || "Web";
      matchesChannel = orderChannel.toLowerCase() === channelFilter.toLowerCase();
    }

    return matchesSearch && matchesStatus && matchesBranch && matchesChannel;
  });

  // Pagination Logic
  const totalItems = filteredOrders.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
  
  // Adjust page index if filters reduce item count below page threshold
  const safeCurrentPage = Math.min(currentPage, totalPages);
  
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const paginatedOrders = filteredOrders.slice(startIndex, startIndex + itemsPerPage);

  const toggleRow = (orderId: string) => {
    setExpandedOrderId(prev => prev === orderId ? null : orderId);
  };

  const handleWhatsAppChat = (order: Order) => {
    const rawNum = order.customerPhone || "";
    const cleanNum = rawNum.replace(/[^0-9]/g, "");
    const shortId = (order.id || "").substring(0, 6).toUpperCase();
    const siteTitle = store.settings?.siteTitle || "Juem";
    const totalAmount = order.total || 0;

    let textMsg = `Hola ${order.customerName}, nos contactamos de la tienda por tu pedido N° ${shortId}.`;

    if (order.status === "pago_pendiente") {
      const bankDetails = store.settings?.transferDetails || "Numero de cuenta \nMercado Pago : 1004278620163\nRed pagos y abitab\nJoana Baptista : 4.051.645-7";
      textMsg = `¡Hola ${order.customerName}! Nos contactamos de *${siteTitle}* con respecto a tu pedido *N° ${shortId}* por un importe total de *UYU $${totalAmount.toLocaleString("es-AR")}*.\n\nActualmente tu compra se encuentra *pendiente de pago* ⌚.\n\nPuedes realizar tu transferencia directa utilizando los siguientes datos bancarios:\n\n${bankDetails}\n\nAl completar el pago, por favor envíanos la captura o comprobante por aquí para despachar tu envío de inmediato. ¡Muchas gracias!`;
    } else if (order.status === "pedido_iniciado") {
      textMsg = `¡Hola ${order.customerName}! Nos contactamos de *${siteTitle}* sobre tu pedido iniciado *N° ${shortId}* por un total de *UYU $${totalAmount.toLocaleString("es-AR")}*.\n\nQueríamos saber si tienes alguna duda sobre el calzado/indumentaria o si deseas coordinar el pago. ¡Quedamos a las órdenes para ayudarte!`;
    } else if (order.status === "pago_aprobado") {
      textMsg = `¡Hola ${order.customerName}! Te confirmamos de *${siteTitle}* que recibimos tu pago con éxito para el pedido *N° ${shortId}*.\n\nTu compra ha sido aprobada ✓ y pasa de inmediato al sector de embalaje para coordinar el envío. ¡Muchas gracias por tu preferencia!`;
    }

    window.open(`https://wa.me/${cleanNum}?text=${encodeURIComponent(textMsg)}`, "_blank");
  };

  // Page index helper array generator
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (safeCurrentPage <= 3) {
        pages.push(1, 2, 3, "...", totalPages);
      } else if (safeCurrentPage >= totalPages - 2) {
        pages.push(1, "...", totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "...", safeCurrentPage, "...", totalPages);
      }
    }
    return pages;
  };

  return (
    <div translate="no" className="w-full space-y-6 animate-fade-in relative notranslate">
      
      {/* MONTH & YEAR SELECTOR FOR MONTHLY SALES */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-zinc-900/40 backdrop-blur-md border border-zinc-850/80 rounded-2xl shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-[#D4A55A]/10 text-[#E6BF76] rounded-xl border border-[#D4A55A]/15">
            <Calendar className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-2">
              <span>Período de Ventas</span>
              {isHistoricView && (
                <span className="text-[9px] font-black uppercase tracking-wider bg-amber-500 text-black px-2 py-0.5 rounded-full font-mono shadow-sm">
                  Histórico Completo
                </span>
              )}
            </h4>
            <p className="text-[10px] text-zinc-400 font-semibold mt-0.5">
              {isHistoricView
                ? "Mostrando acumulado histórico total de todas las ventas aprobadas"
                : `Explorando las métricas de ${selectedMonthName} ${selectedYear}`}
            </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          {/* BOTÓN HISTÓRICO */}
          <button
            type="button"
            onClick={() => setIsHistoricView(!isHistoricView)}
            className={`px-3.5 py-1.5 rounded-xl border transition-all text-[11px] font-bold cursor-pointer flex items-center gap-1.5 shadow-sm ${
              isHistoricView
                ? "bg-amber-500 text-black border-amber-400 font-black shadow-[0_0_12px_rgba(245,158,11,0.3)] ring-1 ring-amber-400 scale-[1.02]"
                : "bg-zinc-950/60 hover:bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white"
            }`}
            title="Mostrar en los 5 cuadrados los datos históricos acumulados"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{isHistoricView ? "✓ Viendo Histórico" : "Histórico"}</span>
          </button>

          {/* Previous Month button */}
          <button
            onClick={() => {
              setIsHistoricView(false);
              const currentIndex = monthYearOptions.findIndex(o => o.year === selectedYear && o.month === selectedMonth);
              if (currentIndex < monthYearOptions.length - 1) {
                const prevOpt = monthYearOptions[currentIndex + 1];
                setSelectedYear(prevOpt.year);
                setSelectedMonth(prevOpt.month);
              }
            }}
            disabled={monthYearOptions.findIndex(o => o.year === selectedYear && o.month === selectedMonth) === monthYearOptions.length - 1}
            className="px-3 py-1.5 bg-zinc-950/40 hover:bg-zinc-950/80 border border-zinc-800 rounded-xl text-zinc-300 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all text-[11px] font-bold cursor-pointer flex items-center gap-1"
          >
            &larr; Anterior
          </button>

          {/* Select dropdown */}
          <select
            value={`${selectedYear}-${selectedMonth}`}
            onChange={(e) => {
              setIsHistoricView(false);
              const [y, m] = e.target.value.split("-").map(Number);
              setSelectedYear(y);
              setSelectedMonth(m);
            }}
            className="bg-zinc-950/80 border border-zinc-800 text-zinc-200 text-[11px] rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#D4A55A]/60 font-semibold cursor-pointer"
          >
            {monthYearOptions.map(opt => (
              <option key={`${opt.year}-${opt.month}`} value={`${opt.year}-${opt.month}`}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Next Month button */}
          <button
            onClick={() => {
              setIsHistoricView(false);
              const currentIndex = monthYearOptions.findIndex(o => o.year === selectedYear && o.month === selectedMonth);
              if (currentIndex > 0) {
                const nextOpt = monthYearOptions[currentIndex - 1];
                setSelectedYear(nextOpt.year);
                setSelectedMonth(nextOpt.month);
              }
            }}
            disabled={monthYearOptions.findIndex(o => o.year === selectedYear && o.month === selectedMonth) === 0}
            className="px-3 py-1.5 bg-zinc-950/40 hover:bg-zinc-950/80 border border-zinc-800 rounded-xl text-zinc-300 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all text-[11px] font-bold cursor-pointer flex items-center gap-1"
          >
            Siguiente &rarr;
          </button>
        </div>
      </div>

      {/* 5 METRIC KPI HEADER OVERVIEW CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        
        {/* Metric 1 - Registros */}
        <div className="bg-zinc-900/50 backdrop-blur-md p-5 rounded-2xl border border-zinc-850/85 hover:border-indigo-500/40 shadow-[0_8px_30px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_30px_rgba(99,102,241,0.06)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-3 group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-indigo-500/20 group-hover:bg-indigo-500/50 transition-colors duration-300" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {isHistoricView ? "Registros (Histórico)" : "Registros"}
            </span>
            <div className="p-2 bg-indigo-950/40 text-indigo-400 rounded-lg border border-indigo-900/30 group-hover:scale-110 transition-transform duration-300">
              <ShoppingBag className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl font-black text-white font-sans">
                {isHistoricView ? totalApprovedCount : monthlyApprovedCount}
              </h3>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border ${
                isHistoricView 
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30" 
                  : "bg-indigo-500/10 text-indigo-400 border-indigo-500/25"
              }`}>
                {isHistoricView ? "HISTÓRICO" : selectedMonthName}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-bold mt-1.5">
              {isHistoricView ? (
                <>
                  Mes {selectedMonthName}: <span className="text-zinc-300 font-black">{monthlyApprovedCount}</span>
                  {totalReturnedCount > 0 && (
                    <span className="text-rose-400 ml-1.5">· {totalReturnedCount} dev.</span>
                  )}
                </>
              ) : (
                <>
                  Total histórico: <span className="text-zinc-300 font-black">{totalApprovedCount}</span>
                  {monthlyReturnedCount > 0 && (
                    <span className="text-rose-400 ml-1.5">· {monthlyReturnedCount} dev. mes</span>
                  )}
                </>
              )}
            </p>
          </div>
        </div>

        {/* Metric 2 - Facturado */}
        <div className="bg-zinc-900/50 backdrop-blur-md p-5 rounded-2xl border border-zinc-850/85 hover:border-emerald-500/40 shadow-[0_8px_30px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_30px_rgba(16,185,129,0.06)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-3 group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-emerald-500/20 group-hover:bg-emerald-500/50 transition-colors duration-300" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {isHistoricView ? "Total Facturado (Histórico)" : "Total Facturado"}
            </span>
            <div className="p-2 bg-emerald-950/40 text-emerald-400 rounded-lg border border-emerald-900/30 group-hover:scale-110 transition-transform duration-300">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl font-black text-white font-sans">
                $ {(isHistoricView ? totalFacturado : monthlyFacturado).toLocaleString("es-AR")}
              </h3>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border ${
                isHistoricView 
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30" 
                  : "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
              }`}>
                {isHistoricView ? "HISTÓRICO" : selectedMonthName}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-bold mt-1.5">
              {isHistoricView ? (
                <>Mes {selectedMonthName}: <span className="text-zinc-300 font-black">$ {monthlyFacturado.toLocaleString("es-AR")}</span></>
              ) : (
                <>Total histórico: <span className="text-zinc-300 font-black">$ {totalFacturado.toLocaleString("es-AR")}</span></>
              )}
            </p>
          </div>
        </div>

        {/* Metric 3 - Ganancia Neta */}
        <div className="bg-zinc-900/50 backdrop-blur-md p-5 rounded-2xl border border-zinc-850/85 hover:border-sky-500/40 shadow-[0_8px_30px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_30px_rgba(14,165,233,0.06)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-3 group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-sky-500/20 group-hover:bg-sky-500/50 transition-colors duration-300" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {isHistoricView ? "Ganancia Neta (Histórico)" : "Ganancia Neta"}
            </span>
            <div className="p-2 bg-sky-950/40 text-sky-400 rounded-lg border border-sky-900/30 group-hover:scale-110 transition-transform duration-300">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl font-black text-white font-sans">
                $ {(isHistoricView ? totalGananciaNeta : monthlyGananciaNeta).toLocaleString("es-AR")}
              </h3>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border ${
                isHistoricView 
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30" 
                  : "bg-sky-500/10 text-sky-400 border-sky-500/25"
              }`}>
                {isHistoricView ? "HISTÓRICO" : selectedMonthName}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-bold mt-1.5">
              {isHistoricView ? (
                <>Mes {selectedMonthName}: <span className="text-zinc-300 font-black">$ {monthlyGananciaNeta.toLocaleString("es-AR")}</span></>
              ) : (
                <>Total histórico: <span className="text-zinc-300 font-black">$ {totalGananciaNeta.toLocaleString("es-AR")}</span></>
              )}
            </p>
          </div>
        </div>

        {/* Metric 4 - Total Franquicia */}
        <div className="bg-zinc-900/50 backdrop-blur-md p-5 rounded-2xl border border-zinc-850/85 hover:border-amber-500/40 shadow-[0_8px_30px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_30px_rgba(245,158,11,0.06)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-3 group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-amber-500/20 group-hover:bg-amber-500/50 transition-colors duration-300" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {isHistoricView ? "Total Franquicia (Histórico)" : "Total Franquicia"}
            </span>
            <div className="p-2 bg-amber-950/40 text-amber-400 rounded-lg border border-amber-900/30 group-hover:scale-110 transition-transform duration-300">
              <Store className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl font-black text-white font-sans">
                $ {(isHistoricView ? totalFranquicia : monthlyFranquicia).toLocaleString("es-AR")}
              </h3>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border ${
                isHistoricView 
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30" 
                  : "bg-amber-500/10 text-amber-400 border-amber-500/25"
              }`}>
                {isHistoricView ? "HISTÓRICO" : selectedMonthName}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-bold mt-1.5">
              {isHistoricView ? (
                <>Mes {selectedMonthName}: <span className="text-zinc-300 font-black">$ {monthlyFranquicia.toLocaleString("es-AR")}</span></>
              ) : (
                <>Total histórico: <span className="text-zinc-300 font-black">$ {totalFranquicia.toLocaleString("es-AR")}</span></>
              )}
            </p>
          </div>
        </div>

        {/* Metric 5 - Total Juem */}
        <div className="bg-zinc-900/50 backdrop-blur-md p-5 rounded-2xl border border-zinc-850/85 hover:border-[#D4A55A]/40 shadow-[0_8px_30px_rgba(0,0,0,0.15)] hover:shadow-[0_8px_30px_rgba(212,165,90,0.06)] hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-3 group relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-[#D4A55A]/20 group-hover:bg-[#D4A55A]/50 transition-colors duration-300" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {isHistoricView ? "Total JUEM (Histórico)" : "Total JUEM"}
            </span>
            <div className="p-2 bg-[#D4A55A]/10 text-[#E6BF76] rounded-lg border border-[#D4A55A]/20 group-hover:scale-110 transition-transform duration-300">
              <Store className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl font-black text-white font-sans">
                $ {(isHistoricView ? totalJuem : monthlyJuem).toLocaleString("es-AR")}
              </h3>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider font-mono px-1.5 py-0.5 rounded border ${
                isHistoricView 
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30" 
                  : "bg-[#D4A55A]/10 text-[#E6BF76] border-[#D4A55A]/25"
              }`}>
                {isHistoricView ? "HISTÓRICO" : selectedMonthName}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-bold mt-1.5">
              {isHistoricView ? (
                <>Mes {selectedMonthName}: <span className="text-zinc-300 font-black">$ {monthlyJuem.toLocaleString("es-AR")}</span></>
              ) : (
                <>Total histórico: <span className="text-zinc-300 font-black">$ {totalJuem.toLocaleString("es-AR")}</span></>
              )}
            </p>
          </div>
        </div>

      </div>

      {/* REGISTRAR NUEVA VENTA CONTROL PANEL */}
      <div className="p-6 bg-indigo-950/15 backdrop-blur-md border border-indigo-900/35 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-[0_8px_30px_rgba(0,0,0,0.2)] hover:border-indigo-500/30 transition-all duration-300 relative overflow-hidden group">
        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/20 to-transparent" />
        <div className="flex items-center gap-4 relative z-10">
          <div className="p-3.5 bg-indigo-600 text-white rounded-2xl shadow-[0_0_15px_rgba(79,70,229,0.3)] group-hover:scale-105 transition-transform duration-300">
            <Plus className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <span>Registrar Nueva Venta Manual</span>
              <span className="px-2 py-0.5 text-[8px] bg-indigo-500/10 text-indigo-300 rounded border border-indigo-500/25">ASISTENTE</span>
            </h4>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed max-w-3xl font-semibold">
              Inicia un nuevo registro, calcula comisiones según depósito, selecciona el canal de venta y descuenta stock en tiempo real.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingOrderId(null);
            setNewSaleErrorMessage(null);
            setNewSaleCustomerName("Cliente WhatsApp / Consumidor final");
            setNewSaleCustomerEmail("");
            setNewSaleCustomerPhone("");
            setNewSaleCustomerAddress("");
            setNewSaleDeliveryHours("");
            setNewSaleShippingStatus("Pendiente");
            setNewSaleShippingCost(0);
            setNewSaleMlShippingFee(0);
            setNewSaleDiscountAmount(0);
            setNewSaleCouponCode("");
            setNewSaleNotes("");
            setNewSaleDeposito("Pinamar");
            setNewSaleCanal("WhatsApp");
            setNewSaleStatus("pago_aprobado");
            setNewSaleBypassStockDeduction(false);
            setNewSaleItems([]);
            setIsModalOpen(true);
          }}
          className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98] shadow-[0_0_20px_rgba(79,70,229,0.25)] hover:shadow-[0_0_25px_rgba(79,70,229,0.4)] cursor-pointer flex items-center gap-2 shrink-0 relative z-10"
        >
          <Plus className="h-4.5 w-4.5 stroke-[3px]" />
          <span>Iniciar Registro de Venta</span>
        </button>
      </div>

      {/* FILTER & CONTAINER HEADER */}
      <div className="bg-zinc-900/40 backdrop-blur-md rounded-2xl border border-zinc-850/85 shadow-[0_8px_30px_rgba(0,0,0,0.2)] overflow-hidden">
        
        {/* Controls bar */}
        <div className="p-5 border-b border-zinc-800/80 flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-4 bg-zinc-950/20">
          
          {/* Status Tabs Navigation */}
          <div className="flex flex-wrap gap-1.5 items-center">
            <button
              onClick={() => { setStatusFilter("all"); setCurrentPage(1); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                statusFilter === "all"
                  ? "bg-indigo-600 text-white font-extrabold shadow-[0_0_12px_rgba(79,70,229,0.25)]"
                  : "bg-zinc-950/40 border border-zinc-800 text-zinc-400 hover:text-white shadow-sm hover:border-zinc-700/60"
              }`}
            >
              Todos ({orders.length})
            </button>
            <button
              onClick={() => { setStatusFilter("aprobado"); setCurrentPage(1); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                statusFilter === "aprobado"
                  ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-extrabold shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                  : "bg-zinc-950/40 border border-zinc-800 text-zinc-400 hover:text-white shadow-sm hover:border-zinc-700/60"
              }`}
            >
              ✓ Aprobados ({orders.filter(o => o.status === "pago_aprobado").length})
            </button>
            <button
              onClick={() => { setStatusFilter("pendiente"); setCurrentPage(1); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                statusFilter === "pendiente"
                  ? "bg-amber-500/20 border border-amber-500/40 text-amber-400 font-extrabold shadow-[0_0_12px_rgba(245,158,11,0.15)]"
                  : "bg-zinc-950/40 border border-zinc-800 text-zinc-400 hover:text-white shadow-sm hover:border-zinc-700/60"
              }`}
            >
              ⌚ Pendientes ({orders.filter(o => o.status === "pago_pendiente" || o.status === "pedido_iniciado").length})
            </button>
            <button
              onClick={() => { setStatusFilter("rechazado"); setCurrentPage(1); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                statusFilter === "rechazado"
                  ? "bg-rose-500/20 border border-rose-500/40 text-rose-400 font-extrabold shadow-[0_0_12px_rgba(244,63,94,0.15)]"
                  : "bg-zinc-950/40 border border-zinc-800 text-zinc-400 hover:text-white shadow-sm hover:border-zinc-700/60"
              }`}
            >
              ✗ Cancelados ({orders.filter(o => o.status === "pago_rechazado" || o.status === "pedido_cancelado").length})
            </button>
            <button
              onClick={() => { setStatusFilter("reembolsado"); setCurrentPage(1); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                statusFilter === "reembolsado"
                  ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 font-extrabold shadow-[0_0_12px_rgba(244,63,94,0.15)]"
                  : "bg-zinc-950/40 border border-zinc-800 text-zinc-400 hover:text-white shadow-sm hover:border-zinc-700/60"
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Devueltos ({totalReturnedCount})</span>
            </button>
          </div>

          {/* Quick Select Dropdowns and Search */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5">
            
            {/* Search Box */}
            <div className="relative w-full md:w-64 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Buscar cliente, ID..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="w-full pl-9 pr-4 py-2 bg-zinc-950/60 border border-zinc-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-indigo-500 text-white shadow-inner font-bold"
              />
            </div>

            {/* Branch filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black text-zinc-500 uppercase shrink-0">Sucursal</span>
              <select
                value={branchFilter}
                onChange={(e) => { setBranchFilter(e.target.value); setCurrentPage(1); }}
                className="px-3 py-2 bg-zinc-950/60 border border-zinc-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-indigo-500 text-zinc-200 shadow-sm font-bold cursor-pointer"
                style={{ color: "inherit", backgroundColor: "inherit" }}
              >
                <option value="all" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Todas</option>
                <option value="pinamar" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Pinamar</option>
                <option value="montevideo" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Montevideo</option>
              </select>
            </div>

            {/* Channel filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black text-zinc-500 uppercase shrink-0">Canal</span>
              <select
                value={channelFilter}
                onChange={(e) => { setChannelFilter(e.target.value); setCurrentPage(1); }}
                className="px-3 py-2 bg-zinc-950/60 border border-zinc-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-indigo-500 text-zinc-200 shadow-sm font-bold cursor-pointer"
                style={{ color: "inherit", backgroundColor: "inherit" }}
              >
                <option value="all" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Todos</option>
                <option value="whatsapp" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>WhatsApp</option>
                <option value="mercado libre" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Mercado Libre</option>
                <option value="venta directa" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Venta Directa</option>
                <option value="web" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Web</option>
              </select>
            </div>

          </div>

        </div>

        {/* NOTIFICACIÓN DE FILTRO PENDIENTE DIRECTO */}
        {statusFilter === "pendiente" && (
          <div className="mx-5 mt-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.08)]">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                <Clock className="h-4 w-4 animate-pulse" />
              </span>
              <div>
                <p className="font-bold text-amber-200">
                  Acceso directo a órdenes pendientes de atención
                </p>
                <p className="text-[11px] text-amber-300/80">
                  Mostrando {filteredOrders.length} pedido{filteredOrders.length === 1 ? "" : "s"} ({orders.filter(o => o.status === "pedido_iniciado" || o.status === "pago_pendiente").length} en espera de confirmación o preparación).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setStatusFilter("all"); setCurrentPage(1); }}
              className="px-3 py-1.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700/60 text-xs font-bold transition-all cursor-pointer"
            >
              Ver todos los pedidos
            </button>
          </div>
        )}

        {/* LIST TABLE CONTAINER */}
        {paginatedOrders.length === 0 ? (
          <div className="p-12 text-center">
            <ShoppingBag className="h-10 w-10 text-zinc-600 mx-auto mb-3 animate-pulse" />
            <p className="text-zinc-400 text-sm font-bold">No se encontraron ventas registradas con los filtros seleccionados.</p>
            <p className="text-zinc-500 text-[11px] mt-1.5 font-semibold">Ajuste los criterios de búsqueda, sucursal o canal para ubicar las órdenes.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-950/40 border-b border-zinc-800/80">
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider">ID / FECHA</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider">CANAL / ORIGEN</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider">CLIENTE</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider">ITEMS</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider text-right">COSTO ENVÍO</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider text-right">P. VENTA</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider text-right">COSTO PROD.</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider text-right">GANANCIA NETA</th>
                  <th className="p-4 text-[10px] font-black text-emerald-400 uppercase tracking-wider text-right bg-emerald-500/[0.02]">TOTAL FRAN</th>
                  <th className="p-4 text-[10px] font-black text-indigo-400 uppercase tracking-wider text-right bg-indigo-500/[0.02]">TOTAL JUEM</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider text-center">ESTADO</th>
                  <th className="p-4 text-[10px] font-black text-zinc-400 uppercase tracking-wider text-center">ACCIONES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-850/60">
                {paginatedOrders.map((order) => {
                  const isExpanded = expandedOrderId === order.id;
                  const isPending = order.status === "pedido_iniciado" || order.status === "pago_pendiente";
                  const statusInfo = getStatusLabelAndStyle(order.status);
                  
                  // Math breakdowns
                  const {
                    totalCost,
                    gananciaNeta,
                    totalPriceProducts,
                    totalComisionML,
                    mlShippingFee,
                    mlNetTotal,
                    missingCostItemsCount,
                    franquiciaTotal: rowFran,
                    juemTotal: rowJuem,
                    hasReturns,
                    isTotalReturn,
                    isPartialReturn,
                    refundedProductAmount,
                    extraReturnShippingCost,
                    nonRefundedPlatformFees
                  } = getOrderCostAndProfit(order, productsList);
                  const isML = isMercadoLibreChannel(order.canal);
                  const orderHasReturns = isReturnedOrder(order);
                  const returnedQtyByIdx = orderHasReturns ? getOrderReturnedQtyByIndex(order) : [];

                  const itemsCount = order.items?.reduce((acc, it) => acc + (it.quantity || 1), 0) || 0;

                  return (
                    <React.Fragment key={order.id}>
                      <tr 
                        id={`order-row-${order.id}`}
                        className={`hover:bg-zinc-800/30 cursor-pointer transition-all duration-300 border-b border-zinc-850/45 ${
                          isExpanded 
                            ? (isPending 
                                ? 'bg-amber-500/[0.08] ring-1 ring-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.1)]' 
                                : 'bg-indigo-500/[0.04]') 
                            : ''
                        }`} 
                        onClick={() => toggleRow(order.id)}
                      >
                        {/* ID / FECHA */}
                        <td className="p-4 font-mono">
                          <p className="text-xs font-bold text-zinc-100">
                            #{order.id.substring(0, 6).toUpperCase()}
                          </p>
                          <p className="text-[10px] text-zinc-500 mt-1 font-bold">
                            {order.createdAt ? new Date(order.createdAt).toLocaleDateString("es-AR", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric"
                            }) : "N/A"}
                          </p>
                        </td>

                        {/* CANAL / ORIGEN */}
                        <td className="p-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 text-[9px] font-black uppercase rounded bg-zinc-950/60 border border-zinc-800 text-zinc-400">
                            {order.canal || "Web"}
                          </span>
                          <span className="block text-[10px] font-bold text-zinc-400 mt-1.5 flex items-center gap-1">
                            <MapPin className="h-3 w-3 inline text-rose-500" />
                            {order.depositoOrigen || "Pinamar"}
                          </span>
                        </td>

                        {/* CLIENTE */}
                        <td className="p-4">
                          <p className="text-xs font-bold text-zinc-100 max-w-[150px] truncate">{order.customerName}</p>
                          <p className="text-[10px] text-zinc-500 truncate max-w-[150px] mt-0.5 font-semibold">{order.customerEmail}</p>
                        </td>

                        {/* ITEMS */}
                        <td className="p-4">
                          <span className="text-xs font-mono font-black text-zinc-300">
                            {itemsCount} {itemsCount === 1 ? "art." : "arts."}
                          </span>
                        </td>

                        {/* COSTO ENVÍO */}
                        <td className="p-4 text-right font-mono text-xs text-zinc-400 font-semibold">
                          <div>$ {(order.shippingCost || 0).toLocaleString("es-AR")}</div>
                          {isML && mlShippingFee > 0 && (
                            <span
                              className="inline-block mt-1 px-1.5 py-0.5 text-[9px] font-black rounded bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              title="Cargo por Mercado Envíos (a tu cargo)"
                            >
                              -$ {formatUYU(mlShippingFee)} ML
                            </span>
                          )}
                        </td>

                        {/* P. VENTA */}
                        <td className="p-4 text-right font-mono text-xs font-black text-zinc-100 tabular-nums">
                          <div>$ {formatUYU(totalPriceProducts)}</div>
                          {hasReturns && refundedProductAmount > 0 && (
                            <span className="block text-[9px] text-rose-400 font-bold mt-0.5">
                              Devuelto -$ {formatUYU(refundedProductAmount)}
                            </span>
                          )}
                          {hasReturns && extraReturnShippingCost > 0 && (
                            <span className="block text-[9px] text-amber-300 font-bold mt-0.5">
                              Flete dev. -$ {formatUYU(extraReturnShippingCost)}
                            </span>
                          )}
                          {(order.discountAmount || 0) > 0 && (
                            <span className="block text-[9px] text-rose-400 font-bold mt-0.5">
                              (-$ {formatUYU(order.discountAmount)} cupón)
                            </span>
                          )}
                          {isML && mlNetTotal !== null && (
                            <div 
                              className="mt-1 flex items-center justify-end gap-1"
                              title={`Total a cobrar en Mercado Libre: Venta ($${formatUYU(totalPriceProducts)}) - Cargos ($${formatUYU(totalComisionML)})${mlShippingFee > 0 ? ` - Mercado Envíos ($${formatUYU(mlShippingFee)})` : ""}${(order.shippingCost || 0) > 0 ? ` + Envío ($${formatUYU(order.shippingCost || 0)})` : ""} = $${formatUYU(mlNetTotal)}`}
                            >
                              <span className="px-1.5 py-0.5 text-[8px] bg-amber-500/15 text-amber-400 border border-amber-500/30 rounded font-black uppercase">
                                Total ML
                              </span>
                              <span className="text-[11px] font-black text-amber-300">
                                $ {formatUYU(mlNetTotal)}
                              </span>
                            </div>
                          )}
                          {/* MERCADO PAGO REAL NET RECEIVED & FEE BADGE */}
                          {(order.paymentMethod === 'mercadopago' || (order.paymentFee !== undefined && order.paymentFee > 0) || order.paymentNetReceived !== undefined) && (
                            <div 
                              className="mt-1.5 flex flex-col items-end gap-0.5"
                              title={`Liquidación en cuenta Mercado Pago: Pagado $${(order.total || totalPriceProducts).toLocaleString("es-AR")} | Retenciones MP -$${(order.paymentFee || 0).toLocaleString("es-AR", { minimumFractionDigits: 2 })} | Total recibido en cuenta $${(order.paymentNetReceived !== undefined && order.paymentNetReceived !== null ? order.paymentNetReceived : (totalPriceProducts - (order.paymentFee || 0))).toLocaleString("es-AR", { minimumFractionDigits: 2 })}`}
                            >
                              <div className="flex items-center justify-end gap-1">
                                <span className="px-1.5 py-0.5 text-[8px] bg-sky-500/20 text-sky-300 border border-sky-500/40 rounded font-black uppercase">
                                  Ingresó MP
                                </span>
                                <span className="text-[11.5px] font-black text-sky-300 font-mono">
                                  $ {(order.paymentNetReceived !== undefined && order.paymentNetReceived !== null ? Number(order.paymentNetReceived) : (totalPriceProducts - (order.paymentFee || 0))).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                              {order.paymentFee && order.paymentFee > 0 ? (
                                <span className="text-[9.5px] font-mono text-zinc-400 font-bold">
                                  (-$ {Number(order.paymentFee).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} com.)
                                </span>
                              ) : null}
                            </div>
                          )}
                        </td>

                        {/* COSTO PROD. */}
                        <td className="p-4 text-right font-mono text-xs text-zinc-400 font-semibold">
                          <div>$ {totalCost.toLocaleString("es-AR")}</div>
                          {missingCostItemsCount > 0 && (
                            <span
                              className="inline-block mt-1 px-1.5 py-0.5 text-[8px] font-sans font-black uppercase rounded bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              title="Hay artículos históricos cuyo costo unitario no estaba registrado en el sistema y requiere conciliación manual."
                            >
                              Conciliar costo
                            </span>
                          )}
                        </td>

                        {/* GANANCIA NETA */}
                        <td className={`p-4 text-right font-mono text-xs font-black ${gananciaNeta >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          $ {gananciaNeta.toLocaleString("es-AR")}
                        </td>

                        {/* TOTAL FRAN */}
                        <td className="p-4 text-right font-mono text-xs font-black bg-emerald-500/[0.01] text-emerald-400">
                          $ {rowFran.toLocaleString("es-AR")}
                        </td>

                        {/* TOTAL JUEM */}
                        <td className="p-4 text-right font-mono text-xs font-black bg-indigo-500/[0.01] text-indigo-400">
                          $ {rowJuem.toLocaleString("es-AR")}
                        </td>

                        {/* ESTADO */}
                        <td className="p-4 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <span className={`px-2.5 py-1 rounded-xl text-[9.5px] font-black border whitespace-nowrap ${statusInfo.colors}`}>
                              {statusInfo.label}
                            </span>
                            {order.status === "pago_aprobado" && isPartialReturn && (
                              <span className="text-[9px] font-bold text-amber-400 whitespace-nowrap">
                                Dev. parcial
                              </span>
                            )}
                          </div>
                        </td>

                        {/* ACCIONES */}
                        <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            
                            {/* WhatsApp */}
                            <button
                              onClick={() => handleWhatsAppChat(order)}
                              title="Contactar por WhatsApp"
                              className="p-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-transform hover:scale-105 cursor-pointer border border-emerald-500/20"
                            >
                              <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                                <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.998h.003c4.368 0 7.927-3.558 7.93-7.926a7.86 7.86 0 0 0-2.33-5.596ZM7.994 14.52a6.57 6.57 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232"/>
                              </svg>
                            </button>

                            {/* Registrar devolución / Nota de crédito */}
                            {order.status === "pago_aprobado" && (
                              <button
                                onClick={() => setReturnModalOrder(order)}
                                title="Registrar devolución / Nota de crédito"
                                className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 rounded-lg transition-transform hover:scale-105 cursor-pointer border border-rose-500/25"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {/* Editar venta */}
                            <button
                              disabled={orderHasReturns}
                              onClick={() => handleEditOrder(order)}
                              title={orderHasReturns ? "No se puede editar una factura con devoluciones registradas" : "Editar venta / factura"}
                              className={`p-2 rounded-lg transition-transform border ${
                                orderHasReturns
                                  ? "bg-zinc-900/50 text-zinc-600 border-zinc-800 cursor-not-allowed opacity-50"
                                  : "bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 hover:scale-105 cursor-pointer border-indigo-500/20"
                              }`}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>

                            {/* Delete Confirmation workflow */}
                            {orderHasReturns ? (
                              <button
                                disabled
                                title="Las facturas con devolución registrada se conservan por trazabilidad"
                                className="p-2 bg-zinc-900/50 text-zinc-600 rounded-lg border border-zinc-800 cursor-not-allowed opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : deletingId === order.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={async () => {
                                    setIsDeletingLoading(order.id);
                                    try {
                                      await onDeleteOrder(order.id);
                                    } finally {
                                      setIsDeletingLoading(null);
                                      setDeletingId(null);
                                    }
                                  }}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white text-[9.5px] uppercase font-black rounded-lg cursor-pointer"
                                >
                                  {isDeletingLoading === order.id ? "..." : "Sí"}
                                </button>
                                <button
                                  onClick={() => setDeletingId(null)}
                                  className="px-2 py-1 bg-zinc-850 hover:bg-zinc-800 text-zinc-300 text-[9.5px] font-bold rounded-lg cursor-pointer border border-zinc-800"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeletingId(order.id)}
                                title="Eliminar venta"
                                className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg transition-all cursor-pointer border border-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {/* Expand toggle */}
                            <button
                              onClick={() => toggleRow(order.id)}
                              className="p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg cursor-pointer transition-all border border-zinc-750"
                            >
                              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </button>

                          </div>
                        </td>
                      </tr>

                      {/* EXPANDED SECTION */}
                      {isExpanded && (
                        <tr className="bg-zinc-950/45 border-l-2 border-indigo-500">
                          <td colSpan={12} className="p-6">
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                              
                              {/* Items Breakdown list */}
                              <div className="lg:col-span-8 space-y-3">
                                <h4 className="text-xs font-black text-indigo-400 uppercase tracking-wider border-b border-zinc-800 pb-2 flex items-center gap-1.5">
                                  <ShoppingBag className="h-4 w-4 text-indigo-500" />
                                  <span>Desglose de Artículos de la Venta</span>
                                </h4>
                                <div className="space-y-2 max-h-64 overflow-y-auto pr-2">
                                  {order.items && order.items.map((item, idx) => {
                                    const p = productsList.find(x => String(x.id) === String(item.productId));
                                    const hist = item.productId ? productLookup.get(String(item.productId)) : undefined;
                                    const costInfo = resolveOrderItemUnitCost(item, productLookup);
                                    const c = costInfo.unitCost;
                                    const itemComUnit = isML ? Number(item.comisionML !== undefined ? item.comisionML : (p?.comisionML ?? hist?.comisionML ?? 0)) : 0;
                                    const itemComTotal = itemComUnit * (item.quantity || 1);
                                    const listML = Number(p?.precioVentaML || 0);
                                    const hasPromoML = isML && listML > 0 && Math.abs(item.unitPrice - listML) > 0.01;
                                    const promoPct = hasPromoML ? (((listML - item.unitPrice) / listML) * 100) : 0;
                                    const returnedItemQty = isTotalReturn ? (item.quantity || 1) : (returnedQtyByIdx[idx] || 0);
                                    return (
                                      <div key={idx} className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-850 gap-3 shadow-md hover:border-zinc-800 transition-all">
                                        <div>
                                          <p className="text-xs font-bold text-zinc-100">
                                            {item.productName}
                                          </p>
                                          <div className="flex flex-wrap gap-2 text-[10px] text-zinc-400 font-bold mt-1.5">
                                            {item.sku && <span className="bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">SKU: {item.sku}</span>}
                                            {item.sizeSelected && <span className="bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">Talle: {item.sizeSelected}</span>}
                                            {item.colorSelected && <span className="bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">Color: {item.colorSelected}</span>}
                                            <span className="bg-indigo-500/10 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-500/20 font-mono">
                                              {item.quantity} x $ {formatUYU(item.unitPrice)}
                                            </span>
                                            {returnedItemQty > 0 && (
                                              <span className="bg-rose-500/15 text-rose-300 px-1.5 py-0.5 rounded border border-rose-500/30 font-mono">
                                                Devueltas: {returnedItemQty}/{item.quantity}
                                              </span>
                                            )}
                                            {hasPromoML && (
                                              <span className="bg-rose-500/10 text-rose-300 px-1.5 py-0.5 rounded border border-rose-500/20 font-mono">
                                                Lista ML: $ {formatUYU(listML)} ({promoPct > 0 ? `-${promoPct.toFixed(1)}%` : `+${Math.abs(promoPct).toFixed(1)}%`})
                                              </span>
                                            )}
                                            {isML && (
                                              <span className="bg-amber-500/10 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/20 font-mono">
                                                Cargo ML: -$ {formatUYU(itemComTotal)}{item.quantity > 1 ? ` ($${formatUYU(itemComUnit)}/u)` : ""}
                                              </span>
                                            )}
                                            {costInfo.isMissingCost && (
                                              <span className="bg-amber-500/15 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30 font-sans">
                                                Pendiente de conciliación (sin costo histórico)
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <div className="text-right shrink-0 w-full sm:w-auto flex sm:flex-col justify-between items-center sm:items-end border-t sm:border-0 pt-2 sm:pt-0 border-zinc-850">
                                          <p className="text-xs font-mono font-black text-zinc-100">
                                            $ {formatUYU(item.totalPrice)} P. Venta
                                          </p>
                                          <p className="text-[10px] font-mono text-zinc-500 font-bold mt-0.5">
                                            {costInfo.isMissingCost ? "Costo: Pendiente ($ 0)" : `Costo: $ ${formatUYU(c * item.quantity)}`}
                                          </p>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="p-3.5 bg-zinc-950/80 border border-zinc-850 rounded-xl flex flex-wrap gap-4 text-[11px] text-zinc-400 justify-between items-center font-bold">
                                  <p>Subtotal: <span className="font-mono text-xs text-zinc-100 font-black">$ {formatUYU(order.subtotal)}</span></p>
                                  {order.discountAmount > 0 && (
                                    <p className="text-rose-400">
                                      Descuento: <span className="font-mono font-black">-$ {formatUYU(order.discountAmount)}</span>
                                    </p>
                                  )}
                                  <p className="text-white font-extrabold text-xs">
                                    Total Facturado: <span className="font-mono text-sm text-indigo-400 font-black">$ {formatUYU(order.total)}</span>
                                  </p>
                                  {order.couponCode && (
                                    <p className="bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.5 rounded font-mono font-extrabold">
                                      Cupón: {order.couponCode}
                                    </p>
                                  )}
                                </div>

                                {/* MERCADO LIBRE DETAILED SETTLEMENT BREAKDOWN */}
                                {isML && mlNetTotal !== null && (
                                  <div className="p-4 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/35 rounded-xl space-y-2.5 shadow-md">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
                                      <div className="flex items-center gap-2">
                                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-400 text-black shadow-sm">
                                          Mercado Libre
                                        </span>
                                        <span className="text-xs font-black text-amber-300">
                                          Cobro Aprobado / Liquidación Neta a Cobrar
                                        </span>
                                      </div>
                                      <span className="text-[10px] text-zinc-400 font-mono font-medium">
                                        <span>Fórmula: Precio Producto - Cargos por Venta - Cargo Mercado Envíos</span>
                                        {(order.shippingCost || 0) > 0 && <span> + Envío</span>}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono pt-1">
                                      <div className="p-2.5 bg-zinc-950/60 rounded-xl border border-zinc-800">
                                        <span className="block text-[9.5px] font-sans font-bold text-zinc-400 uppercase">1. Precio del Producto</span>
                                        <span className="text-sm font-black text-white">$ {formatUYU(totalPriceProducts)}</span>
                                        {(order.discountAmount || 0) > 0 && (
                                          <span className="block text-[9px] text-zinc-400 font-bold mt-0.5">
                                            Lista: ${formatUYU(order.subtotal)} · Cupón: <span className="text-rose-400">-${formatUYU(order.discountAmount)}</span>
                                          </span>
                                        )}
                                      </div>
                                      <div className="p-2.5 bg-zinc-950/60 rounded-xl border border-amber-500/20">
                                        <span className="block text-[9.5px] font-sans font-bold text-amber-400 uppercase">2. Cargos por Venta</span>
                                        <span className="text-sm font-black text-amber-400">-$ {formatUYU(totalComisionML)}</span>
                                      </div>
                                      <div className={`p-2.5 bg-zinc-950/60 rounded-xl border ${mlShippingFee > 0 ? "border-rose-500/20" : "border-sky-500/20"}`}>
                                        <span className={`block text-[9.5px] font-sans font-bold uppercase ${mlShippingFee > 0 ? "text-rose-400" : "text-sky-400"}`}>
                                          {mlShippingFee > 0 ? "3. Cargo Mercado Envíos" : "3. Envíos"}
                                        </span>
                                        {mlShippingFee > 0 ? (
                                          <span className="text-sm font-black text-rose-400">-$ {formatUYU(mlShippingFee)}</span>
                                        ) : (order.shippingCost || 0) > 0 ? (
                                          <span className="text-sm font-black text-sky-400">$ {formatUYU(order.shippingCost || 0)}</span>
                                        ) : (
                                          <span className="text-sm font-black text-zinc-400">$ 0</span>
                                        )}
                                        {mlShippingFee > 0 && (order.shippingCost || 0) > 0 && (
                                          <span className="block text-[9.5px] text-sky-400 font-bold mt-0.5">
                                            A cargo comprador: +$ {formatUYU(order.shippingCost || 0)}
                                          </span>
                                        )}
                                        {mlShippingFee === 0 && (order.shippingCost || 0) > 0 && (
                                          <span className="block text-[9px] text-zinc-400 font-bold mt-0.5">
                                            A cargo del comprador
                                          </span>
                                        )}
                                      </div>
                                      <div className="p-2.5 bg-amber-500/15 rounded-xl border border-amber-500/40 shadow-inner">
                                        <span className="block text-[9.5px] font-sans font-black text-amber-300 uppercase">Total a Cobrar ML</span>
                                        <span className="text-base font-black text-amber-300">$ {formatUYU(mlNetTotal)} UYU</span>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* MERCADO PAGO OFFICIAL DETAILED SETTLEMENT BREAKDOWN */}
                                {(order.paymentMethod === "mercadopago" || (order.paymentFee !== undefined && Number(order.paymentFee) > 0) || order.paymentNetReceived !== undefined || order.paymentDetails || (order.canal && order.canal.toLowerCase().includes("mercado pago")) || (order.canal && order.canal.toLowerCase() === "web") || order.paymentId) && (
                                  <div className="p-4 bg-gradient-to-br from-sky-950/30 via-zinc-950/90 to-zinc-950 border border-sky-500/30 rounded-2xl space-y-3.5 shadow-lg relative overflow-hidden">
                                    <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500" />
                                    
                                    {/* Header & Sync */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
                                      <div className="flex items-center gap-2.5">
                                        <div className="p-2 bg-sky-500/15 text-sky-400 border border-sky-500/30 rounded-xl">
                                          <ShoppingBag className="h-4 w-4" />
                                        </div>
                                        <div>
                                          <div className="flex items-center gap-2">
                                            <span className="text-sm font-black text-white">Detalle de Operación Mercado Pago</span>
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                              {order.status === "pago_aprobado" ? "Aprobado" : "Verificado"}
                                            </span>
                                          </div>
                                          <p className="text-[10.5px] text-zinc-400 font-medium mt-0.5">
                                            Desglose oficial de retenciones y acreditación bancaria en tu cuenta
                                          </p>
                                        </div>
                                      </div>

                                      {/* Sync Button */}
                                      <button
                                        type="button"
                                        disabled={syncingOrderId === order.id}
                                        onClick={() => handleSyncMercadoPago(order.id)}
                                        className="px-3 py-1.5 bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/40 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                                        title="Consultar la API de Mercado Pago para actualizar comisiones y neto recibido"
                                      >
                                        <RefreshCw className={`h-3.5 w-3.5 ${syncingOrderId === order.id ? "animate-spin text-sky-400" : ""}`} />
                                        <span>{syncingOrderId === order.id ? "Consultando MP..." : "Sincronizar con Mercado Pago"}</span>
                                      </button>
                                    </div>

                                    {/* Sync feedback alerts */}
                                    {syncSuccessMsg && syncSuccessMsg.id === order.id && (
                                      <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs font-bold text-emerald-300 flex items-center gap-2">
                                        <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                        <span>{syncSuccessMsg.msg}</span>
                                      </div>
                                    )}
                                    {syncErrorMsg && syncErrorMsg.id === order.id && (
                                      <div className="p-2.5 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs font-bold text-rose-300 flex items-center gap-2">
                                        <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                                        <span>{syncErrorMsg.msg}</span>
                                      </div>
                                    )}

                                    {/* Breakdown Box styled faithful to Mercado Pago */}
                                    <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-xl p-4 space-y-2.5 text-xs">
                                      {/* Pago bruto del cliente */}
                                      <div className="flex justify-between items-center text-zinc-300">
                                        <span className="font-semibold text-zinc-400">Pago</span>
                                        <span className="font-mono font-bold text-white text-sm">
                                          $ {(order.total || totalPriceProducts).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                      </div>

                                      {/* Itemized Fees from Mercado Pago */}
                                      {order.paymentDetails?.fees && Array.isArray(order.paymentDetails.fees) && order.paymentDetails.fees.length > 0 ? (
                                        order.paymentDetails.fees.map((fee: any, fIdx: number) => (
                                          <div key={fIdx} className="flex justify-between items-center text-rose-400 font-mono text-[11.5px]">
                                            <span className="font-sans font-medium text-zinc-400">{fee.name || "Cargo"}</span>
                                            <span className="font-bold">
                                              -$ {Number(fee.amount).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                          </div>
                                        ))
                                      ) : (order.paymentFee !== undefined && Number(order.paymentFee) > 0) ? (
                                        <div className="flex justify-between items-center text-rose-400 font-mono text-[11.5px]">
                                          <span className="font-sans font-medium text-zinc-400">Cargo de Mercado Pago y financiación</span>
                                          <span className="font-bold">
                                            -$ {Number(order.paymentFee).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="text-[11px] text-zinc-500 italic">
                                          Haz clic en "Sincronizar con Mercado Pago" para descargar el desglose exacto de cargos de la pasarela.
                                        </div>
                                      )}

                                      {/* Total Recibido Highlight Banner */}
                                      <div className="border-t border-zinc-800 pt-3 mt-2 flex flex-wrap justify-between items-center bg-sky-500/10 -mx-4 -mb-4 p-4 rounded-b-xl border-sky-500/25">
                                        <div>
                                          <span className="text-xs font-black text-sky-200 uppercase tracking-wider block">
                                            Total recibido en cuenta
                                          </span>
                                          <span className="text-[10px] text-zinc-400 font-medium">
                                            Monto neto acreditado en tu dinero disponible
                                          </span>
                                        </div>
                                        <div className="text-right">
                                          <span className="text-lg font-black text-sky-300 font-mono">
                                            $ {(order.paymentNetReceived !== undefined && order.paymentNetReceived !== null ? Number(order.paymentNetReceived) : ((order.total || totalPriceProducts) - (Number(order.paymentFee) || 0))).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} UYU
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Transaction Metadata Footer */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-[11px]">
                                      {/* Medio de pago */}
                                      <div className="p-3 bg-zinc-950/50 rounded-xl border border-zinc-800/60">
                                        <span className="text-[10px] text-zinc-400 uppercase font-bold block mb-1">Medio de pago</span>
                                        <div className="flex items-center gap-1.5 font-bold text-zinc-200">
                                          <span>
                                            {order.paymentDetails?.paymentMethodId ? order.paymentDetails.paymentMethodId.toUpperCase() : "Mercado Pago"}
                                            {order.paymentDetails?.cardLastFour ? ` **** ${order.paymentDetails.cardLastFour}` : ""}
                                          </span>
                                        </div>
                                        {order.paymentDetails?.installments && (
                                          <span className="text-[10px] text-zinc-400 block mt-0.5">
                                            {order.paymentDetails.installments} cuotas
                                          </span>
                                        )}
                                      </div>

                                      {/* N.° de operación */}
                                      <div className="p-3 bg-zinc-950/50 rounded-xl border border-zinc-800/60">
                                        <span className="text-[10px] text-zinc-400 uppercase font-bold block mb-1">N.º de operación MP</span>
                                        <div className="flex items-center justify-between gap-1 font-mono font-bold text-zinc-200">
                                          <span>{order.paymentId || order.paymentDetails?.operationNumber || "Sin ID asignado"}</span>
                                          {(order.paymentId || order.paymentDetails?.operationNumber) && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                navigator.clipboard.writeText(order.paymentId || order.paymentDetails?.operationNumber || "");
                                              }}
                                              title="Copiar N° de operación"
                                              className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors cursor-pointer"
                                            >
                                              <Copy className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      {/* Referencia interna */}
                                      <div className="p-3 bg-zinc-950/50 rounded-xl border border-zinc-800/60">
                                        <span className="text-[10px] text-zinc-400 uppercase font-bold block mb-1">Referencia interna (Orden)</span>
                                        <span className="font-mono text-zinc-300 font-bold truncate block" title={order.id}>
                                          #{order.id.substring(0, 8)}...
                                        </span>
                                      </div>
                                    </div>

                                  </div>
                                )}

                                {/* RETURN / CREDIT NOTE HISTORY */}
                                {orderHasReturns && (
                                  <div className="p-4 bg-rose-950/20 border border-rose-500/30 rounded-xl space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/20 pb-2">
                                      <div className="flex items-center gap-2">
                                        <RotateCcw className="h-4 w-4 text-rose-400" />
                                        <span className="text-xs font-black text-rose-300 uppercase tracking-wider">
                                          Historial de Devoluciones / Notas de Crédito
                                        </span>
                                      </div>
                                      <span className="text-[11px] font-mono font-bold text-rose-300 tabular-nums">
                                        Cargos ML/MP retenidos: -$ {formatUYU(nonRefundedPlatformFees)}
                                      </span>
                                    </div>

                                    {Array.isArray(order.returns) && order.returns.length > 0 ? (
                                      <div className="space-y-2.5">
                                        {order.returns.map((ret) => (
                                          <div key={ret.id} className="p-3 bg-zinc-950/70 rounded-xl border border-zinc-800 space-y-2 text-xs">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="flex items-center gap-2">
                                                <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-black text-rose-300 uppercase">
                                                  {ret.returnType === "total" ? "Devolución total" : "Devolución parcial"}
                                                </span>
                                                <span className="font-bold text-zinc-100">{ret.reason}</span>
                                              </div>
                                              <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                                                {ret.createdAt ? new Date(ret.createdAt).toLocaleString("es-AR") : ""} · Depósito: {ret.depositoDestino}
                                              </span>
                                            </div>

                                            {ret.notes && (
                                              <p className="text-[11px] text-zinc-400 italic">"{ret.notes}"</p>
                                            )}

                                            <div className="flex flex-wrap gap-1.5">
                                              {(ret.items || []).map((ri, rIdx) => (
                                                <span
                                                  key={rIdx}
                                                  className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                                    ri.restocked
                                                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                                                      : "bg-rose-500/10 border-rose-500/25 text-rose-300"
                                                  }`}
                                                >
                                                  {ri.quantityReturned}x {ri.productName} ({ri.restocked ? "Reintegrado al stock" : "Dañado / pérdida"})
                                                </span>
                                              ))}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-4 pt-1 text-[10.5px] font-mono text-zinc-300 tabular-nums">
                                              <span>Facturado devuelto: <strong className="text-white">-$ {formatUYU(ret.refundedProductAmount)}</strong></span>
                                              {Number(ret.extraReturnShippingCost || 0) > 0 && (
                                                <span>Flete retorno: <strong className="text-rose-300">-$ {formatUYU(ret.extraReturnShippingCost || 0)}</strong></span>
                                              )}
                                              {Number(ret.damagedMerchandiseCost || 0) > 0 && (
                                                <span>Pérdida mercadería: <strong className="text-rose-300">-$ {formatUYU(ret.damagedMerchandiseCost || 0)}</strong></span>
                                              )}
                                              <span className="text-amber-300">
                                                {ret.retainPlatformFees !== false
                                                  ? "Plataforma retuvo 100% de cargos"
                                                  : "Reintegro parcial/total de cargos aplicado"}
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-zinc-400">
                                        Pedido marcado como reembolsado / devuelto. Las comisiones y costos de plataforma permanecen descontados.
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Manual Status updates and other data */}
                              <div className="lg:col-span-4 space-y-4">
                                <div>
                                  <h4 className="text-xs font-black text-indigo-400 uppercase tracking-wider border-b border-zinc-800 pb-2 flex items-center gap-1.5">
                                    <User className="h-4 w-4 text-indigo-500" />
                                    <span>Datos de la Operación</span>
                                  </h4>
                                  <div className="mt-2.5 text-xs text-zinc-300 space-y-2 font-bold">
                                    <p><strong className="text-zinc-500 mr-1">Cliente:</strong> {order.customerName}</p>
                                    <p><strong className="text-zinc-500 mr-1">Email:</strong> {order.customerEmail || "Sin email registrado"}</p>
                                    {order.customerPhone && <p><strong className="text-zinc-500 mr-1">Teléfono:</strong> {order.customerPhone}</p>}
                                    {order.notes && <p className="bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-850 text-[10.5px] italic mt-1 font-semibold text-zinc-400">"{order.notes}"</p>}
                                    
                                    {/* Display shipping/delivery details if any associated record exists */}
                                    {(() => {
                                      const existingShip = store.shippings?.find(s => s.orderId === order.id);
                                      if (!existingShip) return null;
                                      return (
                                        <div className="mt-3.5 p-3 bg-indigo-950/20 rounded-xl border border-indigo-500/10 space-y-1.5 text-xs text-zinc-300 font-bold">
                                          <p className="text-[10.5px] uppercase tracking-wider text-indigo-400 border-b border-zinc-800/40 pb-1 flex items-center gap-1.5">
                                            <Truck className="h-3.5 w-3.5" />
                                            <span>Detalles de Envío</span>
                                          </p>
                                          <p><strong className="text-zinc-400 mr-1">Dirección:</strong> {existingShip.deliveryAddress}</p>
                                          {existingShip.deliveryHours && <p><strong className="text-zinc-400 mr-1">Horario:</strong> {existingShip.deliveryHours}</p>}
                                          <p className="flex items-center gap-1.5">
                                            <strong className="text-zinc-400 mr-1">Reparto:</strong>
                                            <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider font-extrabold ${
                                              existingShip.status === 'Entregado' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' :
                                              existingShip.status === 'Cancelado' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/20' :
                                              existingShip.status === 'En Viaje' ? 'bg-sky-500/15 text-sky-400 border border-sky-500/20' :
                                              'bg-amber-500/15 text-amber-400 border border-amber-500/20'
                                            }`}>
                                              {existingShip.status}
                                            </span>
                                          </p>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  {order.status === "pago_aprobado" && (
                                    <button
                                      type="button"
                                      onClick={() => setReturnModalOrder(order)}
                                      className="w-full py-2.5 px-3 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-black text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 mb-2"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      <span>Registrar Devolución / Nota de Crédito</span>
                                    </button>
                                  )}

                                  <h5 className="text-[10px] text-zinc-455 font-extrabold uppercase tracking-wider">
                                    Modificar Estado Manualmente
                                  </h5>

                                  {orderHasReturns ? (
                                    <p className="text-[11px] text-zinc-400 bg-zinc-950/60 border border-zinc-800 rounded-lg p-2.5">
                                      Esta factura ya tiene devoluciones registradas; el estado queda protegido para mantener la coherencia de stock y comisiones.
                                    </p>
                                  ) : (
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <button
                                        disabled={updatingId !== null}
                                        onClick={() => handleUpdateStatus(order.id, "pago_aprobado")}
                                        className={`px-3 py-2 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                          order.status === "pago_aprobado"
                                            ? "bg-emerald-600/25 border border-emerald-500/40 text-emerald-400 font-extrabold scale-[1.01] shadow-[0_0_10px_rgba(16,185,129,0.15)]"
                                            : "bg-zinc-950/40 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
                                        }`}
                                      >
                                        ✓ Aprobado
                                      </button>
                                      
                                      <button
                                        disabled={updatingId !== null}
                                        onClick={() => handleUpdateStatus(order.id, "pago_pendiente")}
                                        className={`px-3 py-2 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                          order.status === "pago_pendiente"
                                            ? "bg-amber-500/20 border border-amber-500/30 text-amber-400 font-extrabold scale-[1.01] shadow-[0_0_10px_rgba(245,158,11,0.15)]"
                                            : "bg-zinc-950/40 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
                                        }`}
                                      >
                                        ⌚ Pendiente
                                      </button>

                                      <button
                                        disabled={updatingId !== null}
                                        onClick={() => handleUpdateStatus(order.id, "pago_rechazado")}
                                        className={`px-3 py-2 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                          order.status === "pago_rechazado"
                                            ? "bg-rose-500/20 border border-rose-500/30 text-rose-400 font-extrabold scale-[1.01] shadow-[0_0_10px_rgba(244,63,94,0.15)]"
                                            : "bg-zinc-950/40 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
                                        }`}
                                      >
                                        ✗ Rechazado
                                      </button>

                                      <button
                                        disabled={updatingId !== null}
                                        onClick={() => handleUpdateStatus(order.id, "pedido_iniciado")}
                                        className={`px-3 py-2 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                          order.status === "pedido_iniciado"
                                            ? "bg-sky-500/20 border border-sky-500/30 text-sky-400 font-extrabold scale-[1.01] shadow-[0_0_10px_rgba(14,165,233,0.15)]"
                                            : "bg-zinc-950/40 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
                                        }`}
                                      >
                                        📝 Lead
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {order.status === "pago_pendiente" && (
                                  <div className="p-3.5 bg-amber-500/10 border border-amber-500/35 rounded-xl space-y-2 mt-2 animate-fade-in text-left">
                                    <h6 className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                                      <span className="text-xs">📢</span>
                                      <span>Acción Recomendada: Recordatorio de Pago</span>
                                    </h6>
                                    <p className="text-[11px] text-zinc-300 font-bold leading-relaxed">
                                      Este pedido está en estado <strong>Pendiente de Pago</strong>. Puedes contactar al cliente con un mensaje personalizado y las instrucciones bancarias haciendo clic en el siguiente botón:
                                    </p>
                                    <button
                                      onClick={() => handleWhatsAppChat(order)}
                                      className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-zinc-950 font-black text-xs rounded-xl transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(245,158,11,0.2)]"
                                    >
                                      <Phone className="h-4 w-4 mr-1.5" />
                                      <span>Enviar Recordatorio de Pago por WhatsApp</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION FOOTER */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-zinc-800/80 bg-zinc-950/20 flex items-center justify-between gap-4">
            <span className="text-xs text-zinc-400 font-bold">
              Mostrando registros <strong className="text-zinc-100">{startIndex + 1} - {Math.min(startIndex + itemsPerPage, totalItems)}</strong> de un total de <strong className="text-zinc-100">{totalItems}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              {/* Prev */}
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={safeCurrentPage === 1}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  safeCurrentPage === 1
                    ? "bg-zinc-950/20 border-zinc-900 text-zinc-600 cursor-not-allowed"
                    : "bg-zinc-950/40 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700/60"
                }`}
              >
                Anterior
              </button>

              {/* Page Numbers */}
              {getPageNumbers().map((p, idx) => {
                if (p === "...") {
                  return <span key={`dots-${idx}`} className="px-2 text-zinc-600 font-bold">...</span>;
                }
                const pageNum = p as number;
                return (
                  <button
                    key={`page-${pageNum}`}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`h-8 w-8 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      safeCurrentPage === pageNum
                        ? "bg-indigo-600 text-white font-extrabold shadow-[0_0_12px_rgba(79,70,229,0.25)]"
                        : "bg-zinc-950/40 border border-zinc-850 hover:border-zinc-700 text-zinc-300 hover:text-white"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              {/* Next */}
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={safeCurrentPage === totalPages}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  safeCurrentPage === totalPages
                    ? "bg-zinc-950/20 border-zinc-900 text-zinc-600 cursor-not-allowed"
                    : "bg-zinc-950/40 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700/60"
                }`}
              >
                Siguiente
              </button>
            </div>
          </div>
        )}

      </div>

      {/* REGISTRAR NUEVA VENTA MODAL */}
      {isModalOpen && typeof document !== "undefined" && createPortal(
        <div
          translate="no"
          className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200 notranslate"
          onMouseDown={(e) => {
            modalBackdropMouseDownRef.current = (e.target === e.currentTarget);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && modalBackdropMouseDownRef.current) {
              setIsModalOpen(false);
              setEditingOrderId(null);
            }
            modalBackdropMouseDownRef.current = false;
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            className="bg-zinc-900/98 backdrop-blur-2xl w-full max-w-4xl rounded-2xl border border-zinc-700/80 shadow-[0_25px_60px_rgba(0,0,0,0.85)] flex flex-col max-h-[88vh] my-auto overflow-hidden animate-in zoom-in-95 duration-200 ring-1 ring-white/10"
          >
            
            {/* Modal Header */}
            <div className="p-5 border-b border-zinc-800/85 flex justify-between items-center bg-zinc-950/40">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-indigo-500 animate-pulse" />
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">
                  {editingOrderId ? "Editar Venta / Factura" : "Registrar Nueva Venta (Asistente de Facturación)"}
                </h3>
              </div>
              <button
                onClick={() => { setIsModalOpen(false); setEditingOrderId(null); }}
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all cursor-pointer border border-transparent hover:border-zinc-700/50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div ref={modalBodyRef} className="p-6 overflow-y-auto space-y-6 flex-1 relative scroll-smooth">
              
              {newSaleErrorMessage && (
                <div className="sticky top-0 z-50 p-4 bg-rose-950/95 backdrop-blur-md border-2 border-rose-500 rounded-2xl text-rose-100 text-xs sm:text-sm flex items-center justify-center gap-3 font-extrabold shadow-2xl shadow-rose-950/80 text-center animate-in fade-in zoom-in-95 duration-200">
                  <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 animate-bounce" />
                  <span className="flex-1 text-center font-black">{newSaleErrorMessage}</span>
                  <button
                    type="button"
                    onClick={() => setNewSaleErrorMessage(null)}
                    className="p-1.5 text-rose-300 hover:text-white hover:bg-rose-900/60 rounded-xl transition cursor-pointer shrink-0"
                    title="Cerrar advertencia"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* 1. PRODUCT AUTOCOMPLETE SEARCH */}
              <div className="space-y-2 relative z-40">
                <label className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Search className="h-3.5 w-3.5 text-indigo-400" />
                  <span>1. Buscar Artículo a Agregar</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={productSearchQuery}
                    onChange={(e) => handleProductSearch(e.target.value)}
                    placeholder="Buscar por palabras sueltas (ej: funda turquesa), código o SKU..."
                    className="w-full px-4 py-3 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs outline-none text-white placeholder-zinc-500 font-bold shadow-inner transition-all"
                  />
                  
                  {/* Suggestions List */}
                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-zinc-950 border border-zinc-800 rounded-xl shadow-[0_12px_40px_rgba(0,0,0,0.6)] z-[110] max-h-60 overflow-y-auto divide-y divide-zinc-900 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                      {searchResults.map((res, idx) => {
                        const productImg = res.variant?.imageUrl || res.product?.imageUrl;
                        return (
                          <div
                            key={`${res.product?.id ?? "p"}-${res.variant?.id ?? res.sku ?? idx}`}
                            onClick={() => handleAddProductToSale(res)}
                            className="p-3 hover:bg-indigo-500/10 cursor-pointer text-xs flex justify-between items-center transition-colors border-b border-zinc-900/50"
                          >
                            <div className="flex items-center gap-3">
                              {/* Product Thumbnail */}
                              <div className="h-10 w-10 rounded-lg overflow-hidden border border-zinc-800/80 bg-zinc-900 shrink-0 flex items-center justify-center">
                                {productImg ? (
                                  <img 
                                    src={productImg} 
                                    alt={res.displayName} 
                                    className="h-full w-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <ShoppingBag className="h-4 w-4 text-zinc-600" />
                                )}
                              </div>
                              <div>
                                <p className="font-bold text-zinc-100">{res.displayName}</p>
                                <p className="text-[9.5px] text-zinc-500 font-mono mt-0.5">SKU: {res.sku || "N/A"}</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="font-bold text-indigo-400 font-mono">
                                $ {((newSaleCanal && newSaleCanal.toLowerCase() === "mercado libre" && res.product.precioVentaML) ? res.product.precioVentaML : res.price).toLocaleString("es-AR")}
                              </span>
                              {Boolean(newSaleCanal && newSaleCanal.toLowerCase() === "mercado libre" && res.product.precioVentaML) && (
                                <span className="block text-[8px] uppercase tracking-wider text-amber-500 font-black mt-0.5">Precio ML</span>
                              )}
                              <span className="block text-[8px] uppercase tracking-wider text-zinc-500 mt-0.5 font-bold">
                                Stock: {res.variant ? (res.variant.stock ?? res.product.stock) : res.product.stock}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. ADDED ITEMS IN THIS TRANSACTION */}
              <div className="space-y-2">
                <label className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <ShoppingBag className="h-3.5 w-3.5 text-indigo-400" />
                  <span>2. Artículos en esta Transacción ({newSaleItems.length})</span>
                </label>

                {newSaleItems.length === 0 ? (
                  <div className="p-8 border-2 border-dashed border-zinc-800 rounded-xl text-center bg-zinc-950/30">
                    <ShoppingBag className="h-8 w-8 text-zinc-600 mx-auto mb-2.5 animate-pulse" />
                    <p className="text-xs text-zinc-400 font-bold">La transacción está vacía.</p>
                    <p className="text-[10px] text-zinc-500 mt-1 font-semibold">Busque y agregue artículos utilizando el buscador de arriba.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {newSaleItems.map((item, idx) => {
                      const isMLCanal = newSaleCanal.toLowerCase() === "mercado libre";
                      const numUnitPrice = Number(item.unitPrice) || 0;
                      const numComUnit = Number(item.comisionML) || 0;
                      const itemSubtotal = Number((item.quantity * numUnitPrice).toFixed(2));
                      const itemCostoTotal = item.quantity * (Number(item.costPrice) || 0);
                      const itemComisionTotal = isMLCanal ? Number((item.quantity * numComUnit).toFixed(2)) : 0;
                      const grossCartSub = newSaleItems.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
                      const cleanCartDisc = Math.min(grossCartSub, parseDecimalInput(newSaleDiscountAmount));
                      const itemCouponShare = isMLCanal && grossCartSub > 0 && cleanCartDisc > 0
                        ? Number((cleanCartDisc * (itemSubtotal / grossCartSub)).toFixed(2))
                        : 0;
                      const itemNetSubtotal = Number((itemSubtotal - itemCouponShare).toFixed(2));
                      const itemProfit = itemNetSubtotal - itemCostoTotal - itemComisionTotal;
                      
                      // Find matched product to retrieve its thumbnail image and ML list price
                      const matchedProduct = productsList.find(p => String(p.id) === String(item.productId));
                      const listPriceML = Number(matchedProduct?.precioVentaML || 0);
                      const hasPromoDiff = isMLCanal && listPriceML > 0 && Math.abs(numUnitPrice - listPriceML) > 0.01;
                      const impliedPromoPct = hasPromoDiff ? (((listPriceML - numUnitPrice) / listPriceML) * 100) : 0;

                      let matchedImgUrl = matchedProduct?.imageUrl;
                      if (item.sizeSelected || item.colorSelected) {
                        const matchedVariant = matchedProduct?.variants?.find(v => 
                          (!item.sizeSelected || v.size === item.sizeSelected) && 
                          (!item.colorSelected || v.color === item.colorSelected)
                        );
                        if (matchedVariant?.imageUrl) {
                          matchedImgUrl = matchedVariant.imageUrl;
                        }
                      }

                      return (
                        <div key={item._uid || `${item.productId ?? "p"}-${item.variantId ?? item.sku ?? "v"}-${idx}`} className="p-3.5 bg-zinc-950/40 rounded-xl border border-zinc-800/70 space-y-2.5 hover:border-zinc-750 transition-all">
                          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                            <div className="flex items-center gap-3">
                              {/* Product Thumbnail inside cart list */}
                              <div className="h-10 w-10 rounded-lg overflow-hidden border border-zinc-800/80 bg-zinc-900 shrink-0 flex items-center justify-center">
                                {matchedImgUrl ? (
                                  <img 
                                    src={matchedImgUrl} 
                                    alt={item.productName} 
                                    className="h-full w-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <ShoppingBag className="h-4 w-4 text-zinc-600" />
                                )}
                              </div>
                              <div className="space-y-1">
                                <p className="text-xs font-bold text-zinc-100">{item.productName}</p>
                                <div className="flex flex-wrap gap-1.5 text-[9.5px] text-zinc-450 font-bold">
                                  {item.sku && <span className="bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">SKU: {item.sku}</span>}
                                  {item.sizeSelected && <span className="bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">Talle: {item.sizeSelected}</span>}
                                  {item.colorSelected && <span className="bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">Color: {item.colorSelected}</span>}
                                  <span className="bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.5 rounded font-mono">Costo Unit: $ {formatUYU(item.costPrice)}</span>
                                  {hasPromoDiff && (
                                    <span className="bg-rose-500/10 text-rose-300 border border-rose-500/25 px-1.5 py-0.5 rounded font-mono">
                                      Lista ML: ${formatUYU(listPriceML)} ({impliedPromoPct > 0 ? `-${impliedPromoPct.toFixed(1)}%` : `+${Math.abs(impliedPromoPct).toFixed(1)}%`})
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Controls (quantity and price override) */}
                            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto md:shrink-0 justify-between md:justify-end">
                              
                              {/* Quantity */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9.5px] font-extrabold uppercase text-zinc-500">Cant</span>
                                <div className="flex items-center border border-zinc-800 rounded-xl bg-zinc-950 overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSaleItem(idx, "quantity", item.quantity - 1)}
                                    className="px-2.5 py-1 text-xs hover:bg-zinc-800 text-zinc-300 rounded-l cursor-pointer transition-colors"
                                  >
                                    -
                                  </button>
                                  <input
                                    type="number"
                                    value={item.quantity}
                                    onChange={(e) => handleUpdateSaleItem(idx, "quantity", parseInt(e.target.value) || 0)}
                                    className="w-10 text-center text-xs font-bold outline-none border-x border-zinc-800 bg-zinc-950/60 text-white font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSaleItem(idx, "quantity", item.quantity + 1)}
                                    className="px-2.5 py-1 text-xs hover:bg-zinc-800 text-zinc-300 rounded-r cursor-pointer transition-colors"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>

                              {/* Custom selling price override */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9.5px] font-extrabold uppercase text-zinc-500">P. Venta UYU</span>
                                <input
                                  type="text"
                                  value={item.unitPrice}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                      const normalized = val.replace(",", ".");
                                      handleUpdateSaleItem(idx, "unitPrice", normalized);
                                    }
                                  }}
                                  className="w-24 px-2 py-1 text-xs font-bold outline-none border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl font-mono text-right bg-zinc-950/60 text-white shadow-inner"
                                />
                              </div>

                              {/* Subtotal of row */}
                              <div className="text-right min-w-[100px] font-mono">
                                <span className="block text-xs font-black text-zinc-100">
                                  $ {formatUYU(itemSubtotal)}
                                </span>
                                <span className={`block text-[9.5px] font-bold ${itemProfit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                  Profit: {itemProfit >= 0 ? "+" : ""}$ {formatUYU(itemProfit)}
                                </span>
                              </div>

                              {/* Remove item button */}
                              <button
                                type="button"
                                onClick={() => handleRemoveItemFromSale(idx)}
                                className="p-2 text-rose-400 hover:bg-rose-500/15 rounded-lg transition-all border border-rose-500/10 hover:border-rose-500/30 cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>

                            </div>
                          </div>

                          {/* ML PROMO & REAL COMMISSION EDITOR ROW */}
                          {isMLCanal && (
                            <div className="pt-2 border-t border-amber-500/15 bg-amber-500/[0.03] -mx-1 px-2.5 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2.5">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="text-[9px] font-black uppercase tracking-wider text-amber-400">
                                  Mercado Libre:
                                </span>

                                {/* % Promo Quick Apply */}
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-bold text-zinc-400 uppercase" title="Aplica descuento porcentual sobre el precio de lista ML del catálogo">
                                    % Dto Promo
                                  </span>
                                  <input
                                    type="text"
                                    placeholder={impliedPromoPct > 0.05 ? impliedPromoPct.toFixed(0) : "0"}
                                    value={item.promoDiscountPct ?? ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                        handleUpdateSaleItem(idx, "promoDiscountPct", val.replace(",", "."));
                                      }
                                    }}
                                    className="w-14 px-1.5 py-0.5 text-[11px] font-bold outline-none border border-zinc-800 focus:border-rose-400/70 rounded-lg font-mono text-right bg-zinc-950/80 text-rose-300"
                                    title="Ej: 5 para aplicar 5% OFF al precio de lista ML"
                                  />
                                </div>

                                {/* % ML Commission Rate */}
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-bold text-zinc-400 uppercase" title="Porcentaje de comisión ML para recalcular sobre el precio promocional">
                                    % ML
                                  </span>
                                  <input
                                    type="text"
                                    placeholder="%"
                                    value={item.comisionMLPorcentaje ?? ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                        handleUpdateSaleItem(idx, "comisionMLPorcentaje", val.replace(",", "."));
                                      }
                                    }}
                                    className="w-14 px-1.5 py-0.5 text-[11px] font-bold outline-none border border-zinc-800 focus:border-amber-500/70 rounded-lg font-mono text-right bg-zinc-950/80 text-amber-300"
                                    title="Ej: 14 (% ML + Fijo se recalcula automático)"
                                  />
                                </div>

                                {/* Fixed ML Fee */}
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-bold text-zinc-400 uppercase" title="Costo fijo por unidad que cobra Mercado Libre (ej: si ML muestra $30 por 2 unidades, aquí va 15)">
                                    Fijo $/u
                                  </span>
                                  <input
                                    type="text"
                                    value={item.costoFijoML ?? 15}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                        handleUpdateSaleItem(idx, "costoFijoML", val.replace(",", "."));
                                      }
                                    }}
                                    className="w-12 px-1.5 py-0.5 text-[11px] font-bold outline-none border border-zinc-800 focus:border-amber-500/70 rounded-lg font-mono text-right bg-zinc-950/80 text-zinc-200"
                                  />
                                </div>

                                {/* Exact Editable Commission ML per Unit */}
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-extrabold text-amber-400 uppercase">
                                    Com. ML/u $
                                  </span>
                                  <input
                                    type="text"
                                    value={item.comisionML ?? 0}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                        handleUpdateSaleItem(idx, "comisionML", val.replace(",", "."));
                                      }
                                    }}
                                    className="w-20 px-2 py-0.5 text-[11px] font-black outline-none border border-amber-500/40 focus:border-amber-400 rounded-lg font-mono text-right bg-zinc-950 text-amber-300 shadow-inner"
                                    title="Cargo real de Mercado Libre por unidad (cargo % + costo fijo)"
                                  />
                                </div>

                                {/* Exact Editable Total ML Commission for the line item */}
                                <div className="flex items-center gap-1">
                                  <span className="text-[9px] font-extrabold text-amber-300 uppercase" title="Cargos por venta totales de esta línea (igual que figura en Mercado Libre; se divide automáticamente entre las unidades)">
                                    Cargo tot. $
                                  </span>
                                  <input
                                    type="text"
                                    value={item.comisionMLTotalInput !== undefined ? item.comisionMLTotalInput : (itemComisionTotal > 0 ? itemComisionTotal.toFixed(2) : "")}
                                    placeholder="0.00"
                                    onFocus={(e) => e.currentTarget.select()}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                        handleUpdateSaleItem(idx, "comisionMLTotal", val.replace(",", "."));
                                      }
                                    }}
                                    className="w-20 px-2 py-0.5 text-[11px] font-black outline-none border border-amber-400/50 focus:border-amber-300 rounded-lg font-mono text-right bg-zinc-950 text-amber-200 shadow-inner"
                                    title="Escribe el total de 'Cargos por venta' que muestra Mercado Libre (ej: 157.84)"
                                  />
                                </div>
                              </div>

                              <div className="text-[10px] font-mono flex items-center gap-2.5 ml-auto">
                                <span className="text-amber-400 font-bold">
                                  Cargo: -$ {formatUYU(itemComisionTotal)}
                                </span>
                                <span className="text-emerald-300 font-black" title={itemCouponShare > 0 ? `Precio neto ($${formatUYU(itemNetSubtotal)}) - Cargos ML ($${formatUYU(itemComisionTotal)})` : undefined}>
                                  Neto ML: $ {formatUYU(itemNetSubtotal - itemComisionTotal)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. TRANSACTION OPERATION METADATA */}
              <div className="space-y-4">
                <label className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 border-b pb-1.5 border-zinc-800">
                  <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                  <span>3. Datos de la Operación de Venta</span>
                </label>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  
                  {/* Customer name */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider flex items-center justify-between">
                      <span>Cliente Comprador</span>
                      <span className="text-[9px] text-rose-400 font-bold">* Obligatorio</span>
                    </span>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={newSaleCustomerName}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          setNewSaleCustomerName(e.target.value);
                          if (newSaleErrorMessage) setNewSaleErrorMessage(null);
                        }}
                        placeholder="Nombre del cliente"
                        className={`w-full pl-3.5 pr-8 py-2.5 bg-zinc-950/60 border rounded-xl text-xs font-bold text-white placeholder-zinc-500 outline-none shadow-inner transition-all ${
                          newSaleErrorMessage && !newSaleCustomerName.trim()
                            ? "border-rose-500 ring-2 ring-rose-500/30 bg-rose-950/20"
                            : "border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30"
                        }`}
                      />
                      {newSaleCustomerName && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewSaleCustomerName("");
                            if (newSaleErrorMessage) setNewSaleErrorMessage(null);
                          }}
                          className="absolute right-2.5 p-1 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                          title="Borrar nombre"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Customer email */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Correo Electrónico</span>
                    <input
                      type="email"
                      value={newSaleCustomerEmail}
                      onChange={(e) => setNewSaleCustomerEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-white placeholder-zinc-500 outline-none shadow-inner"
                    />
                  </div>

                  {/* Customer phone */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Teléfono de Contacto</span>
                    <input
                      type="text"
                      value={newSaleCustomerPhone}
                      placeholder="e.g. +598 99123456"
                      onChange={(e) => setNewSaleCustomerPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-white placeholder-zinc-500 outline-none shadow-inner"
                    />
                  </div>

                  {/* Deposito origen (Sucursal/Origen) */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Depósito de Origen</span>
                    <select
                      value={newSaleDeposito}
                      onChange={(e) => setNewSaleDeposito(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-zinc-200 outline-none cursor-pointer shadow-sm"
                      style={{ color: "inherit", backgroundColor: "inherit" }}
                    >
                      <option value="Pinamar" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Pinamar (Uruguay Principal)</option>
                      <option value="Montevideo" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Montevideo (Franquicia)</option>
                    </select>
                  </div>

                  {/* Canal de venta */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Canal de Venta</span>
                    <select
                      value={newSaleCanal}
                      onChange={(e) => {
                        const nextCanal = e.target.value;
                        setNewSaleCanal(nextCanal);
                        
                        // Automatically update prices of existing items in the sale transaction based on the new canal
                        const isML = isMercadoLibreChannel(nextCanal);
                        setNewSaleItems(prev => {
                          const mapped = prev.map(item => {
                            const prod = productsList.find(p => String(p.id) === String(item.productId));
                            if (!prod) return item;
                            
                            let updatedPrice = item.unitPrice;
                            let updatedComML = item.comisionML;
                            const ratePct = prod.comisionMLPorcentaje;
                            const fixedFee = prod.costoFijoML !== undefined && prod.costoFijoML !== null ? Number(prod.costoFijoML) : 15;
                            if (isML) {
                              if (prod.precioVentaML && prod.precioVentaML > 0) {
                                updatedPrice = prod.precioVentaML;
                              }
                              updatedComML = (ratePct && Number(ratePct) > 0)
                                ? calculateMlCommission(Number(updatedPrice) || 0, Number(ratePct), fixedFee)
                                : (item.comisionML !== undefined && Number(item.comisionML) > 0 ? item.comisionML : (prod.comisionML || 0));
                            } else {
                              // Restore to web price or variant override price
                              let basePrice = prod.precioWeb || prod.price || 0;
                              if (item.variantId) {
                                const variant = prod.variants?.find(v => v.id === item.variantId);
                                if (variant && variant.price !== undefined) {
                                  basePrice = variant.price;
                                }
                              }
                              updatedPrice = basePrice;
                            }
                            
                            return {
                              ...item,
                              unitPrice: updatedPrice,
                              comisionML: updatedComML,
                              comisionMLPorcentaje: ratePct && Number(ratePct) > 0 ? ratePct : (item.comisionMLPorcentaje ?? ""),
                              costoFijoML: fixedFee,
                              totalPrice: Number((item.quantity * (Number(updatedPrice) || 0)).toFixed(2))
                            };
                          });
                          return applyCouponDiscountToItems(mapped, newSaleDiscountAmount, isML);
                        });
                      }}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-zinc-200 outline-none cursor-pointer shadow-sm"
                      style={{ color: "inherit", backgroundColor: "inherit" }}
                    >
                      <option value="WhatsApp" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>WhatsApp</option>
                      <option value="Mercado Libre" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Mercado Libre</option>
                      <option value="Venta Directa" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Venta Directa</option>
                      <option value="Web" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Página Web</option>
                    </select>
                  </div>

                  {/* Shipping Cost */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                      {isMercadoLibreChannel(newSaleCanal) ? (
                        <span className="text-sky-400">Envíos comprador (+$ UYU)</span>
                      ) : (
                        "Costo Envío de Orden ($ UYU)"
                      )}
                    </span>
                    <input
                      type="number"
                      value={newSaleShippingCost}
                      onChange={(e) => setNewSaleShippingCost(parseFloat(e.target.value) || 0)}
                      className={`w-full px-3.5 py-2.5 bg-zinc-950/60 border rounded-xl text-xs font-bold font-mono text-right outline-none shadow-inner ${
                        isMercadoLibreChannel(newSaleCanal)
                          ? "border-sky-500/40 focus:border-sky-400 text-sky-300"
                          : "border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 text-white"
                      }`}
                      title={isMercadoLibreChannel(newSaleCanal) ? "Envío a cargo del comprador (ej: $169). Suma al Total a Cobrar ML." : undefined}
                    />
                  </div>

                  {/* Mercado Libre Coupon & Seller Shipping Charge (a tu cargo) */}
                  {isMercadoLibreChannel(newSaleCanal) ? (
                    <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {/* Descuento ofrecido por cupón (Mercado Libre) */}
                      <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex flex-col justify-between gap-2">
                        <div>
                          <span className="text-[10.5px] font-black text-rose-300 uppercase tracking-wider block">
                            Descuento ofrecido por cupón (Mercado Libre)
                          </span>
                          <span className="text-[10px] text-zinc-400 font-semibold">
                            Descuento por cupón aplicado al producto (ej: -$ 31,44). Resta del precio y recalcula el % de cargo ML sobre el neto.
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          {(() => {
                            const grossSub = newSaleItems.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
                            const discNum = Math.min(grossSub, parseDecimalInput(newSaleDiscountAmount));
                            const netProd = Math.max(0, grossSub - discNum);
                            const pctOff = grossSub > 0 && discNum > 0 ? ((discNum / grossSub) * 100) : 0;
                            return (
                              <span className="text-[10px] font-mono font-bold text-zinc-300">
                                {grossSub > 0
                                  ? `Neto prod: $${formatUYU(netProd)}${pctOff > 0 ? ` (-${pctOff.toFixed(1)}%)` : ""}`
                                  : "Agrega artículos"}
                              </span>
                            );
                          })()}
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-xs font-mono font-black text-rose-400">-$</span>
                            <input
                              type="text"
                              placeholder="0.00"
                              value={newSaleDiscountAmount}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                  const normalized = val.replace(",", ".");
                                  setNewSaleDiscountAmount(normalized);
                                  setNewSaleItems((prev) => applyCouponDiscountToItems(prev, normalized, true));
                                }
                              }}
                              className="w-28 px-3 py-2 bg-zinc-950 border border-rose-500/40 focus:border-rose-400 rounded-xl text-xs font-black font-mono text-right text-rose-300 outline-none shadow-inner"
                            />
                            <span className="text-[10px] font-mono font-bold text-zinc-400">UYU</span>
                          </div>
                        </div>
                      </div>

                      {/* Cargo por Mercado Envíos (a tu cargo) */}
                      <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex flex-col justify-between gap-2">
                        <div>
                          <span className="text-[10.5px] font-black text-amber-300 uppercase tracking-wider block">
                            Envíos — Cargo por Mercado Envíos (a tu cargo)
                          </span>
                          <span className="text-[10px] text-zinc-400 font-semibold">
                            Descuento de etiqueta / Mercado Envíos que descuenta Mercado Libre de tu cobro (ej: -$ 125,00).
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 pt-1 shrink-0">
                          <span className="text-xs font-mono font-black text-rose-400">-$</span>
                          <input
                            type="text"
                            placeholder="0.00"
                            value={newSaleMlShippingFee}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                                setNewSaleMlShippingFee(val.replace(",", "."));
                              }
                            }}
                            className="w-28 px-3 py-2 bg-zinc-950 border border-amber-500/40 focus:border-amber-400 rounded-xl text-xs font-black font-mono text-right text-amber-300 outline-none shadow-inner"
                          />
                          <span className="text-[10px] font-mono font-bold text-zinc-400">UYU</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Manual Discount for non-ML sales */
                    <div className="space-y-1">
                      <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Descuento ($ UYU)</span>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-mono font-black text-rose-400">-$</span>
                        <input
                          type="text"
                          placeholder="0.00"
                          value={newSaleDiscountAmount}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "" || /^[0-9]+([.,][0-9]*)?$/.test(val)) {
                              setNewSaleDiscountAmount(val.replace(",", "."));
                            }
                          }}
                          className="w-full pl-8 pr-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 rounded-xl text-xs font-bold font-mono text-right text-rose-300 placeholder-zinc-500 outline-none shadow-inner"
                        />
                      </div>
                    </div>
                  )}

                  {/* Coupon optional */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Cupón Aplicado (Opcional)</span>
                    <input
                      type="text"
                      placeholder="e.g. APEX50"
                      value={newSaleCouponCode}
                      onChange={(e) => setNewSaleCouponCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-indigo-400 placeholder-zinc-500 outline-none shadow-inner"
                    />
                  </div>

                  {/* Operational status */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Estado de Aprobación</span>
                    <select
                      value={newSaleStatus}
                      onChange={(e) => setNewSaleStatus(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-zinc-200 outline-none cursor-pointer shadow-sm"
                      style={{ color: "inherit", backgroundColor: "inherit" }}
                    >
                      <option value="pago_aprobado" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Aprobado (Descuenta Stock)</option>
                      <option value="pago_pendiente" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Pendiente (No descuenta stock)</option>
                      <option value="pago_rechazado" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Rechazado</option>
                    </select>
                  </div>

                  {/* Fecha de la Venta */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Fecha de la Venta</span>
                    <input
                      type="date"
                      value={newSaleDate}
                      onChange={(e) => setNewSaleDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold font-mono text-white outline-none shadow-inner"
                    />
                  </div>

                  {/* SECCIÓN DE ENVÍOS COMPACTA EN UNA LÍNEA */}
                  <div className="md:col-span-3 p-3 bg-zinc-900/30 border border-zinc-800/80 rounded-xl space-y-2 shadow-inner">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/40 pb-1.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5 text-indigo-400" />
                        <span>Planificación y Logística de Envío</span>
                      </p>
                      <span className="text-[9px] text-zinc-500 font-semibold">
                        * Si completás la dirección se registra automáticamente en Planificación de Envíos.
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      {/* Dirección de Entrega */}
                      <div className="space-y-1 md:col-span-5">
                        <span className="text-[9.5px] font-black text-zinc-400 uppercase tracking-wider block">Dirección de Entrega (Opcional)</span>
                        <input
                          type="text"
                          value={newSaleCustomerAddress}
                          placeholder="Dirección (ej: Av. Rivera 3033)"
                          onChange={(e) => setNewSaleCustomerAddress(e.target.value)}
                          className="w-full px-3 py-2 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-white placeholder-zinc-600 outline-none shadow-inner"
                        />
                      </div>

                      {/* Horario Coordinado de Delivery */}
                      <div className="space-y-1 md:col-span-4">
                        <span className="text-[9.5px] font-black text-zinc-400 uppercase tracking-wider block">Horario de Entrega / Delivery</span>
                        <input
                          type="text"
                          value={newSaleDeliveryHours}
                          placeholder="ej: Después de 17:00 hs"
                          onChange={(e) => setNewSaleDeliveryHours(e.target.value)}
                          className="w-full px-3 py-2 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-white placeholder-zinc-600 outline-none shadow-inner"
                        />
                      </div>

                      {/* Estado del Reparto */}
                      <div className="space-y-1 md:col-span-3">
                        <span className="text-[9.5px] font-black text-zinc-400 uppercase tracking-wider block">Estado del Reparto</span>
                        <select
                          value={newSaleShippingStatus}
                          onChange={(e) => setNewSaleShippingStatus(e.target.value)}
                          className="w-full px-3 py-2 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs font-bold text-zinc-200 outline-none cursor-pointer shadow-sm"
                          style={{ color: "inherit", backgroundColor: "inherit" }}
                        >
                          <option value="Pendiente" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Pendiente</option>
                          <option value="En Viaje" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>En Viaje</option>
                          <option value="Entregado" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Entregado</option>
                          <option value="Cancelado" style={{ color: "#ffffff", backgroundColor: "#18181b" }}>Cancelado</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Bypass Stock toggle (Historical/Old Sales) */}
                  <div className="flex items-center space-x-3 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3.5 select-none md:col-span-3 shadow-inner">
                    <input
                      id="bypass-stock-deduction"
                      type="checkbox"
                      checked={newSaleBypassStockDeduction}
                      onChange={(e) => setNewSaleBypassStockDeduction(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-500/30 text-amber-500 focus:ring-amber-500/40 bg-zinc-950 cursor-pointer"
                    />
                    <label htmlFor="bypass-stock-deduction" className="text-xs font-bold text-amber-400 cursor-pointer">
                      <strong>Venta Histórica (Sin Descontar Stock):</strong> Marque esta opción para registrar ventas antiguas sin alterar los niveles de stock actuales.
                    </label>
                  </div>

                </div>

                {/* Notes */}
                <div className="space-y-1">
                  <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider">Notas Adicionales de la Venta</span>
                  <textarea
                    rows={2}
                    value={newSaleNotes}
                    onChange={(e) => setNewSaleNotes(e.target.value)}
                    placeholder="Escriba especificaciones del despacho, aclaraciones, etc..."
                    className="w-full px-3.5 py-2.5 bg-zinc-950/60 border border-zinc-800 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 rounded-xl text-xs text-zinc-200 outline-none placeholder-zinc-500 font-semibold shadow-inner"
                  />
                </div>
              </div>

              {/* LIVE SIMULATED REVENUE DISTRIBUTION PREVIEW */}
              {newSaleItems.length > 0 && (() => {
                const grossMontoVenta = newSaleItems.reduce((acc, it) => acc + (Number(it.totalPrice) || 0), 0);
                const cleanDiscountAmount = Math.min(grossMontoVenta, parseDecimalInput(newSaleDiscountAmount));
                const totalMontoVenta = Number((grossMontoVenta - cleanDiscountAmount).toFixed(2));
                const totalCostoProd = newSaleItems.reduce((acc, it) => acc + (it.quantity * (Number(it.costPrice) || 0)), 0);
                const isMLCanal = isMercadoLibreChannel(newSaleCanal);
                const totalComisionML = isMLCanal ? newSaleItems.reduce((acc, it) => acc + (it.quantity * (Number(it.comisionML) || 0)), 0) : 0;
                const totalMlShippingFee = isMLCanal
                  ? Math.max(0, Number(Number(String(newSaleMlShippingFee || 0).replace(",", ".")).toFixed(2)) || 0)
                  : 0;
                
                const netMontoVenta = totalMontoVenta - totalComisionML - totalMlShippingFee;
                const netProfit = netMontoVenta - totalCostoProd;
                const totalACobrarML = netMontoVenta + Number(newSaleShippingCost || 0);
                
                return (
                  <div className="p-5 bg-indigo-500/5 backdrop-blur-md border border-indigo-500/15 rounded-xl space-y-3">
                    <p className="text-[10.5px] font-black uppercase tracking-wider text-indigo-400 flex flex-wrap items-center gap-1">
                      <span>Simulación de Distribución de Comisión para esta Operación</span>
                      {isMLCanal && <span>(Incluye Cupón, Cargos ML y Mercado Envíos)</span>}
                    </p>
                    <div className={`grid grid-cols-2 ${isMLCanal ? "md:grid-cols-7" : "md:grid-cols-5"} gap-3.5 pt-1 font-mono`}>
                      <div>
                        <span className="block text-[9.5px] text-zinc-500 uppercase font-sans font-bold">
                          {cleanDiscountAmount > 0 ? "Precio Neto Venta" : "Monto Venta"}
                        </span>
                        <span className="text-sm font-black text-zinc-100">
                          $ {formatUYU(totalMontoVenta)} UYU
                        </span>
                        {cleanDiscountAmount > 0 && (
                          <span className="block text-[9px] text-rose-400 font-bold">
                            Lista ${formatUYU(grossMontoVenta)} - ${formatUYU(cleanDiscountAmount)} cupón
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="block text-[9.5px] text-zinc-500 uppercase font-sans font-bold">Costo de Prod</span>
                        <span className="text-sm font-black text-zinc-100">
                          $ {formatUYU(totalCostoProd)} UYU
                        </span>
                      </div>
                      {isMLCanal && (
                        <div>
                          <span className="block text-[9.5px] text-amber-500 uppercase font-sans font-bold">Cargos ML</span>
                          <span className="text-sm font-black text-amber-500">
                            -$ {formatUYU(totalComisionML)} UYU
                          </span>
                        </div>
                      )}
                      {isMLCanal && (
                        <div>
                          <span className="block text-[9.5px] text-rose-400 uppercase font-sans font-bold">
                            {totalMlShippingFee > 0 ? "M. Envíos (tuyo)" : "Envío comprador"}
                          </span>
                          <span className={`text-sm font-black ${totalMlShippingFee > 0 ? "text-rose-400" : Number(newSaleShippingCost || 0) > 0 ? "text-sky-400" : "text-zinc-400"}`}>
                            {totalMlShippingFee > 0
                              ? `-$ ${formatUYU(totalMlShippingFee)} UYU`
                              : Number(newSaleShippingCost || 0) > 0
                                ? `+$ ${formatUYU(Number(newSaleShippingCost))} UYU`
                                : "$ 0 UYU"}
                          </span>
                          {totalMlShippingFee > 0 && Number(newSaleShippingCost || 0) > 0 && (
                            <span className="block text-[9px] text-sky-400 font-bold">
                              Comprador: +${formatUYU(Number(newSaleShippingCost))}
                            </span>
                          )}
                        </div>
                      )}
                      {isMLCanal && (
                        <div className="bg-amber-500/15 p-2 rounded-xl border border-amber-500/40 shadow-inner flex flex-col justify-between">
                          <span className="block text-[9px] text-amber-300 uppercase font-sans font-black">
                            Total a Cobrar ML
                          </span>
                          <span className="text-sm font-black text-amber-300">
                            $ {formatUYU(totalACobrarML)} UYU
                          </span>
                          <span className="text-[8px] text-amber-400/80 font-sans font-bold">
                            <span>Venta - Cargos{totalMlShippingFee > 0 ? " - M. Envíos" : ""}</span>
                            {Number(newSaleShippingCost || 0) > 0 && <span> + Envío</span>}
                          </span>
                        </div>
                      )}
                      {newSaleDeposito === "Montevideo" ? (
                        <>
                          <div>
                            <span className="block text-[9.5px] text-emerald-400 uppercase font-sans font-bold">40% Fran. + Envíos</span>
                            <span className="text-sm font-black text-emerald-400">
                              $ {formatUYU(0.4 * netProfit + Number(newSaleShippingCost))} UYU
                            </span>
                          </div>
                          <div>
                            <span className="block text-[9.5px] text-indigo-400 uppercase font-sans font-bold font-sans">Cost + 60% JUEM</span>
                            <span className="text-sm font-black text-indigo-400">
                              $ {formatUYU(totalCostoProd + 0.6 * netProfit)} UYU
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <span className="block text-[9.5px] text-emerald-500/40 uppercase font-sans font-bold">Total Fran</span>
                            <span className="text-sm font-black text-zinc-500">$ 0 UYU</span>
                          </div>
                          <div>
                            <span className="block text-[9.5px] text-indigo-400 uppercase font-sans font-bold">100% JUEM + Envío</span>
                            <span className="text-sm font-black text-indigo-400">
                              $ {formatUYU(netMontoVenta + Number(newSaleShippingCost))} UYU
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}

            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-zinc-800/80 bg-zinc-950/90 flex flex-col gap-3">
              {newSaleErrorMessage && (
                <div className="p-3 bg-rose-950/90 border border-rose-500/60 rounded-xl text-rose-200 text-xs font-bold flex items-center justify-center gap-2.5 text-center shadow-lg animate-in fade-in duration-150">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                  <span className="text-center font-extrabold">{newSaleErrorMessage}</span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
                <button
                  type="button"
                  onClick={() => { setIsModalOpen(false); setEditingOrderId(null); }}
                  className="px-4 py-2 text-xs font-bold text-zinc-400 hover:text-white hover:bg-zinc-850 rounded-xl transition-all w-full sm:w-auto text-center border border-transparent hover:border-zinc-800 cursor-pointer"
                >
                  {editingOrderId ? "Cancelar" : "Cerrar (Mantener Borrador)"}
                </button>
                
                <button
                  type="button"
                  disabled={isSubmittingNewSale}
                  onClick={handleDispatchSale}
                  className={`px-6 py-2.5 rounded-xl text-xs font-black text-white flex items-center justify-center gap-1.5 cursor-pointer w-full sm:w-auto shadow-lg transition-all active:scale-[0.98] ${
                    isSubmittingNewSale
                      ? "bg-zinc-850 text-zinc-500 border border-zinc-800/80 cursor-not-allowed shadow-none"
                      : "bg-indigo-600 hover:bg-indigo-500 shadow-[0_0_15px_rgba(79,70,229,0.3)] hover:shadow-[0_0_20px_rgba(79,70,229,0.45)] border border-indigo-500/50"
                  }`}
                >
                  {isSubmittingNewSale ? (
                    <span>{editingOrderId ? "Guardando cambios..." : "Procesando venta..."}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <ArrowRight className="h-4 w-4" />
                      <span>{editingOrderId ? "Guardar Cambios" : "Despachar Factura"} ({newSaleItems.reduce((acc, it) => acc + it.quantity, 0)} items)</span>
                    </span>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* MODAL DEVOLUCIÓN / NOTA DE CRÉDITO */}
      {returnModalOrder && (
        <OrderReturnModal
          order={returnModalOrder}
          products={productsList}
          historicalProductCosts={store.historicalProductCosts}
          authToken={authToken}
          onClose={() => setReturnModalOrder(null)}
          onReturnSuccess={async (payload) => {
            setReturnModalOrder(null);
            if (onOrderReturnProcessed) {
              onOrderReturnProcessed(payload);
            } else {
              if (onOrderUpdated && payload.order) {
                onOrderUpdated(payload.order);
              }
              if (onRefreshStore) {
                await onRefreshStore();
              }
            }
          }}
        />
      )}

    </div>
  );
};
