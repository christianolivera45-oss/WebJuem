import React, { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Order, Product } from "../types";
import {
  buildProductLookup,
  getOrderReturnedQtyByIndex,
  isMercadoLibreChannel,
  resolveOrderItemUnitCost
} from "../utils/finance";
import { RotateCcw, X, AlertTriangle, Package, Check, AlertCircle } from "lucide-react";

interface OrderReturnModalProps {
  order: Order;
  products: Product[];
  historicalProductCosts?: Record<string, any>;
  authToken?: string;
  onClose: () => void;
  onReturnSuccess: (payload: {
    order?: Order;
    state?: any;
    message?: string;
  }) => void;
}

const formatUYU = (val: number): string => {
  const num = Number(val || 0);
  const hasDecimals = Math.abs(num - Math.round(num)) > 0.004;
  return num.toLocaleString("es-AR", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2
  });
};

const QUICK_REASONS = [
  "Devolución Mercado Libre",
  "Producto con defecto / garantía",
  "Cambio o arrepentimiento del comprador",
  "Error de envío / logística"
];

export const OrderReturnModal: React.FC<OrderReturnModalProps> = ({
  order,
  products,
  historicalProductCosts,
  authToken,
  onClose,
  onReturnSuccess
}) => {
  const backdropMouseDownRef = useRef(false);
  const productLookup = useMemo(
    () => buildProductLookup(products, historicalProductCosts),
    [products, historicalProductCosts]
  );

  const itemsList = useMemo(() => order.items || [], [order.items]);
  const alreadyReturnedByIdx = useMemo(
    () => getOrderReturnedQtyByIndex(order),
    [order]
  );

  const isML = isMercadoLibreChannel(order.canal);
  const isMP = (order.paymentMethod || "").toLowerCase().includes("mercado") || Number(order.paymentFee || 0) > 0;
  const hasPlatformCharges = isML || isMP;

  const [itemSelections, setItemSelections] = useState<Array<{ qty: number; restocked: boolean }>>(() =>
    itemsList.map((it, idx) => {
      const origQty = Math.max(1, Number(it.quantity) || 1);
      const remaining = Math.max(0, origQty - (alreadyReturnedByIdx[idx] || 0));
      return {
        qty: remaining, // Default: return all remaining units (1 click for total return!)
        restocked: true
      };
    })
  );

  const [depositoDestino, setDepositoDestino] = useState<"Pinamar" | "Montevideo">(
    order.depositoOrigen === "Montevideo" ? "Montevideo" : "Pinamar"
  );
  const [reason, setReason] = useState<string>(isML ? "Devolución Mercado Libre" : "");
  const [notes, setNotes] = useState<string>("");
  const [retainPlatformFees, setRetainPlatformFees] = useState<boolean>(true);
  const [extraReturnShippingCost, setExtraReturnShippingCost] = useState<string>("0");
  const [refundedShippingInput, setRefundedShippingInput] = useState<string>("0");
  const [refundedCommissionInput, setRefundedCommissionInput] = useState<string>("0");
  const [refundedMlShippingInput, setRefundedMlShippingInput] = useState<string>("0");
  const [refundedPaymentFeeInput, setRefundedPaymentFeeInput] = useState<string>("0");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isSubmitting, onClose]);

  const preview = useMemo(() => {
    const origProductNet = Math.max(
      0,
      Number(order.subtotal || 0) - Number(order.discountAmount || 0) + Number(order.surchargeAmount || 0)
    );
    const prevRefundedProd = (order.returns || []).reduce(
      (acc, r) => acc + Math.max(0, Number(r.refundedProductAmount || 0)),
      0
    );
    const remainingProductNet = Math.max(0, Number((origProductNet - prevRefundedProd).toFixed(2)));

    const origShipping = Number(order.shippingCost || 0);
    const prevRefundedShip = (order.returns || []).reduce(
      (acc, r) => acc + Math.max(0, Number(r.refundedShippingAmount || 0)),
      0
    );
    const remainingShipping = Math.max(0, Number((origShipping - prevRefundedShip).toFixed(2)));

    let selectedUnits = 0;
    let restockedUnits = 0;
    let damagedUnits = 0;
    let damagedCost = 0;
    let origComisionML = 0;

    const isTotalAfterThis = itemsList.every((it, idx) => {
      const origQty = Math.max(1, Number(it.quantity) || 1);
      const already = alreadyReturnedByIdx[idx] || 0;
      const sel = itemSelections[idx]?.qty || 0;
      return already + sel >= origQty;
    });

    itemsList.forEach((it, idx) => {
      const origQty = Math.max(1, Number(it.quantity) || 1);
      const sel = itemSelections[idx] || { qty: 0, restocked: true };
      const costInfo = resolveOrderItemUnitCost(it, productLookup);

      if (sel.qty > 0) {
        selectedUnits += sel.qty;
        if (sel.restocked) {
          restockedUnits += sel.qty;
        } else {
          damagedUnits += sel.qty;
          damagedCost += sel.qty * costInfo.unitCost;
        }
      }

      if (isML) {
        const prod = it.productId ? productLookup.get(String(it.productId)) : undefined;
        const commUnit = it.comisionML !== undefined && it.comisionML !== null
          ? Number(it.comisionML)
          : Number(prod?.comisionML || 0);
        origComisionML += origQty * commUnit;
      }
    });

    let refundedProductAmount = 0;
    if (selectedUnits > 0) {
      if (isTotalAfterThis) {
        refundedProductAmount = remainingProductNet;
      } else {
        const subNum = Number(order.subtotal || 0);
        const scale = subNum > 0 ? origProductNet / subNum : 1;
        const raw = itemsList.reduce((acc, it, idx) => {
          const q = itemSelections[idx]?.qty || 0;
          return acc + q * Number(it.unitPrice || 0) * scale;
        }, 0);
        refundedProductAmount = Math.min(remainingProductNet, Number(raw.toFixed(2)));
      }
    }

    const refundedShippingAmount = isTotalAfterThis
      ? remainingShipping
      : Math.min(remainingShipping, Math.max(0, Number(refundedShippingInput) || 0));

    const origMlShippingFee = isML ? Number(order.mlShippingFee || 0) : 0;
    const origPaymentFee = Number(order.paymentFee || 0);

    const prevRefComm = (order.returns || []).reduce((a, r) => a + Number(r.refundedCommissionAmount || 0), 0);
    const prevRefMlShip = (order.returns || []).reduce((a, r) => a + Number(r.refundedMlShippingFeeAmount || 0), 0);
    const prevRefPayFee = (order.returns || []).reduce((a, r) => a + Number(r.refundedPaymentFeeAmount || 0), 0);

    const remComisionML = Math.max(0, origComisionML - prevRefComm);
    const remMlShipping = Math.max(0, origMlShippingFee - prevRefMlShip);
    const remPaymentFee = Math.max(0, origPaymentFee - prevRefPayFee);

    const refComm = retainPlatformFees ? 0 : Math.min(remComisionML, Math.max(0, Number(refundedCommissionInput) || 0));
    const refMlShip = retainPlatformFees ? 0 : Math.min(remMlShipping, Math.max(0, Number(refundedMlShippingInput) || 0));
    const refPayFee = retainPlatformFees ? 0 : Math.min(remPaymentFee, Math.max(0, Number(refundedPaymentFeeInput) || 0));

    const nonRefundedComisionML = Math.max(0, remComisionML - refComm);
    const nonRefundedMlShipping = Math.max(0, remMlShipping - refMlShip);
    const nonRefundedPaymentFee = Math.max(0, remPaymentFee - refPayFee);
    const totalRetainedFees = Number((nonRefundedComisionML + nonRefundedMlShipping + nonRefundedPaymentFee).toFixed(2));
    const extraShipLoss = Math.max(0, Number(extraReturnShippingCost) || 0);

    // Remaining profit if partial, or exact loss if total
    let remainingRev = isTotalAfterThis ? 0 : Math.max(0, remainingProductNet - refundedProductAmount);
    let remainingCmv = 0;
    itemsList.forEach((it, idx) => {
      const origQty = Math.max(1, Number(it.quantity) || 1);
      const already = alreadyReturnedByIdx[idx] || 0;
      const sel = itemSelections[idx]?.qty || 0;
      const rem = Math.max(0, origQty - already - sel);
      if (rem > 0) {
        remainingCmv += rem * resolveOrderItemUnitCost(it, productLookup).unitCost;
      }
    });
    const prevDamaged = (order.returns || []).reduce((a, r) => a + Number(r.damagedMerchandiseCost || 0), 0);
    const prevExtra = (order.returns || []).reduce((a, r) => a + Number(r.extraReturnShippingCost || 0), 0);
    const resultingOrderNetProfit = Number(
      (remainingRev - remainingCmv - prevDamaged - damagedCost - totalRetainedFees - prevExtra - extraShipLoss).toFixed(2)
    );

    return {
      selectedUnits,
      restockedUnits,
      damagedUnits,
      damagedCost: Number(damagedCost.toFixed(2)),
      isTotalAfterThis,
      refundedProductAmount,
      refundedShippingAmount,
      remainingShipping,
      remComisionML,
      remMlShipping,
      remPaymentFee,
      totalRetainedFees,
      extraShipLoss,
      resultingOrderNetProfit
    };
  }, [
    order,
    itemsList,
    alreadyReturnedByIdx,
    itemSelections,
    productLookup,
    isML,
    retainPlatformFees,
    extraReturnShippingCost,
    refundedShippingInput,
    refundedCommissionInput,
    refundedMlShippingInput,
    refundedPaymentFeeInput
  ]);

  const handleSelectAll = () => {
    setItemSelections(
      itemsList.map((it, idx) => ({
        qty: Math.max(0, Math.max(1, Number(it.quantity) || 1) - (alreadyReturnedByIdx[idx] || 0)),
        restocked: true
      }))
    );
  };

  const handleClearAll = () => {
    setItemSelections(itemsList.map(() => ({ qty: 0, restocked: true })));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (preview.selectedUnits <= 0) {
      setErrorMsg("Debes seleccionar al menos 1 unidad para devolver.");
      return;
    }
    if (!reason.trim()) {
      setErrorMsg("Indica el motivo de la devolución.");
      return;
    }

    const payloadItems = itemsList
      .map((it, idx) => ({
        orderItemId: it.id,
        orderItemIndex: idx,
        quantityReturned: itemSelections[idx]?.qty || 0,
        restocked: itemSelections[idx]?.restocked !== false
      }))
      .filter(it => it.quantityReturned > 0);

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/return`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken || localStorage.getItem("apex_admin_token") || ""}`
        },
        body: JSON.stringify({
          reason: reason.trim(),
          notes: notes.trim(),
          depositoDestino,
          retainPlatformFees,
          extraReturnShippingCost: Math.max(0, Number(extraReturnShippingCost) || 0),
          refundedShippingAmount: preview.refundedShippingAmount,
          refundedCommissionAmount: retainPlatformFees ? 0 : Math.max(0, Number(refundedCommissionInput) || 0),
          refundedMlShippingFeeAmount: retainPlatformFees ? 0 : Math.max(0, Number(refundedMlShippingInput) || 0),
          refundedPaymentFeeAmount: retainPlatformFees ? 0 : Math.max(0, Number(refundedPaymentFeeInput) || 0),
          items: payloadItems
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "No se pudo registrar la devolución.");
      }
      onReturnSuccess(data);
    } catch (err: any) {
      setErrorMsg(err.message || "Error de conexión al registrar la devolución.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-zinc-800 bg-zinc-900/50 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 shrink-0">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Registrar Devolución / Nota de Crédito
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5 tabular-nums">
                <span className="font-mono font-semibold text-zinc-200">#{order.id.substring(0, 8).toUpperCase()}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{order.customerName}</span>
                <span aria-hidden="true">·</span>
                <span>{order.canal || "Web"}</span>
                <span aria-hidden="true">·</span>
                <span>{order.depositoOrigen || "Pinamar"}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 flex items-center gap-2.5 font-semibold">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Items Selection */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-zinc-100 flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-indigo-400" />
                  <span>Artículos a devolver</span>
                </h4>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Elige qué unidades vuelven y si ingresan en condiciones de venta al depósito.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Devolver todo
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-zinc-900/30 overflow-hidden">
              {itemsList.map((it, idx) => {
                const origQty = Math.max(1, Number(it.quantity) || 1);
                const already = alreadyReturnedByIdx[idx] || 0;
                const remaining = Math.max(0, origQty - already);
                const sel = itemSelections[idx] || { qty: 0, restocked: true };
                const unitCost = resolveOrderItemUnitCost(it, productLookup).unitCost;

                return (
                  <div key={it.id || idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="font-bold text-zinc-100 truncate">{it.productName}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 tabular-nums">
                        {it.sku && <span>SKU: {it.sku}</span>}
                        {(it.sizeSelected || it.colorSelected) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{[it.sizeSelected, it.colorSelected].filter(Boolean).join(" / ")}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-zinc-300">P. venta: $ {formatUYU(it.unitPrice)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Costo u.: $ {formatUYU(unitCost)}</span>
                        {already > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400 font-semibold">Ya devueltas: {already}/{origQty}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-zinc-400">Cant.</span>
                        <input
                          type="number"
                          min={0}
                          max={remaining}
                          disabled={remaining === 0}
                          value={sel.qty}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(remaining, Math.floor(Number(e.target.value) || 0)));
                            setItemSelections(prev =>
                              prev.map((row, i) => (i === idx ? { ...row, qty: val } : row))
                            );
                          }}
                          className="w-16 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-mono font-bold text-center focus:outline-none focus:border-indigo-500 disabled:opacity-40"
                        />
                        <span className="text-[11px] text-zinc-500 font-mono">/ {remaining}</span>
                      </div>

                      {sel.qty > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setItemSelections(prev =>
                              prev.map((row, i) => (i === idx ? { ...row, restocked: !row.restocked } : row))
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            sel.restocked
                              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                              : "bg-rose-500/15 border-rose-500/35 text-rose-300"
                          }`}
                        >
                          {sel.restocked ? "Reintegrar al stock (+)" : "Dañado / pérdida (sin stock)"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mercado Libre / Mercado Pago Non-Refunded Charges Rule */}
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-amber-200">
                  Cargos y descuentos retenidos ({isML ? "Mercado Libre" : isMP ? "Mercado Pago" : order.canal || "Canal"})
                </h4>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  {hasPlatformCharges
                    ? "En devoluciones de Mercado Libre / Mercado Pago, los cargos por venta, envío o financiación descontados originalmente no son devueltos al vendedor y permanecen como pérdida neta de la operación."
                    : "Si hubo comisiones o gastos bancarios no recuperables, quedarán contabilizados como costo de la operación."}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={retainPlatformFees}
                onChange={(e) => {
                  const nextRetain = e.target.checked;
                  setRetainPlatformFees(nextRetain);
                  if (!nextRetain) {
                    if (Number(refundedCommissionInput || 0) === 0 && preview.remComisionML > 0) {
                      setRefundedCommissionInput(String(preview.remComisionML));
                    }
                    if (Number(refundedMlShippingInput || 0) === 0 && preview.remMlShipping > 0) {
                      setRefundedMlShippingInput(String(preview.remMlShipping));
                    }
                    if (Number(refundedPaymentFeeInput || 0) === 0 && preview.remPaymentFee > 0) {
                      setRefundedPaymentFeeInput(String(preview.remPaymentFee));
                    }
                  }
                }}
                className="h-4 w-4 rounded border-zinc-600 bg-zinc-950 accent-amber-500 cursor-pointer"
              />
              <span className="font-semibold text-zinc-100">
                La plataforma NO devuelve comisiones ni descuentos cobrados (desmarcar si Mercado Pago anuló el cargo por venta)
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 tabular-nums">
              <div className="p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800">
                <span className="text-[10px] text-zinc-400 block">Comisión ML original</span>
                <span className="font-mono font-bold text-amber-300">$ {formatUYU(preview.remComisionML)}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800">
                <span className="text-[10px] text-zinc-400 block">Mercado Envíos descontado</span>
                <span className="font-mono font-bold text-amber-300">$ {formatUYU(preview.remMlShipping)}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800">
                <span className="text-[10px] text-zinc-400 block">Cargos Mercado Pago</span>
                <span className="font-mono font-bold text-amber-300">$ {formatUYU(preview.remPaymentFee)}</span>
              </div>
            </div>

            {!retainPlatformFees && (preview.remComisionML > 0 || preview.remMlShipping > 0 || preview.remPaymentFee > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">Comisión ML reintegrada ($)</label>
                  <input
                    type="number"
                    min={0}
                    max={preview.remComisionML}
                    step="0.01"
                    value={refundedCommissionInput}
                    onChange={(e) => setRefundedCommissionInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">Envío ML reintegrado ($)</label>
                  <input
                    type="number"
                    min={0}
                    max={preview.remMlShipping}
                    step="0.01"
                    value={refundedMlShippingInput}
                    onChange={(e) => setRefundedMlShippingInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">Cargo MP reintegrado ($)</label>
                  <input
                    type="number"
                    min={0}
                    max={preview.remPaymentFee}
                    step="0.01"
                    value={refundedPaymentFeeInput}
                    onChange={(e) => setRefundedPaymentFeeInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Warehouse, Extra Return Cost & Reason */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
                Depósito de reingreso de mercadería
              </label>
              <select
                value={depositoDestino}
                onChange={(e) => setDepositoDestino(e.target.value as "Pinamar" | "Montevideo")}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 font-semibold focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="Pinamar">Pinamar</option>
                <option value="Montevideo">Montevideo</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
                Costo extra de envío / flete de devolución ($)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={extraReturnShippingCost}
                onChange={(e) => setExtraReturnShippingCost(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-white font-mono font-bold focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">
                Opcional: si Mercado Libre o cadetería te cobró el flete de retorno aparte.
              </p>
            </div>

            {!preview.isTotalAfterThis && preview.remainingShipping > 0 && (
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
                  Envío cobrado al cliente que se reembolsa ($) — Máx. $ {formatUYU(preview.remainingShipping)}
                </label>
                <input
                  type="number"
                  min={0}
                  max={preview.remainingShipping}
                  step="0.01"
                  value={refundedShippingInput}
                  onChange={(e) => setRefundedShippingInput(e.target.value)}
                  className="w-full sm:w-64 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-white font-mono font-bold focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-bold text-zinc-300 block">
              Motivo de la devolución <span className="text-rose-400">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    reason === r
                      ? "bg-indigo-600/25 border-indigo-500/50 text-indigo-200"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Devolución Mercado Libre - reclamo comprador"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white font-semibold focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-zinc-300 block mb-1.5">
              Observaciones adicionales (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="N° de reclamo en Mercado Libre, estado del empaque, comentarios internos..."
              className="w-full px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          {/* Live Financial Impact Preview */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/60 space-y-2.5 tabular-nums">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="font-bold text-zinc-200">
                Resumen de impacto ({preview.isTotalAfterThis ? "Devolución total" : "Devolución parcial"})
              </span>
              <span className="text-[11px] text-zinc-400">
                Stock a reintegrar: <strong className="text-emerald-400 font-mono">+{preview.restockedUnits} u.</strong>
                {preview.damagedUnits > 0 && (
                  <>
                    {" · "}Dañadas: <strong className="text-rose-400 font-mono">{preview.damagedUnits} u.</strong>
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
              <div>
                <span className="text-zinc-400 block">Facturación devuelta</span>
                <span className="font-mono font-bold text-white">-$ {formatUYU(preview.refundedProductAmount)}</span>
              </div>
              <div>
                <span className="text-zinc-400 block">Cargos ML/MP retenidos</span>
                <span className="font-mono font-bold text-amber-300">-$ {formatUYU(preview.totalRetainedFees)}</span>
              </div>
              <div>
                <span className="text-zinc-400 block">Flete dev. + Daños</span>
                <span className="font-mono font-bold text-rose-300">
                  -$ {formatUYU(preview.extraShipLoss + preview.damagedCost)}
                </span>
              </div>
              <div>
                <span className="text-zinc-400 block">Resultado neto factura</span>
                <span
                  className={`font-mono font-black text-sm ${
                    preview.resultingOrderNetProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  $ {formatUYU(preview.resultingOrderNetProfit)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-semibold cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || preview.selectedUnits <= 0}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Check className="h-4 w-4" />
              <span>
                {isSubmitting
                  ? "Procesando devolución..."
                  : preview.isTotalAfterThis
                  ? "Confirmar Devolución Total"
                  : "Confirmar Devolución Parcial"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
