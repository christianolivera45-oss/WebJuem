export interface ProductVariant {
  id?: string;
  sku?: string;
  size: string;
  color: string;
  colorCode?: string; // e.g. '#2563eb'
  priceDelta?: number;
  stock: number;
  imageUrl?: string; // Primary image associated with this color/variant
  imagenes?: string[]; // Independent ordered gallery for this variant (index 0 = primary)
  price?: number; // Custom override price
  stockPinamar?: number;
  stockMontevideo?: number;
  stockTotalActual?: number;
}

export interface ComboComponent {
  productId: string;
  variantId?: string;
  quantity: number;
  comboColor?: string; // Color of the parent combo that this component belongs to
  comboSize?: string;  // Size of the parent combo that this component belongs to
}

export interface Product {
  id: string;
  codigo?: string; // Product code / SKU matching spreadsheet code (e.g., J001)
  gtin?: string; // Optional official GS1 barcode (EAN-8, UPC-12, EAN-13, ITF-14)
  name: string;
  description: string;
  price: number;
  originalPrice?: number; // For sale/discount prices
  category: string; // Keep for fallback compatibility
  categoria_id?: string; // Main Category ID
  subcategoria_id?: string; // Subcategory ID
  categorias_adicionales?: string[]; // Additional Category IDs
  subcategorias_adicionales?: string[]; // Additional Subcategory IDs
  imageUrl: string;
  imagenes?: string[]; // List of multiple product images
  cardRotationImages?: string[]; // Ordered list of image URLs shown in catalog card carousel (1 = fixed, 2+ = custom rotation; undefined/empty = auto)
  variants?: ProductVariant[]; // Advanced dyn sub-variants with stock
  stock: number;
  featured: boolean;
  createdAt: string;
  updatedAt?: string;
  sizes?: string[];
  colors?: string[];
  active?: boolean; // Logical soft delete
  paused?: boolean; // Pause in eCommerce store front
  hideSizes?: boolean; // Hide size selection on product details page
  hideColors?: boolean; // Hide color selection on product details page
  is3D?: boolean; // Is a 3D printed product with custom logic
  hoursPerUnit?: number; // Hours needed to 3D print one unit
  consultOnly?: boolean; // Show 'Consultar por WhatsApp' instead of 'Comprar'
  isCombo?: boolean;
  comboComponents?: ComboComponent[];
  
  // Custom internal pricing and branch stock fields
  precioCompra?: number;
  precioCon40?: number;
  comisionML?: number;
  comisionMLPorcentaje?: number;
  costoFijoML?: number;
  comisionMP?: number;
  precioVentaML?: number;
  precioWeb?: number;
  calcWebPriceFromML?: boolean;
  descuentoPorcentaje?: number;
  stockPinamar?: number;
  stockMontevideo?: number;
  stockTotalActual?: number;

  sizeChartEnabled?: boolean;
  sizeChartShowSuperior?: boolean;
  sizeChartShowInferior?: boolean;
  sizeChartShowCalzado?: boolean;
  sizeChartShowRecommender?: boolean;
  sizeChartData?: {
    columns: string[];
    rows: Record<string, string>[];
  };
}

export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  buttonText?: string;
  buttonLink?: string;
  hideButton?: boolean;
  hideWhatsAppButton?: boolean;
}

export interface DeliveryMethod {
  id: string;
  title: string;
  subtext?: string | null;
  iconType: string;
}

