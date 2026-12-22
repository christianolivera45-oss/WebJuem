import React, { useState, useMemo, useCallback } from "react";
import { ShopState, Shipping, ShippingItem, ShippingOrigin, Order } from "../types";
import { normalizeText } from "../utils/shopLogic.tsx";
import {
  Truck,
  Plus,
  Search,
  Trash2,
  Edit2,
  Phone,
  Printer,
  Download,
  X,
  Check,
  FileText,
  Settings,
  Moon,
  ExternalLink,
  ChevronRight,
  AlertCircle,
  HelpCircle,
  Eye
} from "lucide-react";
import {
  ShippingLabelFormat,
  normalizeShippingLabelData,
  generateCode128Svg,
  buildPrintableLabelHtml
} from "../utils/shippingLabelTemplate";

interface DashboardShippingsProps {
  store: ShopState;
  onAddShipping: (newShipping: Shipping) => void;
  onUpdateShipping: (updatedShipping: Shipping) => void;
  onDeleteShipping: (id: string) => void;
  onUpdateOrigins: (origins: ShippingOrigin[]) => void;
}

export const DashboardShippings: React.FC<DashboardShippingsProps> = ({
  store,
  onAddShipping,
  onUpdateShipping,
  onDeleteShipping,
  onUpdateOrigins
}) => {
  // Shippings from store
  const shippings = useMemo(() => store.shippings || [], [store.shippings]);
  const origins = useMemo(() => {
    // Default origins if empty
    const defaultOrigins: ShippingOrigin[] = [
      { id: "Montevideo", name: "JUEM - Montevideo", address: "Coruña 3038 Bis, Montevideo", contact: "098058775 | 096958714" },
      { id: "Pinamar", name: "JUEM - Pinamar", address: "C. 54, 15100 Pinamar, Departamento de Canelones", contact: "098058775 | 096958714" }
    ];
    if (!store.shippingOrigins || store.shippingOrigins.length === 0) return defaultOrigins;
    return store.shippingOrigins;
  }, [store.shippingOrigins]);

  // Form states
  const [editingId, setEditingId] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryHours, setDeliveryHours] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [comments, setComments] = useState("");
  const [branch, setBranch] = useState<"Pinamar" | "Montevideo">("Montevideo");
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [status, setStatus] = useState<"Pendiente" | "Entregado" | "Cancelado">("Pendiente");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [shippingItems, setShippingItems] = useState<ShippingItem[]>([]);

  // Selection state for printing/viewing label
  const [selectedShipping, setSelectedShipping] = useState<Shipping | null>(null);
  const [previewMode, setPreviewMode] = useState<"selected" | "form">("selected");
  const [showPrintPreviewModal, setShowPrintPreviewModal] = useState(false);

  // Label Print Format
  const [printFormat, setPrintFormat] = useState<ShippingLabelFormat>("ticket-a4");

  // Auto-select latest shipment when available so preview is immediately useful
  React.useEffect(() => {
    if (!selectedShipping && shippings.length > 0) {
      setSelectedShipping(shippings[0]);
    }
  }, [shippings, selectedShipping]);

  const findMatchingVariant = useCallback(
    (
      product: { variants?: Array<{ id?: string; sku?: string; size?: string; color?: string }> } | undefined,
      variantId?: string,
      sizeSelected?: string,
      colorSelected?: string
    ) => {
      const variants = product?.variants;
      if (!variants || variants.length === 0) return undefined;
      if (variantId) {
        const byId = variants.find((v) => String(v.id) === String(variantId));
        if (byId) return byId;
      }
      const norm = (val?: string) => (val || "").trim().toLowerCase();
      const s = norm(sizeSelected);
      const c = norm(colorSelected);
      if (s && c) {
        const exact = variants.find((v) => norm(v.size) === s && norm(v.color) === c);
        if (exact) return exact;
      }
      if (c && !s) {
        const byColor = variants.find((v) => norm(v.color) === c);
        if (byColor) return byColor;
      }
      if (s && !c) {
        const bySize = variants.find((v) => norm(v.size) === s);
        if (bySize) return bySize;
      }
      if (c) {
        const byColorFallback = variants.find((v) => norm(v.color) === c);
        if (byColorFallback) return byColorFallback;
      }
      if (s) {
        const bySizeFallback = variants.find((v) => norm(v.size) === s);
        if (bySizeFallback) return bySizeFallback;
      }
      return undefined;
    },
    []
  );

  // Resolve order items with accurate variant SKU lookup from store.products
  const resolveOrderItemsForShipping = useCallback(
    (order: Order | undefined | null): ShippingItem[] => {
      if (!order || !Array.isArray(order.items)) return [];
      const productsList = store.products || [];
      return order.items
        .map((item) => {
          const matchedProd = item.productId
            ? productsList.find((p) => String(p.id) === String(item.productId))
            : productsList.find((p) => p.name.trim().toLowerCase() === (item.productName || "").trim().toLowerCase());
          const matchedVar = findMatchingVariant(matchedProd, item.variantId, item.sizeSelected, item.colorSelected);
          const resolvedSku = (matchedVar?.sku || item.sku || matchedProd?.codigo || "").trim();
          return {
            productId: item.productId ? String(item.productId) : matchedProd ? String(matchedProd.id) : undefined,
            variantId: matchedVar?.id ? String(matchedVar.id) : item.variantId ? String(item.variantId) : undefined,
            sku: resolvedSku || undefined,
            productName: item.productName || matchedProd?.name || "Artículo",
            quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
            sizeSelected: item.sizeSelected || undefined,
            colorSelected: item.colorSelected || undefined
          };
        })
        .filter((it) => it.productName.trim().length > 0);
    },
    [store.products, findMatchingVariant]
  );

  // Enrich any shipping record with items from its linked Order or reconcile mismatched variant SKUs
  const enrichShippingWithOrderItems = useCallback(
    (ship: Shipping): Shipping => {
      const productsList = store.products || [];
      if (Array.isArray(ship.items) && ship.items.length > 0) {
        const normalized = ship.items.map((it) => {
          const matchedProd = it.productId
            ? productsList.find((p) => String(p.id) === String(it.productId))
            : productsList.find((p) => p.name.trim().toLowerCase() === (it.productName || "").trim().toLowerCase());
          const matchedVar = findMatchingVariant(matchedProd, it.variantId, it.sizeSelected, it.colorSelected);
          const resolvedSku = (matchedVar?.sku || it.sku || matchedProd?.codigo || "").trim();
          return {
            ...it,
            productId: it.productId || (matchedProd ? String(matchedProd.id) : undefined),
            variantId: it.variantId || (matchedVar?.id ? String(matchedVar.id) : undefined),
            sku: resolvedSku || it.sku
          };
        });
        return { ...ship, items: normalized };
      }
      if (ship.orderId) {
        const linkedOrder = (store.orders || []).find((o) => String(o.id) === String(ship.orderId));
        if (linkedOrder) {
          return { ...ship, items: resolveOrderItemsForShipping(linkedOrder) };
        }
      }
      return ship;
    },
    [store.orders, store.products, findMatchingVariant, resolveOrderItemsForShipping]
  );

  // Modals
  const [showOriginsModal, setShowOriginsModal] = useState(false);
  const [showSalesModal, setShowSalesModal] = useState(false);

  // Origins Modal Form State
  const [mvdName, setMvdName] = useState("");
  const [mvdAddress, setMvdAddress] = useState("");
  const [mvdContact, setMvdContact] = useState("");
  const [pinName, setPinName] = useState("");
  const [pinAddress, setPinAddress] = useState("");
  const [pinContact, setPinContact] = useState("");

  // Search/Filter Shippings list
  const [searchQuery, setSearchQuery] = useState("");

  // Sales Search in Load Modal
  const [saleSearchQuery, setSaleSearchQuery] = useState("");

  // Auto-generate order code helper
  const handleAutoGenerateCode = () => {
    const nextNum = 1000 + shippings.length + 1;
    setOrderNumber(`PE-${nextNum}`);
  };

  // Initialize auto code if form is blank
  React.useEffect(() => {
    if (!editingId && orderNumber === "") {
      handleAutoGenerateCode();
    }
  }, [editingId, shippings.length]);

  // Handle Edit click
  const startEdit = (ship: Shipping) => {
    const enriched = enrichShippingWithOrderItems(ship);
    setEditingId(enriched.id);
    setOrderNumber(enriched.orderNumber);
    setCustomerName(enriched.customerName);
    setCustomerPhone(enriched.customerPhone || "");
    setDeliveryHours(enriched.deliveryHours || "");
    setDeliveryAddress(enriched.deliveryAddress);
    setComments(enriched.comments || "");
    setBranch(enriched.branch);
    setShippingCost(enriched.shippingCost);
    setStatus(enriched.status);
    setOrderId(enriched.orderId || null);
    setShippingItems(enriched.items || []);
    
    // Auto select to view live edited label
    setSelectedShipping(enriched);
    setPreviewMode("form");
  };

  // Cancel edit
  const cancelEdit = () => {
    setEditingId(null);
    setCustomerName("");
    setCustomerPhone("");
    setDeliveryHours("");
    setDeliveryAddress("");
    setComments("");
    setShippingCost(0);
    setStatus("Pendiente");
    setOrderId(null);
    setShippingItems([]);
    setPreviewMode("selected");
    handleAutoGenerateCode();
  };

  // Handle submit (Create or Save edit)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderNumber.trim() || !customerName.trim() || !deliveryAddress.trim()) {
      alert("Por favor, complete los campos requeridos (*).");
      return;
    }

    const payload = {
      orderNumber,
      customerName,
      customerPhone,
      deliveryHours,
      deliveryAddress,
      comments,
      branch,
      shippingCost,
      status,
      orderId,
      items: shippingItems
    };

    try {
      if (editingId) {
        // Edit flow
        const response = await fetch(`/api/shippings/${editingId}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${localStorage.getItem("apex_admin_token")}`
          },
          body: JSON.stringify(payload)
        });
        const d = await response.json();
        if (response.ok && d.success) {
          const updatedShip: Shipping = {
            ...payload,
            id: editingId,
            createdAt: shippings.find(s => s.id === editingId)?.createdAt || new Date().toISOString()
          };
          onUpdateShipping(updatedShip);
          setSelectedShipping(updatedShip);
          setPreviewMode("selected");
          setEditingId(null);
          // Clear form and auto gen
          setCustomerName("");
          setCustomerPhone("");
          setDeliveryHours("");
          setDeliveryAddress("");
          setComments("");
          setShippingCost(0);
          setStatus("Pendiente");
          setOrderId(null);
          setShippingItems([]);
          handleAutoGenerateCode();
        } else {
          alert(d.message || "Error al actualizar envío");
        }
      } else {
        // Create flow
        const response = await fetch("/api/shippings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${localStorage.getItem("apex_admin_token")}`
          },
          body: JSON.stringify(payload)
        });
        const d = await response.json();
        if (response.ok && d.success) {
          onAddShipping(d.shipping);
          setSelectedShipping(d.shipping);
          setPreviewMode("selected");
          // Clear form and auto gen
          setCustomerName("");
          setCustomerPhone("");
          setDeliveryHours("");
          setDeliveryAddress("");
          setComments("");
          setShippingCost(0);
          setStatus("Pendiente");
          setOrderId(null);
          setShippingItems([]);
          handleAutoGenerateCode();
        } else {
          alert(d.message || "Error al registrar envío");
        }
      }
    } catch (err) {
      console.error(err);
      alert("Error de red");
    }
  };

  // Delete Shipping
  const handleDelete = async (id: string) => {
    if (!confirm("¿Está seguro de eliminar este registro de envío?")) return;
    try {
      const response = await fetch(`/api/shippings/${id}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${localStorage.getItem("apex_admin_token")}`
        }
      });
      const d = await response.json();
      if (response.ok && d.success) {
        onDeleteShipping(id);
        if (selectedShipping?.id === id) {
          setSelectedShipping(null);
        }
      } else {
        alert(d.message || "Error al eliminar envío");
      }
    } catch (err) {
      console.error(err);
      alert("Error de red");
    }
  };

  // Open Origins Modal and populate forms
  const openOriginsModal = () => {
    const mvd = origins.find(o => o.id === "Montevideo") || { name: "", address: "", contact: "" };
    const pin = origins.find(o => o.id === "Pinamar") || { name: "", address: "", contact: "" };
    
    setMvdName(mvd.name);
    setMvdAddress(mvd.address);
    setMvdContact(mvd.contact);
    
    setPinName(pin.name);
    setPinAddress(pin.address);
    setPinContact(pin.contact);
    
    setShowOriginsModal(true);
  };

  // Save Origins to backend
  const handleSaveOrigins = async () => {
    const payload = {
      origins: [
        { id: "Montevideo", name: mvdName, address: mvdAddress, contact: mvdContact },
        { id: "Pinamar", name: pinName, address: pinAddress, contact: pinContact }
      ]
    };
    try {
      const response = await fetch("/api/shipping-origins", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${localStorage.getItem("apex_admin_token")}`
        },
        body: JSON.stringify(payload)
      });
      const d = await response.json();
      if (response.ok && d.success) {
        onUpdateOrigins(payload.origins as ShippingOrigin[]);
        setShowOriginsModal(false);
      } else {
        alert(d.message || "Error al guardar orígenes");
      }
    } catch (err) {
      console.error(err);
      alert("Error de red");
    }
  };

  // Load order data into shipping registration form
  const loadOrderData = (order: Order) => {
    setOrderNumber(order.id.substring(0, 8).toUpperCase());
    setCustomerName(order.customerName);
    setCustomerPhone(order.customerPhone || "");
    
    // Check if there is already an existing shipping record for this order
    const existingShip = shippings.find(s => s.orderId === order.id);
    const resolvedItems = resolveOrderItemsForShipping(order);

    if (existingShip) {
      const enrichedExisting = enrichShippingWithOrderItems(existingShip);
      setDeliveryAddress(existingShip.deliveryAddress || "");
      setDeliveryHours(existingShip.deliveryHours || "");
      setComments(existingShip.comments || "");
      setStatus(existingShip.status || "Pendiente");
      setShippingItems(enrichedExisting.items && enrichedExisting.items.length > 0 ? enrichedExisting.items : resolvedItems);
    } else {
      setDeliveryAddress("");
      setDeliveryHours("");
      setComments(`Venta Canal: ${order.canal || "Web"}. Metodo Pago: ${order.paymentMethod || "Web"}${order.notes ? ` - Notas: ${order.notes}` : ""}`);
      setStatus("Pendiente");
      setShippingItems(resolvedItems);
    }
    
    setBranch(order.depositoOrigen === "Montevideo" ? "Montevideo" : "Pinamar");
    setShippingCost(order.shippingCost || 0);
    setOrderId(order.id);
    setPreviewMode("form");
    setShowSalesModal(false);
  };

  // Helper to format WhatsApp link with prefilled shipping notification message
  const getWhatsAppLink = (ship: Shipping) => {
    let phone = ship.customerPhone || "";
    phone = phone.replace(/[^0-9]/g, "");
    
    // If phone starts with 0, remove 0 and prefix with Uruguayan country code 598
    if (phone.startsWith("0")) {
      phone = "598" + phone.substring(1);
    } else if (phone.startsWith("9") && phone.length === 8) {
      phone = "598" + phone;
    } else if (!phone.startsWith("598") && phone.length > 0) {
      phone = "598" + phone;
    }

    const message = `¡Hola ${ship.customerName}! 🌸 Nos comunicamos de JUEM Tienda para avisarte que tu pedido N° ${ship.orderNumber} ya está registrado para reparto. 📦🚀\n\n` +
      `📍 Dirección de entrega: ${ship.deliveryAddress}\n` +
      (ship.deliveryHours ? `🕒 Horario coordinado: ${ship.deliveryHours}\n` : "") +
      `💳 Costo de envío: $${ship.shippingCost}\n\n` +
      `¡Muchas gracias por confiar en nosotros! Si tienes alguna duda, escríbenos por aquí. ✨`;

    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  // Calculations for Metrics widgets
  const metrics = useMemo(() => {
    const totalEarning = shippings
      .filter(s => s.status === "Entregado")
      .reduce((sum, s) => sum + s.shippingCost, 0);

    const mvdEarning = shippings
      .filter(s => s.branch === "Montevideo" && s.status === "Entregado")
      .reduce((sum, s) => sum + s.shippingCost, 0);

    const pinEarning = shippings
      .filter(s => s.branch === "Pinamar" && s.status === "Entregado")
      .reduce((sum, s) => sum + s.shippingCost, 0);

    return {
      totalEarning,
      mvdEarning,
      pinEarning
    };
  }, [shippings]);

  // Filtered Shippings
  const filteredShippings = useMemo(() => {
    if (!searchQuery.trim()) return shippings;
    const normQ = normalizeText(searchQuery);
    const collapsedQ = normQ.replace(/\s+/g, "");

    return shippings.filter(s => {
      const orderNumNorm = normalizeText(s.orderNumber || "");
      const custNameNorm = normalizeText(s.customerName || "");
      const custPhoneNorm = normalizeText(s.customerPhone || "");
      const addressNorm = normalizeText(s.deliveryAddress || "");

      return orderNumNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && orderNumNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        custNameNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && custNameNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        custPhoneNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && custPhoneNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        addressNorm.includes(normQ);
    });
  }, [shippings, searchQuery]);

  // Filtered Orders for search sales modal
  const filteredOrders = useMemo(() => {
    const ordersList = store.orders || [];
    if (!saleSearchQuery.trim()) return ordersList;
    const normQ = normalizeText(saleSearchQuery);
    const collapsedQ = normQ.replace(/\s+/g, "");

    return ordersList.filter(o => {
      const orderIdNorm = normalizeText(o.id || "");
      const nameNorm = normalizeText(o.customerName || "");
      const phoneNorm = normalizeText(o.customerPhone || "");
      const emailNorm = normalizeText(o.customerEmail || "");

      return orderIdNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && orderIdNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        nameNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && nameNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        phoneNorm.includes(normQ) ||
        (collapsedQ.length >= 2 && phoneNorm.replace(/\s+/g, "").includes(collapsedQ)) ||
        emailNorm.includes(normQ);
    });
  }, [store.orders, saleSearchQuery]);

  // Get active origin details for the preview label (Always display both branches as per user's request)
  const mvdOrigin = useMemo(() => {
    return origins.find(o => o.id === "Montevideo") || {
      id: "Montevideo",
      name: "JUEM - Montevideo",
      address: "Coruña 3038 Bis, Montevideo",
      contact: "098058775 | 096958714"
    };
  }, [origins]);

  const pinOrigin = useMemo(() => {
    return origins.find(o => o.id === "Pinamar") || {
      id: "Pinamar",
      name: "JUEM - Pinamar",
      address: "C. 54, 15100 Pinamar, Departamento de Canelones",
      contact: "098058775 | 096958714"
    };
  }, [origins]);

  const previewShipping = useMemo<Shipping | null>(() => {
    if (previewMode === "form") {
      const existingCreatedAt = editingId
        ? shippings.find((s) => s.id === editingId)?.createdAt
        : undefined;
      return {
        id: editingId || orderId || "BORRADOR",
        orderNumber: orderNumber.trim() || "BORRADOR",
        customerName: customerName.trim() || "Destinatario",
        customerPhone: customerPhone.trim(),
        deliveryHours: deliveryHours.trim(),
        deliveryAddress: deliveryAddress.trim() || "Dirección pendiente",
        comments: comments.trim(),
        branch,
        shippingCost,
        status,
        createdAt: existingCreatedAt || new Date().toISOString(),
        orderId,
        items: shippingItems
      };
    }
    if (!selectedShipping) return null;
    return enrichShippingWithOrderItems(selectedShipping);
  }, [
    previewMode,
    editingId,
    shippings,
    orderId,
    orderNumber,
    customerName,
    customerPhone,
    deliveryHours,
    deliveryAddress,
    comments,
    branch,
    shippingCost,
    status,
    shippingItems,
    selectedShipping,
    enrichShippingWithOrderItems
  ]);

  const labelData = useMemo(() => {
    if (!previewShipping) return null;
    return normalizeShippingLabelData(previewShipping, mvdOrigin, pinOrigin);
  }, [previewShipping, mvdOrigin, pinOrigin]);

  const labelBarcodeSvg = useMemo(() => {
    if (!labelData) return "";
    return generateCode128Svg(labelData.barcodeValue, 32);
  }, [labelData]);

  const printLogoAbsoluteUrl = useMemo(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}/juem-logo-print.png`;
    }
    return "/juem-logo-print.png";
  }, []);

  // Function to isolatedly trigger printable version of the label
  const handlePrintLabel = (targetShipping?: Shipping) => {
    const shipToPrint = targetShipping ? enrichShippingWithOrderItems(targetShipping) : previewShipping;
    if (!shipToPrint) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Por favor habilite las ventanas emergentes en su navegador.");
      return;
    }

    const htmlContent = buildPrintableLabelHtml({
      shipping: shipToPrint,
      mvdOrigin,
      pinOrigin,
      printFormat,
      logoUrl: printLogoAbsoluteUrl,
      mode: "print"
    });

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleDownloadPDF = (targetShipping?: Shipping) => {
    const shipToDownload = targetShipping ? enrichShippingWithOrderItems(targetShipping) : previewShipping;
    if (!shipToDownload) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Por favor habilite las ventanas emergentes en su navegador.");
      return;
    }

    const htmlContent = buildPrintableLabelHtml({
      shipping: shipToDownload,
      mvdOrigin,
      pinOrigin,
      printFormat,
      logoUrl: printLogoAbsoluteUrl,
      mode: "pdf"
    });

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  return (
    <div id="shippings-panel-root" className="space-y-6">
      {/* HEADER CONTROLS */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-zinc-950 p-5 rounded-2xl border border-zinc-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Truck className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-zinc-100">Planificación y Etiquetas de Envío</h2>
          </div>
          <p className="text-xs text-zinc-400">
            Registro de envíos logísticos para reparto. Busque ventas directamente para precompletar la etiqueta térmica de entrega.
          </p>
        </div>
      </div>

      {/* METRICS (3 CARDS) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* TOTAL DELIVERY REVENUE */}
        <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-850 shadow-md flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Ganancia Envíos Global</div>
            <div className="text-xl font-black text-indigo-400 font-mono">
              $ {metrics.totalEarning.toLocaleString("es-UY", { minimumFractionDigits: 1 })}
            </div>
            <p className="text-[10px] text-zinc-500">Acumulado neto por servicios logísticos activos</p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400">
            <Truck className="h-5 w-5" />
          </div>
        </div>

        {/* MONTEVIDEO */}
        <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-850 shadow-md flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Sucursal Montevideo</div>
            <div className="text-xl font-black text-emerald-400 font-mono">
              $ {metrics.mvdEarning.toLocaleString("es-UY", { minimumFractionDigits: 1 })}
            </div>
            <p className="text-[10px] text-zinc-500">Retornos de reparto propios en depósito Montevideo</p>
          </div>
          <div className="h-6 w-6 rounded-full bg-emerald-500 flex items-center justify-center text-zinc-950 text-[10px] font-bold">
            Mvd
          </div>
        </div>

        {/* PINAMAR */}
        <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-850 shadow-md flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Sucursal Pinamar</div>
            <div className="text-xl font-black text-amber-400 font-mono">
              $ {metrics.pinEarning.toLocaleString("es-UY", { minimumFractionDigits: 1 })}
            </div>
            <p className="text-[10px] text-zinc-500">Retornos logísticos e intermediarios de Pinamar</p>
          </div>
          <div className="h-6 w-6 rounded-full bg-amber-500 flex items-center justify-center text-zinc-950 text-[10px] font-bold">
            Pin
          </div>
        </div>
      </div>

      {/* TWO PANEL WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL: REGISTER / EDIT FORM */}
        <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-850 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
            <div>
              <h3 className="font-bold text-sm text-zinc-200">
                {editingId ? "✏️ EDITAR ENVÍO REGISTRADO" : "📦 REGISTRAR NUEVO ENVÍO"}
              </h3>
              <p className="text-[10px] text-zinc-400">
                {editingId ? "Actualice la información del paquete en reparto" : "Ingrese las coordenadas de reparto o cargue una venta directamente"}
              </p>
            </div>
            
            {!editingId && (
              <button
                type="button"
                onClick={() => setShowSalesModal(true)}
                className="flex items-center gap-1.5 bg-emerald-650/10 hover:bg-emerald-650/20 border border-emerald-600/30 text-emerald-400 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                <Truck className="h-3.5 w-3.5" />
                <span>Cargar Datos desde Ventas</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* N° PEDIDO */}
            <div className="space-y-1">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                N° Pedido (Autogenerado) *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500"
                  required
                />
                {!editingId && (
                  <button
                    type="button"
                    onClick={handleAutoGenerateCode}
                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs px-2 rounded-lg border border-zinc-750 font-semibold"
                  >
                    Auto
                  </button>
                )}
              </div>
            </div>

            {/* NOMBRE CLIENTE */}
            <div className="space-y-1">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Nombre del Cliente *
              </label>
              <input
                type="text"
                placeholder="Ej: Jaqueline"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            {/* TELEFONO */}
            <div className="space-y-1">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Teléfono de Contacto
              </label>
              <input
                type="text"
                placeholder="Ej: 96852242"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* HORARIO ENTREGA */}
            <div className="space-y-1">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Horario de Entrega / Delivery
              </label>
              <input
                type="text"
                placeholder="Ej: Despues de las 17:00hs"
                value={deliveryHours}
                onChange={(e) => setDeliveryHours(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* DIRECCION ENTREGA */}
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Dirección de Entrega *
              </label>
              <input
                type="text"
                placeholder="Ej: Luis Batlle Berres 4284"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            {/* COMENTARIOS */}
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Comentarios / Notas Especiales
              </label>
              <textarea
                placeholder="Ej: No tiene timbre. Llamar al llegar antes de subir."
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                rows={2}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            {/* PRODUCTOS DE LA VENTA (TALÓN INFERIOR DE ETIQUETA) */}
            {shippingItems.length > 0 && (
              <div className="sm:col-span-2 bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 block">
                      Productos de la venta (Talón inferior de etiqueta)
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      Se imprimirán debajo de la línea de corte con SKU, nombre y cantidad
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShippingItems([])}
                    className="text-[10px] font-semibold text-zinc-400 hover:text-rose-400 px-2 py-1 rounded bg-zinc-950 border border-zinc-800 cursor-pointer shrink-0"
                  >
                    Quitar todos
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="text-[9px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
                        <th className="py-1 pr-2">SKU</th>
                        <th className="py-1 pr-2">Producto</th>
                        <th className="py-1 pr-2 text-right">Cant.</th>
                        <th className="py-1 text-right w-7"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {shippingItems.map((item, idx) => (
                        <tr key={`${item.productId || "item"}-${item.variantId || idx}`}>
                          <td className="py-1.5 pr-2 font-mono font-bold text-indigo-300 whitespace-nowrap">
                            {item.sku || "-"}
                          </td>
                          <td className="py-1.5 pr-2 text-zinc-200">
                            <span className="font-semibold">{item.productName}</span>
                            {(item.sizeSelected || item.colorSelected) && (
                              <span className="text-[10px] text-zinc-400 ml-1">
                                ({[item.sizeSelected, item.colorSelected].filter(Boolean).join(" / ")})
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 pr-2 text-right whitespace-nowrap">
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) => {
                                const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                                setShippingItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, quantity: val } : it))
                                );
                              }}
                              className="w-12 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-right text-zinc-100 font-mono text-[11px]"
                            />
                          </td>
                          <td className="py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => setShippingItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-zinc-500 hover:text-rose-400 p-0.5 cursor-pointer"
                              title="Quitar artículo"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUCURSAL */}
            <div className="space-y-1">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Sucursal de Origen *
              </label>
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value as any)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="Montevideo">Montevideo (Mvd)</option>
                <option value="Pinamar">Pinamar (Pin)</option>
              </select>
            </div>

            {/* COSTO ENVIO */}
            <div className="space-y-1">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Costo Envío Ganado ($) *
              </label>
              <input
                type="number"
                value={shippingCost}
                onChange={(e) => setShippingCost(Number(e.target.value))}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500 font-mono"
                required
                min={0}
              />
            </div>

            {/* ESTADO */}
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                Estado *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-lg px-3 py-2 w-full focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="Pendiente">Pendiente</option>
                <option value="Entregado">Entregado</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>

            {/* ACTIONS */}
            <div className="sm:col-span-2 pt-3 flex gap-2">
              <button
                type="submit"
                className="flex-grow bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 px-4 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>{editingId ? "Guardar Cambios de Envío" : "Registrar Envío en Sistema"}</span>
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="bg-zinc-800 hover:bg-zinc-750 text-zinc-300 font-bold text-xs py-2.5 px-4 rounded-lg border border-zinc-700 transition-all cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </div>

        {/* RIGHT PANEL: PRINT / TICKET PREVIEW */}
        <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-850 lg:col-span-5 space-y-4">
          <div className="flex flex-col gap-2 pb-3 border-b border-zinc-900">
            <div className="flex items-center justify-between w-full">
              <span className="text-[11px] uppercase tracking-wider font-extrabold text-zinc-400 block">
                VISTA PREVIA DE ETIQUETA
              </span>
              <button
                type="button"
                onClick={openOriginsModal}
                className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-amber-400 px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
              >
                <Settings className="h-3 w-3" />
                <span>REMITENTES</span>
              </button>
            </div>

            {/* Format selection */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px]">
              <span className="text-[10px] font-semibold text-zinc-400">
                Papel blanco B&amp;N
              </span>
              <div className="flex bg-zinc-900 rounded border border-zinc-800 p-0.5 overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setPrintFormat("compacto")}
                  className={`px-2 py-1 text-[9px] font-bold rounded whitespace-nowrap cursor-pointer ${
                    printFormat === "compacto" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Termo/Ticket
                </button>
                <button
                  type="button"
                  onClick={() => setPrintFormat("ticket-a4")}
                  className={`px-2 py-1 text-[9px] font-bold rounded whitespace-nowrap cursor-pointer ${
                    printFormat === "ticket-a4" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Ticket en A4
                </button>
                <button
                  type="button"
                  onClick={() => setPrintFormat("media-hoja")}
                  className={`px-2 py-1 text-[9px] font-bold rounded whitespace-nowrap cursor-pointer ${
                    printFormat === "media-hoja" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Media Hoja A4
                </button>
                <button
                  type="button"
                  onClick={() => setPrintFormat("completa")}
                  className={`px-2 py-1 text-[9px] font-bold rounded whitespace-nowrap cursor-pointer ${
                    printFormat === "completa" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Pág. Completa A4
                </button>
              </div>
            </div>
          </div>

          {/* Ticket preview card itself */}
          {!previewShipping || !labelData ? (
            <div className="bg-zinc-900/40 border border-dashed border-zinc-800 rounded-xl p-10 text-center text-zinc-500 flex flex-col items-center justify-center space-y-3 min-h-[350px]">
              <Truck className="h-10 w-10 text-zinc-700" />
              <p className="text-xs max-w-xs leading-relaxed">
                Seleccione un envío del registro para cargar la etiqueta de despacho
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Crisp white-paper B&W logistics label preview */}
              <div
                id="thermal-label-card-container"
                className="bg-white text-black border-[1.5px] border-black p-4 shadow-sm select-none font-sans tabular-nums space-y-3"
                style={{ fontFamily: "'Inter', system-ui, -apple-system, 'Segoe UI', Arial, Helvetica, sans-serif" }}
              >
                {/* A. ENCABEZADO */}
                <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-black pb-2.5">
                  <div className="flex items-center shrink-0">
                    <img
                      src="/juem-logo-print.png"
                      alt="JUEM"
                      className="h-11 w-auto max-w-[110px] object-contain bg-white"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="text-right flex flex-col items-end gap-1">
                    <div className="text-[13px] font-extrabold tracking-wide leading-tight text-black uppercase">
                      TICKET DE DESPACHO
                    </div>
                    <div className="inline-block border border-black px-2 py-0.5 text-[9px] font-extrabold tracking-widest uppercase text-black bg-white">
                      ETIQUETA DE ENVÍO
                    </div>
                  </div>
                </div>

                {/* B. REMITENTE */}
                <div className="border-b border-zinc-300 pb-2.5">
                  <div className="text-[9px] font-extrabold uppercase tracking-widest text-black mb-1.5">
                    Remitente
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:border-r sm:border-zinc-300 sm:pr-2.5">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="text-[10.5px] font-extrabold text-black">{labelData.mvdOrigin.name}</span>
                        {labelData.branch === "Montevideo" && (
                          <span className="text-[7.5px] font-extrabold uppercase tracking-wider border border-black px-1 py-0.25 leading-none">
                            Origen
                          </span>
                        )}
                      </div>
                      {labelData.mvdOrigin.address && (
                        <div className="text-[9.5px] leading-snug text-zinc-900">{labelData.mvdOrigin.address}</div>
                      )}
                      {labelData.mvdOrigin.contact && (
                        <div className="text-[9.5px] leading-snug text-zinc-900">Tel: {labelData.mvdOrigin.contact}</div>
                      )}
                    </div>
                    <div className="border-t border-zinc-200 pt-2 sm:border-t-0 sm:pt-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="text-[10.5px] font-extrabold text-black">{labelData.pinOrigin.name}</span>
                        {labelData.branch === "Pinamar" && (
                          <span className="text-[7.5px] font-extrabold uppercase tracking-wider border border-black px-1 py-0.25 leading-none">
                            Origen
                          </span>
                        )}
                      </div>
                      {labelData.pinOrigin.address && (
                        <div className="text-[9.5px] leading-snug text-zinc-900">{labelData.pinOrigin.address}</div>
                      )}
                      {labelData.pinOrigin.contact && (
                        <div className="text-[9.5px] leading-snug text-zinc-900">Tel: {labelData.pinOrigin.contact}</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* C. DESTINATARIO - ENTREGA (PRIMARY VISUAL FOCUS) */}
                <div className="border-2 border-black p-3 bg-white">
                  <div className="border-b border-black pb-1 mb-2">
                    <span className="text-[9.5px] font-extrabold uppercase tracking-widest text-black">
                      Destinatario — Entrega
                    </span>
                  </div>
                  <div className="text-[17px] font-extrabold leading-tight text-black mb-1.5 break-words">
                    {labelData.customerName}
                  </div>
                  <div className="text-[14px] font-extrabold leading-snug text-black mb-2 break-words">
                    {labelData.address.fullFormatted}
                  </div>
                  {(labelData.address.doorNumber || labelData.address.apartment) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 border-y border-zinc-300 py-1.5 mb-2 text-[10.5px]">
                      {labelData.address.streetLine && (
                        <div>
                          <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-700 mr-1">Dirección:</span>
                          <span className="font-extrabold text-black">{labelData.address.streetLine}</span>
                        </div>
                      )}
                      {labelData.address.doorNumber && (
                        <div>
                          <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-700 mr-1">N° Puerta:</span>
                          <span className="font-extrabold text-black">{labelData.address.doorNumber}</span>
                        </div>
                      )}
                      {labelData.address.apartment && (
                        <div>
                          <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-700 mr-1">Apto:</span>
                          <span className="font-extrabold text-black">{labelData.address.apartment}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {(labelData.customerPhone || labelData.deliveryHours) && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      {labelData.customerPhone && (
                        <div className="text-[12px] font-extrabold text-black">
                          Tel: {labelData.customerPhone}
                        </div>
                      )}
                      {labelData.deliveryHours && (
                        <div className="text-[10.5px] font-semibold text-zinc-900">
                          Horario: {labelData.deliveryHours}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* D. NOTAS / COMENTARIOS */}
                {labelData.notes.hasAny && (
                  <div className="border-t border-zinc-300 pt-2.5">
                    <div className="text-[9px] font-extrabold uppercase tracking-widest text-black mb-1.5">
                      Notas / Comentarios
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[10px] leading-snug">
                      {labelData.notes.salesChannel && (
                        <div>
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-zinc-700 mr-1">Canal de venta:</span>
                          <span className="font-medium text-black">{labelData.notes.salesChannel}</span>
                        </div>
                      )}
                      {labelData.notes.paymentMethod && (
                        <div>
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-zinc-700 mr-1">Método de pago:</span>
                          <span className="font-medium text-black">{labelData.notes.paymentMethod}</span>
                        </div>
                      )}
                      {labelData.notes.agencyOrMode && (
                        <div className="sm:col-span-2">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-zinc-700 mr-1">Agencia / Envío:</span>
                          <span className="font-medium text-black">{labelData.notes.agencyOrMode}</span>
                        </div>
                      )}
                      {labelData.notes.deliveryAddressNote && (
                        <div className="sm:col-span-2">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-zinc-700 mr-1">Dirección de entrega:</span>
                          <span className="font-medium text-black">{labelData.notes.deliveryAddressNote}</span>
                        </div>
                      )}
                      {labelData.notes.neighborhoodAndCity && (
                        <div className="sm:col-span-2">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-zinc-700 mr-1">Barrio y localidad:</span>
                          <span className="font-medium text-black">{labelData.notes.neighborhoodAndCity}</span>
                        </div>
                      )}
                      {labelData.notes.additionalInfo && (
                        <div className="sm:col-span-2">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-zinc-700 mr-1">Información adicional:</span>
                          <span className="font-medium text-black">{labelData.notes.additionalInfo}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* E. INFORMACIÓN DEL PEDIDO */}
                <div className="border-t-[1.5px] border-black pt-2.5 flex items-end justify-between gap-3">
                  <div className="space-y-0.5 text-[10px] leading-snug text-black">
                    <div>
                      <strong className="font-extrabold">Pedido:</strong> {labelData.orderNumber}
                    </div>
                    {labelData.formattedDate && (
                      <div>
                        <strong className="font-extrabold">Fecha:</strong> {labelData.formattedDate}
                      </div>
                    )}
                    <div>
                      <strong className="font-extrabold">Origen:</strong> {labelData.branch}
                    </div>
                  </div>

                  <div className="flex flex-col items-end w-[135px] shrink-0">
                    <div
                      className="w-full bg-white"
                      dangerouslySetInnerHTML={{ __html: labelBarcodeSvg }}
                    />
                    <div className="w-full text-center text-[8.5px] font-bold tracking-[0.14em] text-black mt-0.5">
                      {labelData.barcodeValue}
                      {labelData.shortId && labelData.shortId !== labelData.barcodeValue ? ` · ${labelData.shortId}` : ""}
                    </div>
                  </div>
                </div>

                {/* F. TALÓN INFERIOR CON LÍNEA DE CORTE Y DETALLE DE PRODUCTOS */}
                {labelData.items.length > 0 && (
                  <div className="pt-1.5">
                    <div className="relative border-t-[1.5px] border-dashed border-black mt-1 pt-2.5 text-center">
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-white px-2 text-[7.5px] font-extrabold uppercase tracking-[0.14em] text-black whitespace-nowrap">
                        ✂ CORTAR · TALÓN DE ARMADO
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="text-[9px] font-extrabold uppercase tracking-widest text-black">
                        Productos del Pedido
                      </span>
                      <span className="text-[9px] font-extrabold text-black">
                        {labelData.totalUnits} {labelData.totalUnits === 1 ? "unidad" : "unidades"}
                      </span>
                    </div>
                    <table className="w-full border-collapse text-[9.5px] leading-tight text-black">
                      <thead>
                        <tr className="border-b border-black text-[7.5px] font-extrabold uppercase tracking-wider text-zinc-800">
                          <th className="text-left pb-1 pr-2">SKU</th>
                          <th className="text-left pb-1 pr-2">Producto</th>
                          <th className="text-right pb-1 whitespace-nowrap">Cant.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200">
                        {labelData.items.map((item, idx) => (
                          <tr key={`${item.sku}-${idx}`}>
                            <td className="py-1 pr-2 font-mono font-extrabold whitespace-nowrap align-top">
                              {item.sku}
                            </td>
                            <td className="py-1 pr-2 font-semibold align-top break-words">
                              <div>{item.productName}</div>
                              {item.variantLabel && (
                                <div className="text-[8px] font-medium text-zinc-700">{item.variantLabel}</div>
                              )}
                            </td>
                            <td className="py-1 text-right font-extrabold whitespace-nowrap align-top">
                              x{item.quantity}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Split Print/Download/Preview Buttons */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintLabel()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Enviar directamente a la impresora"
                >
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPDF()}
                  className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Generar y descargar archivo PDF"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintPreviewModal(true)}
                  className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-xs py-2.5 px-3 rounded-xl border border-zinc-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Ver vista previa exacta de impresión"
                >
                  <Eye className="h-4 w-4 shrink-0" />
                  <span>Vista Hoja</span>
                </button>
              </div>

              {/* WhatsApp Notification Button */}
              {previewShipping.customerPhone ? (
                <a
                  href={getWhatsAppLink(previewShipping)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-center hover:scale-[1.01] active:scale-[0.99] shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                >
                  <Phone className="h-4 w-4" />
                  <span>Notificar Envío por WhatsApp</span>
                </a>
              ) : (
                <div className="w-full bg-zinc-900 border border-zinc-800 text-zinc-500 font-medium text-xs py-2.5 px-4 rounded-xl text-center flex items-center justify-center gap-2">
                  <Phone className="h-4 w-4 opacity-50" />
                  <span>Sin Teléfono para Notificación</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM SECTION: GENERAL TABLE REGISTER */}
      <div className="bg-zinc-950 border border-zinc-850 rounded-xl overflow-hidden shadow-lg">
        {/* Table Header */}
        <div className="p-4 bg-zinc-900 border-b border-zinc-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-indigo-400" />
            <h3 className="font-bold text-sm text-zinc-200">PLANILLA Y REGISTRO GENERAL DE ENVÍOS</h3>
          </div>

          {/* Search bar */}
          <div className="relative w-full md:w-80">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar cliente, dirección o pedido..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-zinc-950 border border-zinc-800 text-zinc-300 placeholder-zinc-500 text-[11px] rounded-lg px-3 py-1.5 pl-8 focus:outline-none focus:border-indigo-500 w-full"
            />
          </div>
        </div>

        {/* Table body */}
        {filteredShippings.length === 0 ? (
          <div className="p-12 text-center text-zinc-500 space-y-2">
            <FileText className="h-8 w-8 text-zinc-700 mx-auto" />
            <h4 className="font-bold text-zinc-400 text-xs">Sin registros de envíos</h4>
            <p className="text-[10px] text-zinc-500">
              No hay envíos guardados que coincidan con los criterios de búsqueda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-950 text-zinc-400 border-b border-zinc-850 font-semibold tracking-wider text-[10px]">
                  <th className="p-3">N° Pedido</th>
                  <th className="p-3">Cliente</th>
                  <th className="p-3">Teléfono</th>
                  <th className="p-3">Dirección de Entrega</th>
                  <th className="p-3">Horario Delivery</th>
                  <th className="p-3">Sucursal</th>
                  <th className="p-3 text-right">Costo Envío</th>
                  <th className="p-3 text-center">Estado</th>
                  <th className="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {filteredShippings.map((ship) => (
                  <tr 
                    key={ship.id} 
                    className={`hover:bg-zinc-900/30 transition-colors cursor-pointer ${
                      previewMode === "selected" && selectedShipping?.id === ship.id ? "bg-indigo-600/5 border-l-2 border-indigo-500" : ""
                    }`}
                    onClick={() => {
                      setSelectedShipping(ship);
                      setPreviewMode("selected");
                    }}
                  >
                    {/* Order code */}
                    <td className="p-3 text-zinc-300 font-mono font-bold whitespace-nowrap">
                      {ship.orderNumber}
                    </td>

                    {/* Customer */}
                    <td className="p-3 font-semibold text-zinc-200 whitespace-nowrap">
                      {ship.customerName}
                    </td>

                    {/* Phone */}
                    <td className="p-3 text-zinc-400 whitespace-nowrap">
                      {ship.customerPhone || <span className="text-zinc-600">-</span>}
                    </td>

                    {/* Delivery address */}
                    <td className="p-3 text-zinc-300 max-w-xs truncate" title={ship.deliveryAddress}>
                      {ship.deliveryAddress}
                    </td>

                    {/* Delivery hours */}
                    <td className="p-3 text-zinc-400 max-w-xs truncate">
                      {ship.deliveryHours || <span className="text-zinc-600">-</span>}
                    </td>

                    {/* Branch */}
                    <td className="p-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 text-[9px] font-extrabold px-2 py-0.5 rounded ${
                        ship.branch === "Montevideo" 
                          ? "bg-sky-500/15 text-sky-400" 
                          : "bg-emerald-500/15 text-emerald-400"
                      }`}>
                        📍 {ship.branch === "Montevideo" ? "Mvd" : "Pin"}
                      </span>
                    </td>

                    {/* Logistics Fee */}
                    <td className="p-3 text-right font-mono text-zinc-100 whitespace-nowrap font-bold">
                      $ {ship.shippingCost.toLocaleString("es-UY")}
                    </td>

                    {/* Status */}
                    <td className="p-3 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 text-[9px] font-black px-2.5 py-1 rounded-full ${
                        ship.status === "Entregado"
                          ? "bg-emerald-550/15 text-emerald-400"
                          : ship.status === "Cancelado"
                          ? "bg-rose-500/15 text-rose-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}>
                        {ship.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="p-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        {/* Whatsapp/Call */}
                        {ship.customerPhone && (
                          <a
                            href={getWhatsAppLink(ship)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-emerald-400 transition-colors inline-block"
                            title="Notificar Envío por WhatsApp"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}

                        {/* Print label */}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedShipping(ship);
                            setPreviewMode("selected");
                            handlePrintLabel(ship);
                          }}
                          className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-indigo-400 transition-colors cursor-pointer"
                          title="Imprimir Etiqueta"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => startEdit(ship)}
                          className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-yellow-400 transition-colors"
                          title="Editar Envío"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDelete(ship.id)}
                          className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-rose-500 transition-colors"
                          title="Eliminar Envío"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ORIGINS / SENDER EDIT MODAL */}
      {showOriginsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
              <h3 className="font-bold text-zinc-200 text-sm uppercase tracking-wider">EDITAR ORÍGENES / REMITENTES</h3>
              <button 
                type="button"
                onClick={() => setShowOriginsModal(false)}
                className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* MONTEVIDEO */}
              <div className="space-y-3 p-3 bg-zinc-900/50 rounded-xl border border-zinc-850">
                <span className="text-[10px] font-black tracking-widest text-sky-400 block uppercase">
                  MONTEVIDEO (MVD)
                </span>
                <div className="space-y-2">
                  <div>
                    <label className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Nombre</label>
                    <input 
                      type="text" 
                      value={mvdName}
                      onChange={(e) => setMvdName(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded px-2.5 py-1.5 w-full focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Dirección</label>
                    <input 
                      type="text" 
                      value={mvdAddress}
                      onChange={(e) => setMvdAddress(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded px-2.5 py-1.5 w-full focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Contacto</label>
                    <input 
                      type="text" 
                      value={mvdContact}
                      onChange={(e) => setMvdContact(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded px-2.5 py-1.5 w-full focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* PINAMAR */}
              <div className="space-y-3 p-3 bg-zinc-900/50 rounded-xl border border-zinc-850">
                <span className="text-[10px] font-black tracking-widest text-emerald-400 block uppercase">
                  PINAMAR (PIN)
                </span>
                <div className="space-y-2">
                  <div>
                    <label className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Nombre</label>
                    <input 
                      type="text" 
                      value={pinName}
                      onChange={(e) => setPinName(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded px-2.5 py-1.5 w-full focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Dirección</label>
                    <input 
                      type="text" 
                      value={pinAddress}
                      onChange={(e) => setPinAddress(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded px-2.5 py-1.5 w-full focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Contacto</label>
                    <input 
                      type="text" 
                      value={pinContact}
                      onChange={(e) => setPinContact(e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs rounded px-2.5 py-1.5 w-full focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-3">
              <button
                type="button"
                onClick={handleSaveOrigins}
                className="flex-grow bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-xs py-2 px-4 rounded-lg cursor-pointer"
              >
                Guardar Orígenes
              </button>
              <button
                type="button"
                onClick={() => setShowOriginsModal(false)}
                className="bg-zinc-800 hover:bg-zinc-750 text-zinc-400 font-bold text-xs py-2 px-4 rounded-lg border border-zinc-700 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SEARCH SALES MODAL */}
      {showSalesModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 w-full max-w-2xl space-y-4 max-h-[85vh] flex flex-col min-h-[450px]">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-3 shrink-0">
              <div>
                <h3 className="font-bold text-zinc-200 text-sm uppercase tracking-wider">CARGAR DESDE PEDIDOS / VENTAS</h3>
                <p className="text-[10px] text-zinc-500">Seleccione un pedido para precompletar la ficha de despacho</p>
              </div>
              <button 
                type="button"
                onClick={() => setShowSalesModal(false)}
                className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative shrink-0">
              <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Buscar por cliente, mail, telefono o id de pedido..."
                value={saleSearchQuery}
                onChange={(e) => setSaleSearchQuery(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-300 placeholder-zinc-500 text-xs rounded-lg px-4 py-2.5 pl-10 focus:outline-none focus:border-indigo-500 w-full"
              />
            </div>

            {/* Scrollable list of orders */}
            <div className="flex-grow overflow-y-auto divide-y divide-zinc-900 min-h-0">
              {filteredOrders.length === 0 ? (
                <div className="p-12 text-center text-zinc-500 space-y-2">
                  <FileText className="h-8 w-8 text-zinc-700 mx-auto" />
                  <p className="text-xs">No se encontraron pedidos coincidentes en el sistema.</p>
                </div>
              ) : (
                filteredOrders.map((order) => (
                  <div 
                    key={order.id}
                    onClick={() => loadOrderData(order)}
                    className="p-3.5 hover:bg-zinc-900/50 cursor-pointer flex items-center justify-between transition-colors rounded-xl"
                  >
                    <div className="space-y-1 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-indigo-400 text-xs">
                          #{order.id.substring(0, 8).toUpperCase()}
                        </span>
                        <span className={`inline-flex text-[9px] px-2 py-0.5 rounded font-black ${
                          order.status === "pago_aprobado" 
                            ? "bg-emerald-500/10 text-emerald-400" 
                            : "bg-amber-500/10 text-amber-400"
                        }`}>
                          {order.status === "pago_aprobado" ? "Pago Aprobado" : order.status}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-200 font-bold">{order.customerName}</div>
                      <div className="text-[10px] text-zinc-500 flex flex-wrap gap-x-3">
                        {order.customerPhone && <span>📞 {order.customerPhone}</span>}
                        {order.customerEmail && <span>✉️ {order.customerEmail}</span>}
                        {order.createdAt && (
                          <span>📅 {order.createdAt.substring(0, 10).split("-").reverse().join("/")}</span>
                        )}
                      </div>
                    </div>

                    <div className="text-right whitespace-nowrap">
                      <span className="block text-xs font-black text-zinc-100 font-mono">
                        $ {order.total.toLocaleString("es-UY")} UYU
                      </span>
                      <span className="text-[9px] text-zinc-500 block">
                        Cost Env: $ {order.shippingCost || 0}
                      </span>
                      <div className="inline-flex items-center gap-0.5 text-[9px] text-emerald-400 font-extrabold mt-1">
                        Cargar <ChevronRight className="h-3 w-3" />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRINT SHEET PREVIEW MODAL */}
      {showPrintPreviewModal && previewShipping && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 w-full max-w-4xl max-h-[92vh] flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 pb-3 shrink-0">
              <div>
                <h3 className="font-bold text-zinc-100 text-sm">
                  Vista previa de impresión · Pedido {previewShipping.orderNumber}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Formato seleccionado: {printFormat === "compacto" ? "Termo/Ticket (80mm)" : printFormat === "ticket-a4" ? "Ticket en A4" : printFormat === "media-hoja" ? "Media Hoja A4 (A5)" : "Página Completa A4"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintLabel()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPDF()}
                  className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintPreviewModal(false)}
                  className="text-zinc-400 hover:text-zinc-200 p-1.5 rounded-lg hover:bg-zinc-900 cursor-pointer"
                  aria-label="Cerrar vista previa"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-zinc-200 rounded-xl overflow-auto p-4 flex justify-center">
              <iframe
                title={`Vista previa etiqueta ${previewShipping.orderNumber}`}
                srcDoc={buildPrintableLabelHtml({
                  shipping: previewShipping,
                  mvdOrigin,
                  pinOrigin,
                  printFormat,
                  logoUrl: printLogoAbsoluteUrl,
                  mode: "preview"
                })}
                className="w-full min-h-[560px] bg-white border border-zinc-300 shadow-md rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
