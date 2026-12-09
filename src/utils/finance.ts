import {
  ComboComponent,
  Order,
  OrderItem,
  Product,
  is3DProduct
} from "../types";

export interface HistoricalProductCost {
  id: string;
  name: string;
  codigo?: string;
  precioCompra?: number;
  comisionML?: number;
  is3D?: boolean;
  isCombo?: boolean;
  comboComponents?: ComboComponent[];
  active?: boolean;
}

export interface ProductCostEntry {
  id: string;
  name: string;
  codigo?: string;
  precioCompra?: number;
  comisionML?: number;
  is3D?: boolean;
  isCombo?: boolean;
  comboComponents?: ComboComponent[];
  active?: boolean;
  price?: number;
  precioWeb?: number;
  precioVentaML?: number;
}

export type ProductLookupMap = Map<string, ProductCostEntry>;

export interface ResolvedItemCost {
  unitCost: number;
  isMissingCost: boolean;
  source: "order_item" | "active_catalog" | "historical_catalog" | "combo_components" | "missing";
}

export interface OrderFinancialBreakdown {
  productSalesGross: number;
  discountAmount: number;
  surchargeAmount: number;
  productSalesNet: number;
  shippingCost: number;
  grossTotal: number;
  cmv: number;
  missingCostItemsCount: number;
  unitsCount: number;
  isML: boolean;
  comisionML: number;
  mlShippingFee: number;
  paymentFee: number;
  totalCommissions: number;
  netAfterCommissions: number;
  mlNetTotal: number | null;
  grossProfit: number;
  netOperatingProfit: number;
  isMontevideo: boolean;
  franquiciaTotal: number;
  juemTotal: number;
}