export interface SiteSettings {
  siteTitle: string;
  siteSubtitle: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerImageUrl: string;
  whatsappNumber: string; // WhatsApp context for messaging
  primaryColor: string; // Core branding color
  accentColor: string; // Interactive elements color
  themeMode: 'dark' | 'light';
  activeTheme?: 'navidad' | 'aurea' | 'juem' | string;
  promotionBannerText: string;
  promotionBannerText2?: string;
  promotionBannerTexts?: string[];
  promotionBannerBgColor?: string;
  promotionBannerTextColor?: string;
  promotionBannerTransition?: 'slide' | 'fade' | 'zoom';
  showPromotionBanner: boolean;
  heroSlides?: HeroSlide[];
  heroSliderTransition?: 'slide' | 'fade' | 'zoom' | 'slide-up';
  logoType?: 'text' | 'image';
  logoText?: string;
  logoImageUrl?: string;
  footerCol1Title?: string;
  footerCol1Text?: string;
  footerCol2Title?: string;
  footerCol2Text?: string;
  footerCol3Title?: string;
  footerCol3Text?: string;
  footerCopyright?: string;
  lowStockThreshold?: number;
  mercadopagoActive?: boolean;
  mercadopagoMessage?: string;
  mercadopagoPublicKey?: string;
  mercadopagoAccessToken?: string;
  mercadopagoSurchargePercent?: number | string;
  exchangeRate?: number | string;
  transferActive?: boolean;
  transferDetails?: string;
  cashActive?: boolean;
  cashMessage?: string;
  pickupActive?: boolean;
  pickupAddress?: string;
  pickupHours?: string;
  pickupAddressPinamar?: string;
  pickupHoursPinamar?: string;
  pickupMontevideoActive?: boolean;
  pickupPinamarActive?: boolean;
  pickupSuccessMessage?: string;
  deliveryActive?: boolean;
  deliveryMethods?: DeliveryMethod[];
  invoiceOptionActive?: boolean;
  enableImageWatermark?: boolean;
  watermarkText?: string;
  freeShippingActive?: boolean;
  freeShippingMinAmount?: number;
  freeShippingRegions?: string;
  freeShippingCustomText?: string;
  shippingCostMontevideo?: number;
  shippingCostPinamar?: number;
  defaultFirstName?: string;
  defaultLastName?: string;
  defaultPhone?: string;
  googleReviewsEnabled?: boolean;
  googleReviewsSource?: 'api' | 'custom';
  googleReviewsRating?: number;
  googleReviewsTotal?: number;
  googleReviewsCustomList?: Array<{
    author_name: string;
    profile_photo_url?: string;
    rating: number;
    relative_time_description: string;
    text: string;
    time: number;
    avatar_color?: string;
  }>;
  googlePlacesApiKey?: string;
  googlePlaceId?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  emailSenderEnabled?: boolean;
  emailSenderProvider?: 'smtp' | 'resend' | 'mailgun';
  resendApiKey?: string;
  mailgunApiKey?: string;
  mailgunDomain?: string;
  mailgunRegion?: 'us' | 'eu';
  emailSenderSmtpHost?: string;
  emailSenderSmtpPort?: number;
  emailSenderSmtpUser?: string;
  emailSenderSmtpPass?: string;
  emailSenderFromAddress?: string;
  emailTemplateOrderCreatedSubject?: string;
  emailTemplateOrderStatusChangedSubject?: string;
  emailTemplateOrderCreatedBody?: string;
  emailTemplateOrderStatusChangedBody?: string;
  emailHeaderImageUrl?: string;
  bannerOpacity?: number;
  bannerHeight?: 'compact' | 'normal' | 'tall';
  bannerLightLeft?: number;
  bannerLightCenter?: number;
  bannerLightRight?: number;
  featuredSliderSpeed?: number;
  googleAnalyticsId?: string;
  googleTagManagerId?: string;
  metaPixelId?: string;
  seoDescription?: string;
  seoKeywords?: string;
  faviconUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  styleSystemNotes?: string;
}

export interface Category {
  id: string;
  nombre: string;
  icono: string; // icon name e.g. "Shirt", "Smartphone", "Sparkles", "Home"
  orden: number;
  active?: boolean; // toggle visibility on/off
  hide_on_home?: boolean; // hide from home page sections list
}

export interface Subcategory {
  id: string;
  nombre: string;
  categoria_id: string;
  active?: boolean;
}

export interface Coupon {
  code: string;
  discount_type?: 'percentage' | 'fixed' | 'free_shipping';
  discount_percent: number;
  discount_amount?: number;
  expiration_date?: string; // ISO string on client side
  active?: boolean;
  max_uses?: number;
  uses_count?: number;
  min_purchase?: number;
}

export interface AdminCredentials {
  username: string;
  passwordHash: string;
  sessionToken?: string;
  salt?: string;
}

export interface OrderItem {
  id?: string;
  productId?: string;
  variantId?: string;
  productName: string;
  sku?: string;
  sizeSelected?: string;
  colorSelected?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  comisionML?: number;
  costPrice?: number;
}

export type OrderStatus = 
  | "pedido_iniciado"
  | "pago_pendiente"
  | "pago_aprobado"
  | "pago_rechazado"
  | "pedido_cancelado"
  | "pedido_reembolsado";

export interface ReturnedOrderItemRecord {
  orderItemId?: string;
  orderItemIndex?: number;
  productId?: string;
  variantId?: string;
  productName: string;
  sku?: string;
  sizeSelected?: string;
  colorSelected?: string;
  quantityReturned: number;
  unitPrice: number;
  unitCost: number;
  comisionMLPerUnit: number;
  restocked: boolean;
}

export interface OrderReturnSummary {
  id: string;
  createdAt: string;
  returnType: "total" | "parcial";
  reason: string;
  notes?: string;
  depositoDestino: "Pinamar" | "Montevideo";
  refundedProductAmount: number;
  refundedShippingAmount: number;
  retainPlatformFees: boolean;
  refundedCommissionAmount: number;
  refundedMlShippingFeeAmount: number;
  refundedPaymentFeeAmount: number;
  extraReturnShippingCost: number;
  damagedMerchandiseCost: number;
  restockedUnitsCount: number;
  damagedUnitsCount: number;
  items: ReturnedOrderItemRecord[];
  createdBy?: string;
}

export interface Order {
  id: string; // UUID or ID
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  mlShippingFee?: number;
  total: number;
  couponCode?: string;
  surchargeAmount?: number;
  status: OrderStatus;
  notes?: string;
  bypassStockDeduction?: boolean;
  returnStatus?: "ninguna" | "parcial" | "total";
  returns?: OrderReturnSummary[];
  createdAt: string;
  updatedAt?: string;
  items?: OrderItem[];
  depositoOrigen?: 'Pinamar' | 'Montevideo';
  canal?: string;
  paymentMethod?: string;
  paymentId?: string;
  paymentFee?: number;
  paymentNetReceived?: number;
  paymentDetails?: {
    paymentId?: string;
    status?: string;
    statusDetail?: string;
    transactionAmount?: number;
    netReceivedAmount?: number;
    totalFee?: number;
    fees?: Array<{
      type: string;
      name: string;
      amount: number;
    }>;
    paymentMethodId?: string;
    paymentTypeId?: string;
    installments?: number;
    cardLastFour?: string;
    operationNumber?: string;
  };
}

export interface BillItem {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  ivaRate?: string; // e.g. "22%", "10%", "No Gravado"
}