export interface InventoryMetrics {
  activeProductsCount: number;
  physicalProductsCount: number;
  comboCount: number;
  physicalUnits: number;
  virtualComboUnits: number;
  stockPinamar: number;
  stockMontevideo: number;
  unassignedBranchUnits: number;
  inventoryRetailValue: number;
  inventoryCostValue: number;
  projectedProfit: number;
  projectedMarginPct: number;
  missingCostStockProductsCount: number;
  products3DCount: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export function isMercadoLibreChannel(canal?: string | null): boolean {
  return (canal || "").toLowerCase().trim() === "mercado libre";
}

export function buildProductLookup(
  products: Product[] = [],
  historicalProductCosts?: Record<string, HistoricalProductCost>
): ProductLookupMap {
  const map: ProductLookupMap = new Map();

  if (historicalProductCosts) {
    for (const [key, hist] of Object.entries(historicalProductCosts)) {
      if (!hist) continue;
      const id = String(hist.id || key);
      map.set(id, {
        id,
        name: hist.name,
        codigo: hist.codigo,
        precioCompra: hist.precioCompra,
        comisionML: hist.comisionML,
        is3D: hist.is3D,
        isCombo: hist.isCombo,
        comboComponents: hist.comboComponents,
        active: hist.active ?? false
      });
    }
  }

  for (const prod of products || []) {
    if (!prod || prod.id === undefined || prod.id === null) continue;
    const id = String(prod.id);
    map.set(id, {
      id,
      name: prod.name,
      codigo: prod.codigo,
      precioCompra: prod.precioCompra,
      comisionML: prod.comisionML,
      is3D: prod.is3D,
      isCombo: prod.isCombo,
      comboComponents: prod.comboComponents,
      active: prod.active !== false,
      price: prod.price,
      precioWeb: prod.precioWeb,
      precioVentaML: prod.precioVentaML
    });
  }

  return map;
}

export function computeComboCostFromLookup(
  comboComponents: ComboComponent[] | undefined,
  lookup: ProductLookupMap
): number {
  if (!comboComponents || comboComponents.length === 0) return 0;

  const hasColorsOrSizes = comboComponents.some(c => c.comboColor || c.comboSize);
  let finalCost = 0;

  if (hasColorsOrSizes) {
    const uniqueColors = Array.from(new Set(comboComponents.map(c => c.comboColor || undefined)));
    if (uniqueColors.length === 0 || (uniqueColors.length === 1 && uniqueColors[0] === undefined)) {
      uniqueColors.push(undefined);
    }
    const uniqueSizes = Array.from(new Set(comboComponents.map(c => c.comboSize || undefined)));
    if (uniqueSizes.length === 0 || (uniqueSizes.length === 1 && uniqueSizes[0] === undefined)) {
      uniqueSizes.push(undefined);
    }

    let maxCost = 0;
    for (const col of uniqueColors) {
      for (const sz of uniqueSizes) {
        let pairCost = 0;
        let matchedAny = false;
        for (const comp of comboComponents) {
          const compProd = lookup.get(String(comp.productId));
          if (compProd) {
            const colorMatch = !comp.comboColor || comp.comboColor === col;
            const sizeMatch = !comp.comboSize || comp.comboSize === sz;
            if (colorMatch && sizeMatch) {
              pairCost += Number(compProd.precioCompra || 0) * (Number(comp.quantity) || 1);
              matchedAny = true;
            }
          }
        }
        if (matchedAny && pairCost > maxCost) {
          maxCost = pairCost;
        }
      }
    }
    finalCost = maxCost;
  } else {
    const productQuantities: Record<string, number> = {};
    for (const comp of comboComponents) {
      const pid = String(comp.productId);
      const qty = Number(comp.quantity) || 1;
      if (!productQuantities[pid] || qty > productQuantities[pid]) {
        productQuantities[pid] = qty;
      }
    }

    let sumCost = 0;
    for (const pid of Object.keys(productQuantities)) {
      const compProd = lookup.get(pid);
      if (compProd) {
        sumCost += Number(compProd.precioCompra || 0) * productQuantities[pid];
      }
    }
    finalCost = sumCost;
  }

  if (finalCost === 0 && comboComponents.length > 0) {
    let fallbackSum = 0;
    for (const comp of comboComponents) {
      const compProd = lookup.get(String(comp.productId));
      if (compProd) {
        fallbackSum += Number(compProd.precioCompra || 0) * (Number(comp.quantity) || 1);
      }
    }
    finalCost = fallbackSum;
  }

  return Math.round(finalCost);
}

export function resolveOrderItemUnitCost(
  item: Pick<OrderItem, "productId" | "costPrice">,
  lookup: ProductLookupMap
): ResolvedItemCost {
  if (item.costPrice !== undefined && item.costPrice !== null && Number.isFinite(Number(item.costPrice)) && Number(item.costPrice) > 0) {
    return {
      unitCost: Number(item.costPrice),
      isMissingCost: false,
      source: "order_item"
    };
  }

  const prod = item.productId ? lookup.get(String(item.productId)) : undefined;
  if (prod) {
    const catalogCost = Number(prod.precioCompra || 0);
    if (catalogCost > 0) {
      return {
        unitCost: catalogCost,
        isMissingCost: false,
        source: prod.active === false ? "historical_catalog" : "active_catalog"
      };
    }

    if (prod.isCombo && prod.comboComponents && prod.comboComponents.length > 0) {
      const comboCost = computeComboCostFromLookup(prod.comboComponents, lookup);
      if (comboCost > 0) {
        return {
          unitCost: comboCost,
          isMissingCost: false,
          source: "combo_components"
        };
      }
    }
  }

  return {
    unitCost: 0,
    isMissingCost: true,
    source: "missing"
  };
}

export function calculateOrderFinancials(
  order: Pick<
    Order,
    "subtotal" | "discountAmount" | "surchargeAmount" | "shippingCost" | "mlShippingFee" | "total" | "canal" | "paymentFee" | "depositoOrigen" | "items"
  >,
  lookup: ProductLookupMap
): OrderFinancialBreakdown {
  const productSalesGross = Number(order.subtotal || 0);
  const discountAmount = Number(order.discountAmount || 0);
  const surchargeAmount = Number(order.surchargeAmount || 0);
  const productSalesNet = Math.max(0, Number((productSalesGross - discountAmount + surchargeAmount).toFixed(2)));
  const shippingCost = Number(order.shippingCost || 0);
  const grossTotal = Number(order.total ?? (productSalesNet + shippingCost));

  const isML = isMercadoLibreChannel(order.canal);
  const mlShippingFee = isML ? Math.max(0, Number(Number(order.mlShippingFee || 0).toFixed(2))) : 0;

  let cmv = 0;
  let comisionML = 0;
  let missingCostItemsCount = 0;
  let unitsCount = 0;

  for (const item of order.items || []) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    unitsCount += qty;

    const costInfo = resolveOrderItemUnitCost(item, lookup);
    if (costInfo.isMissingCost) {
      missingCostItemsCount += 1;
    }
    cmv += qty * costInfo.unitCost;

    if (isML) {
      const prod = item.productId ? lookup.get(String(item.productId)) : undefined;
      const commUnit =
        item.comisionML !== undefined && item.comisionML !== null
          ? Number(item.comisionML)
          : Number(prod?.comisionML || 0);
      comisionML += qty * commUnit;
    }
  }