export interface Bill {
  id: string;
  providerName: string;
  providerRut?: string;
  documentType: string;
  documentNumber?: string;
  date: string; // YYYY-MM-DD
  currency: string;
  subtotal: number;
  ivaAmount: number;
  total: number;
  paymentMethod?: string;
  depositoOrigen?: "Pinamar" | "Montevideo";
  notes?: string;
  items?: BillItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface ShippingItem {
  productId?: string;
  variantId?: string;
  sku?: string;
  productName: string;
  quantity: number;
  sizeSelected?: string;
  colorSelected?: string;
}

export interface Shipping {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  deliveryHours?: string;
  deliveryAddress: string;
  comments?: string;
  branch: "Pinamar" | "Montevideo";
  shippingCost: number;
  status: "Pendiente" | "Entregado" | "Cancelado";
  createdAt: string;
  updatedAt?: string;
  orderId?: string | null;
  items?: ShippingItem[];
}

export interface ShippingOrigin {
  id: "Pinamar" | "Montevideo";
  name: string;
  address: string;
  contact: string;
}

export interface StockTransfer {
  id: string;
  transferCode?: string;
  batchId?: string;
  productId: string;
  productName: string;
  sku?: string;
  imageUrl?: string;
  variantId?: string;
  variantName?: string;
  quantity: number;
  fromDeposito: "Pinamar" | "Montevideo";
  toDeposito: "Pinamar" | "Montevideo";
  createdAt: string;
}

export interface StockAdjustment {
  id: string;
  sku: string;
  productName: string;
  variantName?: string;
  deposito: "Montevideo" | "Pinamar";
  stockAnterior: number;
  stockNuevo: number;
  motivo: string;
  usuario: string;
  createdAt: string;
}

export interface ShopState {
  products: Product[];
  categories: string[]; // compatible fallback
  dbCategories?: Category[]; // dynamic main categories
  dbSubcategories?: Subcategory[]; // dynamic subcategories
  settings: SiteSettings;
  adminCredentials?: AdminCredentials;
  coupons?: Coupon[];
  orders?: Order[]; // local context or active cached orders
  bills?: Bill[]; // entered provider bills/expenses
  shippings?: Shipping[];
  shippingOrigins?: ShippingOrigin[];
  stockTransfers?: StockTransfer[];
  stockAdjustments?: StockAdjustment[];
  historicalProductCosts?: Record<string, {
    id: string;
    name: string;
    codigo?: string;
    precioCompra?: number;
    comisionML?: number;
    is3D?: boolean;
    isCombo?: boolean;
    comboComponents?: ComboComponent[];
    active?: boolean;
  }>;
  isAdminScope?: boolean;
  stateVersion?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
}

export type WorkArea = "crecer" | "mantener" | "mejorar";

export type GoalCategory = 
  | "ventas"
  | "facturacion"
  | "ganancia"
  | "productos_3d"
  | "publicaciones"
  | "mercado_libre"
  | "redes_sociales"
  | "investigacion"
  | "stock"
  | "organizacion"
  | "otros";

export type GoalStatus = "pendiente" | "en_progreso" | "cumplido" | "cancelado";
export type GoalPriority = "high" | "medium" | "low";

export interface AdminGoal {
  id: string;
  title: string;
  description?: string;
  category: GoalCategory;
  area: WorkArea;
  periodType: "month" | "week";
  periodValue: string; // e.g. "2026-09" or "2026-W38"
  dueDate?: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  status: GoalStatus;
  priority: GoalPriority;
  isAutomatic: boolean;
  autoMetric?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DayFocus {
  id: string; // "lunes", "martes", etc.
  dayName: string;
  focusTitle: string;
  color?: string;
  updatedAt?: string;
}

export interface AdminReview {
  id: string;
  type: "weekly" | "monthly";
  periodValue: string; // e.g. "2026-W38" or "2026-09"
  whatWorked?: string;
  whatDidntWork?: string;
  timeWasters?: string;
  whatToChange?: string;
  metricsSnapshot?: any;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminTask {
  id: string;
  title: string;
  description?: string;
  type?: "task" | "idea" | "reminder";
  priority: "high" | "medium" | "low";
  status: "pending" | "in_progress" | "completed" | "cancelled";
  category?: string;
  dueDate?: string;
  dueTime?: string;
  area?: WorkArea;
  isPriorityToday?: boolean;
  goalId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WeeklyTemplateTask {
  id: string;
  dayId: "lunes" | "martes" | "miercoles" | "jueves" | "viernes" | "sabado" | "domingo";
  slotOrder: number;
  title: string;
  description?: string;
  area?: WorkArea;
  priority: "high" | "medium" | "low";
  isPriorityToday: boolean;
  category?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export function is3DProduct(product: Product): boolean {
  if (!product) return false;
  if (product.is3D === true) return true;
  if (product.is3D === false) return false;
  
  const name = (product.name || "").toLowerCase();
  const desc = (product.description || "").toLowerCase();
  const cat = (product.category || "").toLowerCase();
  const catId = (product.categoria_id || "").toLowerCase();

  const matchesText = (txt: string) => {
    return (
      txt.includes("3d") || 
      txt.includes("3 d") ||
      txt.includes("impresión") || 
      txt.includes("impresion") ||
      txt.includes("impreción") ||
      txt.includes("imprecion")
    );
  };

  return matchesText(name) || matchesText(desc) || matchesText(cat) || matchesText(catId);
}

export function isGenericSize(sz?: string): boolean {
  if (!sz) return true;
  const norm = sz.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return [
    "unico", "estandar", "standard", "n/a", "general", "-", "default", 
    "ninguno", "no aplica", "sin talle", "único", "estándar", "sin talles",
    "medida unica", "medida única", "talle unico", "talle único"
  ].includes(norm);
}

export function isGenericColor(col?: string): boolean {
  if (!col) return true;
  const norm = col.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return [
    "general", "estandar", "standard", "n/a", "unico", "-", "default", 
    "ninguno", "no aplica", "sin color", "unico color", "estándar", "único",
    "sin colores", "varios", "surtido", "color general"
  ].includes(norm);
}

/**
 * Defined neutral fallback SVG image used when a selected variant in a multi-variant
 * product has no images of its own — prevents leaking or mixing photos from other colors.
 */
export const VARIANT_EMPTY_GALLERY_PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0b1730"/>
          <stop offset="100%" stop-color="#050b1a"/>
        </linearGradient>
      </defs>
      <rect width="800" height="800" fill="url(#bg)"/>
      <rect x="44" y="44" width="712" height="712" rx="36" fill="none" stroke="#d4a55a" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="10 10"/>
      <g transform="translate(400,340)" fill="none" stroke="#d4a55a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.75">
        <rect x="-78" y="-58" width="156" height="116" rx="18"/>
        <circle cx="-30" cy="-16" r="14"/>
        <path d="M-78 30 L-22 -14 L18 18 L44 -4 L78 30"/>
      </g>
      <text x="400" y="465" text-anchor="middle" fill="#f4ead7" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700">
        Variante sin imagen asignada
      </text>
      <text x="400" y="505" text-anchor="middle" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="18">
        Esta variante no tiene fotografías cargadas todavía
      </text>
    </svg>`
  );

/**
 * Returns the deduplicated ordered gallery of images belonging strictly to one variant.
 * Falls back to legacy variant.imageUrl when variant.imagenes is empty/absent.
 */
export function getVariantGalleryImages(variant?: ProductVariant | null): string[] {
  if (!variant) return [];
  const list: string[] = [];
  if (Array.isArray(variant.imagenes)) {
    for (const raw of variant.imagenes) {
      const u = typeof raw === "string" ? raw.trim() : "";
      if (u && !list.includes(u)) {
        list.push(u);
      }
    }
  }
  const primary = typeof variant.imageUrl === "string" ? variant.imageUrl.trim() : "";
  if (primary && !list.includes(primary) && list.length === 0) {
    list.push(primary);
  }
  return list;
}

/**
 * Normalizes a variant object so imageUrl (index 0) and imagenes (ordered gallery) stay in sync.
 */
export function withNormalizedVariantGallery(variant: ProductVariant, nextImages?: string[]): ProductVariant {
  const sourceImages = nextImages !== undefined ? nextImages : getVariantGalleryImages(variant);
  const cleaned = Array.from(
    new Set(
      (sourceImages || [])
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter(Boolean)
    )
  );
  return {
    ...variant,
    imagenes: cleaned,
    imageUrl: cleaned[0] || ""
  };
}

/**
 * True when a product has at least one non-generic variant with its own gallery images,
 * indicating that variant galleries are managed independently per variant/color.
 */
export function productUsesVariantGalleries(product?: Product | null): boolean {
  if (!product || !Array.isArray(product.variants) || product.variants.length === 0) return false;
  return product.variants.some((v) => {
    if (isGenericColor(v.color) && isGenericSize(v.size)) return false;
    return getVariantGalleryImages(v).length > 0;
  });
}

/**
 * Automatic fallback list of images for the catalog card carousel when no custom
 * cardRotationImages selection has been configured by the administrator.
 */
export function getDefaultCardRotationImages(product?: Product | null): string[] {
  if (!product) return [];
  const list: string[] = [];
  const addUnique = (raw?: string) => {
    const u = typeof raw === "string" ? raw.trim() : "";
    if (u && !list.includes(u)) {
      list.push(u);
    }
  };

  addUnique(product.imageUrl);
  if (Array.isArray(product.imagenes)) {
    product.imagenes.forEach((img) => addUnique(img));
  }

  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length > 1) {
    for (const v of variants) {
      if (isGenericColor(v?.color) && isGenericSize(v?.size)) continue;
      const vGallery = getVariantGalleryImages(v);
      if (vGallery.length > 0) {
        addUnique(vGallery[0]);
      }
    }
  }

  return list;
}

/**
 * Returns the exact ordered image list that ProductCard should rotate through.
 * Uses product.cardRotationImages strictly when configured (length >= 1),
 * falling back to automatic gallery + variant primary images otherwise.
 */
export function getProductCardRotationImages(product?: Product | null): string[] {
  if (!product) return [];
  if (Array.isArray(product.cardRotationImages) && product.cardRotationImages.length > 0) {
    const custom: string[] = [];
    for (const raw of product.cardRotationImages) {
      const u = typeof raw === "string" ? raw.trim() : "";
      if (u && !custom.includes(u)) {
        custom.push(u);
      }
    }
    if (custom.length > 0) return custom;
  }
  return getDefaultCardRotationImages(product);
}

/**
 * Returns the effective available stock of an individual variant across warehouses.
 */
export function getVariantAvailableStock(variant?: ProductVariant | null): number {
  if (!variant) return 0;
  if (variant.stock !== undefined && variant.stock !== null && !isNaN(Number(variant.stock))) {
    return Math.max(0, Number(variant.stock));
  }
  const sumBranches = Number(variant.stockPinamar || 0) + Number(variant.stockMontevideo || 0);
  return Math.max(0, sumBranches);
}

/**
 * Calculates the real total available stock of a product considering its dynamic variants,
 * individual warehouse branches (Pinamar & Montevideo), and root properties.
 */
export function getProductAvailableStock(product?: Product | null): number {
  if (!product) return 0;

  // 1. If product has dynamic variants, real stock is the sum of in-stock variants
  if (product.variants && product.variants.length > 0) {
    return product.variants.reduce((total, v) => {
      return total + getVariantAvailableStock(v);
    }, 0);
  }

  // 2. If product has branch stock specified at root level
  const branchSum = Number(product.stockPinamar || 0) + Number(product.stockMontevideo || 0);
  if (branchSum > 0) {
    return branchSum;
  }

  // 3. Fallback to root stock
  return Math.max(0, Number(product.stock || 0));
}

/**
 * Checks if a product has at least one variant or unit available for sale.
 */
export function isProductInStock(product?: Product | null): boolean {
  return getProductAvailableStock(product) > 0;
}

/**
 * Calculates Mercado Libre commission per unit from sale price, percentage fee, and fixed fee.
 * Default fixed fee in ML Uruguay is $15 UYU per unit.
 */
export function calculateMlCommission(
  unitPrice: number,
  ratePercent?: number | null,
  fixedFee: number = 15
): number {
  const cleanPrice = Math.max(0, Number(unitPrice) || 0);
  const cleanRate = Number(ratePercent);
  const cleanFixed = Math.max(0, Number(fixedFee) || 0);
  if (!Number.isFinite(cleanRate) || cleanRate <= 0) {
    return 0;
  }
  return Number(((cleanPrice * (cleanRate / 100)) + cleanFixed).toFixed(2));
}

// ==========================================
// 3D CALCULATOR & MANUFACTURING INTERFACES
// ==========================================

export interface Printer3D {
  id: string;
  name: string;
  brand: string;
  model: string;
  purchasePrice: number;
  currency: "USD" | "UYU";
  lifespanHours: number;
  powerWatts: number;
  maintenanceCostPerHour: number;
  failureRatePercent: number;
  buildVolumeX: number;
  buildVolumeY: number;
  buildVolumeZ: number;
  status: "active" | "inactive";
  purchaseDate?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Filament3D {
  id: string;
  brand: string;
  material: string;
  color: string;
  spoolWeightGrams: number;
  spoolPrice: number;
  costPerGram: number;
  currency: "UYU" | "USD";
  purchaseDate?: string;
  status: "active" | "exhausted" | "inactive";
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Settings3D {
  id: string;
  electricityKwhPrice: number;
  laborHourlyRate: number;
  defaultFailureRatePercent: number;
  targetMarginPercent: number;
  defaultMarkupPercent: number;
  pricingMode: "margin" | "markup";
  defaultPackagingCost: number;
  currency: string;
  exchangeRateUsdUyu: number;
  updatedAt?: string;
}

export interface SalesChannel3D {
  id: string;
  name: string;
  feePercent: number;
  fixedFee: number;
  otherCost: number;
  description?: string;
  active: boolean;
  createdAt?: string;
}

export interface QuoteExtra3D {
  id: string;
  quoteId?: string;
  name: string;
  unitCost: number;
  quantity: number;
  totalCost: number;
}

export interface Quote3D {
  id: string;
  productName: string;
  sku?: string;
  printerId?: string;
  filamentId?: string;
  channelId?: string;
  quantity: number;
  filamentWeightGrams: number;
  printTimeHours: number;
  printTimeMinutes: number;
  prepTimeMinutes: number;
  postProcessTimeMinutes: number;
  packagingCost: number;
  extrasTotalCost: number;
  pricingMode: "margin" | "markup";
  targetRatePercent: number;
  costFilament: number;
  costElectricity: number;
  costMachineDepreciation: number;
  costMaintenance: number;
  costFailures: number;
  costLabor: number;
  costPackaging: number;
  totalRealCost: number;
  unitRealCost: number;
  channelCommissionCost: number;
  minPrice: number;
  recommendedPrice: number;
  targetPrice: number;
  finalPrice: number;
  profit: number;
  marginPercent: number;
  status: "draft" | "quoted" | "approved" | "in_production" | "completed" | "rejected";
  productId?: string;
  calculationSnapshot: Record<string, any>;
  notes?: string;
  extras?: QuoteExtra3D[];
  printerName?: string;
  filamentName?: string;
  channelName?: string;
  createdAt: string;
  updatedAt?: string;
}

export type CommercialQuoteStatus =
  | "borrador"
  | "enviada"
  | "aprobada"
  | "rechazada"
  | "vencida"
  | "convertida";

export interface CommercialQuoteTechnicalOptions {
  showMaterial: boolean;
  showColor: boolean;
  showWeight: boolean;
  showPrintTime: boolean;
}

export interface CommercialQuoteItem {
  id?: string;
  itemIndex: number;
  pieceName: string;
  internalCode?: string;
  quantity: number;
  material?: string;
  color?: string;
  weightPerUnitGrams?: number;
  totalWeightGrams?: number;
  printTimeHours?: number;
  printTimeFormatted?: string;
  totalPrintTimeHours?: number;
  unitPrice: number;
  subtotalPrice: number;
  internalCostBreakdown?: Record<string, any>;
  imageUrl?: string;
}

export interface CompanyQuoteSettings {
  companyName: string;
  tradeName: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  address: string;
  logoUrl?: string;
  defaultValidityDays: number;
  defaultConditions: string;
}

export interface CommercialQuote3D {
  id: string;
  quoteNumber: string;
  correlativeSeq: number;
  year: number;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  createdAt: string;
  validUntil?: string;
  validityDays: number;
  status: CommercialQuoteStatus;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  totalAmount: number;
  notes?: string;
  conditions?: string;
  showTechnicalDetails: CommercialQuoteTechnicalOptions;
  companySnapshot?: Partial<CompanyQuoteSettings>;
  convertedOrderId?: string;
  items: CommercialQuoteItem[];
  itemCount?: number;
  totalPieces?: number;
  updatedAt?: string;
}

export type InventoryMovementType =
  | 'stock_inicial'
  | 'compra'
  | 'venta'
  | 'devolucion_cliente'
  | 'devolucion_proveedor'
  | 'transferencia_salida'
  | 'transferencia_entrada'
  | 'ajuste_positivo'
  | 'ajuste_negativo'
  | 'inventario_fisico'
  | 'anulacion'
  | 'otro';

export type InventoryMovementStatus = 'confirmada' | 'pendiente' | 'anulada' | 'revertida';

export interface InventoryMovement {
  id: string;
  productId: number;
  variantId?: string | null;
  sku?: string | null;
  productName: string;
  variantName?: string | null;
  movementType: InventoryMovementType;
  movementTypeLabel?: string;
  quantity: number;
  stockAnterior: number;
  stockPosterior: number;
  sucursalOrigen?: string | null;
  sucursalDestino?: string | null;
  usuario: string;
  referenciaTipo?: string | null;
  referenciaId?: string | null;
  referenciaNumero?: string | null;
  entidadAsociada?: string | null;
  costoUnitario?: number;
  precioUnitario?: number;
  motivo?: string | null;
  observaciones?: string | null;
  estado: InventoryMovementStatus;
  createdAt: string;
  createdAtMontevideo?: string;
}

export interface ArticleTraceabilitySummary {
  stockPinamar: number;
  stockMontevideo: number;
  stockTotal: number;
  totalCompras: number;
  totalVentas: number;
  totalVentasBrutas?: number;
  totalAnulaciones?: number;
  totalTransferenciasSalida: number;
  totalTransferenciasEntrada: number;
  totalDevoluciones: number;
  totalDevolucionesCliente: number;
  totalDevolucionesProveedor: number;
  totalAjustesPositivos: number;
  totalAjustesNegativos: number;
  stockInicial: number;
  costoCompra: number;
  valorStockActual: number;
}

export interface ArticleTraceabilityResponse {
  success: boolean;
  product?: Product | null;
  variants?: ProductVariant[];
  summary: ArticleTraceabilitySummary;
  movements: InventoryMovement[];
  historicalStockAtDate?: {
    date: string;
    stockPinamar: number;
    stockMontevideo: number;
    stockTotal: number;
    reliable: boolean;
  };
}

export function getProductDiscountInfo(
  product: Pick<Product, "price" | "originalPrice" | "descuentoPorcentaje">,
  overrideCurrentPrice?: number
): {
  isDiscounted: boolean;
  currentPrice: number;
  originalPrice: number;
  discountPercent: number;
  savingsAmount: number;
} {
  const currentPrice = Number(overrideCurrentPrice !== undefined ? overrideCurrentPrice : product.price) || 0;
  const hasExplicitPct = product.descuentoPorcentaje !== undefined && product.descuentoPorcentaje !== null;
  const rawPct = Number(product.descuentoPorcentaje || 0);

  if (hasExplicitPct && rawPct <= 0) {
    return {
      isDiscounted: false,
      currentPrice,
      originalPrice: currentPrice,
      discountPercent: 0,
      savingsAmount: 0
    };
  }

  const rawOriginal = Number(product.originalPrice || 0);
  let originalPrice = 0;
  if (rawOriginal > currentPrice) {
    originalPrice = rawOriginal;
  } else if (rawPct > 0 && rawPct < 100 && currentPrice > 0 && !(rawOriginal > 0 && currentPrice >= rawOriginal)) {
    originalPrice = Number((currentPrice / (1 - rawPct / 100)).toFixed(2));
  }

  const isDiscounted = originalPrice > currentPrice && currentPrice > 0;
  if (!isDiscounted) {
    return {
      isDiscounted: false,
      currentPrice,
      originalPrice: currentPrice,
      discountPercent: 0,
      savingsAmount: 0
    };
  }

  const discountPercent =
    rawPct > 0 && rawPct < 100 && Math.abs(Number(product.price || 0) - currentPrice) < 1
      ? Math.round(rawPct)
      : Math.round(((originalPrice - currentPrice) / originalPrice) * 100);

  const savingsAmount = Math.max(0, Math.round(originalPrice - currentPrice));

  return {
    isDiscounted: discountPercent > 0 || savingsAmount > 0,
    currentPrice,
    originalPrice,
    discountPercent,
    savingsAmount
  };
}