  cmv = Number(cmv.toFixed(2));
  comisionML = Number(comisionML.toFixed(2));
  const paymentFee = Number(Number(order.paymentFee || 0).toFixed(2));
  const totalCommissions = Number((comisionML + paymentFee).toFixed(2));

  const netAfterCommissions = Number((productSalesNet - totalCommissions - mlShippingFee).toFixed(2));
  const mlNetTotal = isML ? Number((productSalesNet - comisionML - mlShippingFee + shippingCost).toFixed(2)) : null;

  const grossProfit = Number((productSalesNet - cmv).toFixed(2));
  const netOperatingProfit = Number((productSalesNet - cmv - totalCommissions - mlShippingFee).toFixed(2));

  const isMontevideo = (order.depositoOrigen || "Pinamar") === "Montevideo";
  const franquiciaTotal = isMontevideo
    ? Number(((0.4 * netOperatingProfit) + shippingCost).toFixed(2))
    : 0;
  const juemTotal = isMontevideo
    ? Number((cmv + (0.6 * netOperatingProfit)).toFixed(2))
    : Number((netAfterCommissions + shippingCost).toFixed(2));

  return {
    productSalesGross,
    discountAmount,
    surchargeAmount,
    productSalesNet,
    shippingCost,
    grossTotal,
    cmv,
    missingCostItemsCount,
    unitsCount,
    isML,
    comisionML,
    mlShippingFee,
    paymentFee,
    totalCommissions,
    netAfterCommissions,
    mlNetTotal,
    grossProfit,
    netOperatingProfit,
    isMontevideo,
    franquiciaTotal,
    juemTotal
  };
}

export function calculateInventoryMetrics(
  products: Product[] = [],
  lowStockThreshold: number = 5
): InventoryMetrics {
  const activeProducts = (products || []).filter(p => p.active !== false);
  const physicalProducts = activeProducts.filter(p => !p.isCombo);
  const comboProducts = activeProducts.filter(p => !!p.isCombo);

  const lookup = buildProductLookup(activeProducts);

  let physicalUnits = 0;
  let stockPinamar = 0;
  let stockMontevideo = 0;
  let unassignedBranchUnits = 0;
  let inventoryRetailValue = 0;
  let inventoryCostValue = 0;
  let missingCostStockProductsCount = 0;

  for (const p of physicalProducts) {
    const stock = Number(p.stock) || 0;
    const pin = Number(p.stockPinamar) || 0;
    const mvd = Number(p.stockMontevideo) || 0;
    const price = Number(p.price) || 0;
    const unitCost = p.precioCompra !== undefined && p.precioCompra !== null && Number(p.precioCompra) > 0
      ? Number(p.precioCompra)
      : 0;

    if (stock > 0 && unitCost <= 0) {
      missingCostStockProductsCount += 1;
    }

    physicalUnits += stock;
    stockPinamar += pin;
    stockMontevideo += mvd;
    unassignedBranchUnits += Math.max(0, stock - (pin + mvd));
    inventoryRetailValue += stock * price;
    inventoryCostValue += stock * unitCost;
  }

  let virtualComboUnits = 0;
  for (const c of comboProducts) {
    virtualComboUnits += Number(c.stock) || 0;
    // Keep lookup reference if needed later
    void lookup;
  }

  const projectedProfit = inventoryRetailValue - inventoryCostValue;
  const projectedMarginPct = inventoryCostValue > 0 ? (projectedProfit / inventoryCostValue) * 100 : 0;

  const products3DCount = activeProducts.filter(p => is3DProduct(p)).length;
  const lowStockCount = activeProducts.filter(p => {
    const st = Number(p.stock) || 0;
    return st > 0 && st <= lowStockThreshold;
  }).length;
  const outOfStockCount = activeProducts.filter(p => (Number(p.stock) || 0) <= 0).length;

  return {
    activeProductsCount: activeProducts.length,
    physicalProductsCount: physicalProducts.length,
    comboCount: comboProducts.length,
    physicalUnits,
    virtualComboUnits,
    stockPinamar,
    stockMontevideo,
    unassignedBranchUnits,
    inventoryRetailValue: Number(inventoryRetailValue.toFixed(2)),
    inventoryCostValue: Number(inventoryCostValue.toFixed(2)),
    projectedProfit: Number(projectedProfit.toFixed(2)),
    projectedMarginPct,
    missingCostStockProductsCount,
    products3DCount,
    lowStockCount,
    outOfStockCount
  };
}
