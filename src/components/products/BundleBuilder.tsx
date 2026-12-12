"use client";

import { sortProductsWithBestSellers, isBestSeller } from "@/lib/productSorting";

// --- VILTRUM BUNDLE BUILDER V2 ---

import { useState, useEffect } from "react";
import ProductImage from "@/components/products/ProductImage";
import { Check, Plus, ShoppingBag, AlertCircle, RefreshCw, X, Clock } from "lucide-react";
import { Product, CartItem } from "@/types";
import { formatPrice } from "@/lib/utils";
import { useCartStore } from "@/store/cart";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { trackTikTokEvent } from "@/lib/tiktok";
import { trackMetaEvent } from "@/lib/meta";

interface BundleBuilderProps {
  limitedOfferProduct: Product;
  onCartOpen: () => void;
}

interface SelectedSlot {
  product: Product | null;
  size: string;
}

export default function BundleBuilder({ limitedOfferProduct, onCartOpen }: BundleBuilderProps) {
  const addBundle = useCartStore((s) => s.addBundle);

  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  // Bundle Configuration State (2-shirt bundle only)
  const [slots, setSlots] = useState<SelectedSlot[]>([
    { product: null, size: "" },
    { product: null, size: "" },
  ]);

  // Modal State for Product Selection
  const [activeSelectIndex, setActiveSelectIndex] = useState<number | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  // Fetch products and inventory
  useEffect(() => {
    async function fetchBundleData() {
      setLoading(true);
      try {
        const { data: prodData, error: prodError } = await supabase
          .from("products")
          .select("*")
          .eq("is_active", true)
          .order("created_at", { ascending: false });

        if (prodError) throw prodError;

        // Hide "LIMITED OFFER" from the selection choices
        const filteredProducts = (prodData || []).filter(
          (p: Product) => p.title.toUpperCase() !== "LIMITED OFFER"
        );
        setProducts(sortProductsWithBestSellers(filteredProducts));

        const { data: invData, error: invError } = await supabase
          .from("inventory")
          .select("product_id, size, quantity");

        if (invError) throw invError;

        const stockMap: Record<string, number> = {};
        (invData || []).forEach((row: any) => {
          stockMap[`${row.product_id}_${row.size}`] = row.quantity;
        });
        setInventory(stockMap);
      } catch (err) {
        console.error("Error fetching bundle products:", err);
        toast.error("Failed to load products for bundle builder.");
      } finally {
        setLoading(false);
      }
    }

    fetchBundleData();
  }, []);

  // Calculate remaining stock across all chosen slots
  const getAvailableStock = (productId: string, size: string, currentSlotIdx: number) => {
    const key = `${productId}_${size}`;
    const totalStock = inventory[key] || 0;

    let usedStock = 0;
    slots.forEach((slot, idx) => {
      if (idx !== currentSlotIdx && slot.product?.id === productId && slot.size === size) {
        usedStock++;
      }
    });

    return Math.max(0, totalStock - usedStock);
  };

  // Select Product for a specific slot
  const handleSelectProduct = (slotIdx: number, product: Product) => {

    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = { product, size: "" };
      return next;
    });
    setActiveSelectIndex(null); // Close the modal

    trackTikTokEvent("ViewContent", {
      content_type: "product",
      content_id: product.id,
      content_name: product.title,
      value: product.price,
      currency: "EGP",
    });
    trackMetaEvent("ViewContent", {
      content_type: "product",
      content_ids: [product.id],
      content_name: product.title,
      value: product.price,
      currency: "EGP",
    });
  };

  // Set Size for a slot
  const handleSelectSize = (slotIdx: number, size: string) => {
    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = { ...next[slotIdx], size };
      return next;
    });
  };

  const handleClearSlot = (slotIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = { product: null, size: "" };
      return next;
    });
  };

  const isBundleComplete = slots.every((s) => s.product && s.size);

  // Core Pricing Logic
  const xxxlCount = slots.filter((s) => s.size === "XXXL").length;
  const xxxlFee = xxxlCount * 50;
  const bundlePrice = 950 + xxxlFee;
  const originalPriceSum = slots.reduce((sum, s) => sum + (s.product?.price || 480) + (s.size === "XXXL" ? 50 : 0), 0);
  const discountAmount = Math.max(0, originalPriceSum - bundlePrice);

  const handleAddToCart = () => {
    if (!isBundleComplete) {
      toast.error("Please complete your bundle by selecting all products and sizes.");
      return;
    }

    setIsAdding(true);

    const bundleItems: CartItem[] = slots.map((s) => ({
      product_id: s.product!.id,
      title: s.product!.title,
      price: s.product!.price,
      size: s.size,
      quantity: 1,
      image_url: s.product!.image_url,
    }));

    const label = "Viltrum 2-Shirt Bundle";
    addBundle(bundleItems, bundlePrice, label);

    toast.success("Bundle added to cart!");
    
    trackTikTokEvent("AddToCart", {
      content_type: "product",
      content_id: limitedOfferProduct.id,
      content_name: label,
      value: bundlePrice,
      currency: "EGP",
      contents: bundleItems.map((item) => ({
        content_id: item.product_id,
        content_type: "product",
        content_name: item.title,
        quantity: 1,
        price: item.price,
      })),
    });
    trackMetaEvent("AddToCart", {
      content_type: "product",
      content_ids: bundleItems.map((item) => item.product_id),
      content_name: label,
      value: bundlePrice,
      currency: "EGP",
      contents: bundleItems.map((item) => ({ id: item.product_id, quantity: 1, item_price: item.price })),
      num_items: bundleItems.length,
    });

    setIsAdding(false);
    onCartOpen();
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs font-bold uppercase tracking-widest text-muted">Loading Archive...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#0a0a0a] via-[#0d1a2e] to-[#1a0a0e] text-white border border-accent-blue/20 p-6 rounded-2xl relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 left-0 right-0 h-0.5 accent-line" />
        <div className="absolute top-0 right-0 w-48 h-48 bg-accent-blue/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-accent/10 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2 pointer-events-none" />
        <div className="space-y-1.5 z-10 text-center relative">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-accent-blue">Viltrum Armory</p>
          <p className="text-lg font-display text-white tracking-wide">Assemble your hero compression set</p>
          <p className="text-[11px] text-white/60">Choose any T-shirts from our active inventory.</p>
        </div>
      </div>

      {/* Bundle Offer */}
      <div className="bg-surface border border-accent/20 rounded-2xl p-6 text-center space-y-3">
        <span className="inline-block text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full uppercase tracking-wider">Bundle Offer</span>
        <h3 className="text-xl font-display font-bold text-foreground">اختار أي 2 تيشرت بـ 950 EGP</h3>
        <p className="text-xs text-secondary">بدل ما تدفع 1,060 EGP — وفر 110 EGP</p>
      </div>

      {/* Slots Selection */}
      <div className="space-y-6">
        <div className="flex justify-between items-baseline">
          <div className="flex items-baseline gap-2">
            <span className="text-[10px] font-bold text-primary bg-primary/5 px-2.5 py-1 rounded-md uppercase tracking-wider">Step 1</span>
            <h2 className="text-2xl font-display text-foreground">Configure T-Shirts</h2>
          </div>
          <span className="text-xs text-muted uppercase tracking-widest font-semibold">
            {slots.filter((s) => s.product && s.size).length} of 2 Configured
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {slots.map((slot, index) => {
            const hasProduct = !!slot.product;

            return (
              <div
                key={index}
                onClick={() => !hasProduct && setActiveSelectIndex(index)}
                className={`relative rounded-2xl border p-5 transition-all duration-400 flex flex-col justify-between min-h-[240px] ${
                  hasProduct
                    ? "border-accent bg-surface ring-1 ring-primary/5 shadow-sm"
                    : "border-border-light bg-surface hover:border-muted hover:bg-background cursor-pointer hover:shadow-md"
                }`}
              >
                <div className="flex justify-between items-center mb-4">
                  <span className={`text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-md bg-accent text-white`}>
                    Slot {index + 1}
                  </span>
                  
                  {hasProduct && (
                    <button
                      onClick={(e) => handleClearSlot(index, e)}
                      className="text-muted hover:text-red-500 p-1.5 rounded-full hover:bg-black/5 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {slot.product ? (
                  <div className="flex gap-4 items-start flex-1">
                    <div className="relative w-16 h-20 rounded-xl overflow-hidden bg-surface border border-border-light flex-shrink-0">
                      {slot.product.image_url && (
                        <ProductImage src={slot.product.image_url} alt={slot.product.title} fill className="object-cover" sizes="64px" />
                      )}
                    </div>
                    <div className="space-y-3 flex-1 min-w-0">
                      <div>
                        <h4 className="text-sm font-semibold text-primary truncate leading-tight">{slot.product.title}</h4>
                      </div>
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-bold uppercase tracking-widest text-muted block">Select Size:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(() => {
                            const rawSizes = slot.product.sizes || ["S", "M", "L", "XL", "XXL"];
                            const slotSizes = rawSizes.includes("XXXL") ? rawSizes : [...rawSizes, "XXXL"];
                            return slotSizes.map((sz) => {
                              const availableStock = getAvailableStock(slot.product!.id, sz, index);
                              const isOutOfStock = sz !== "XXXL" && availableStock <= 0;
                              return (
                                <button
                                  key={sz}
                                  disabled={isOutOfStock}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectSize(index, sz);
                                  }}
                                  className={`text-[10px] font-bold px-2.5 py-1.5 rounded-lg border transition-all ${
                                    slot.size === sz
                                      ? "bg-accent text-white border-accent shadow-sm"
                                      : isOutOfStock
                                      ? "bg-surface border-border-light text-muted/30 cursor-not-allowed line-through"
                                      : "bg-surface border-border-light hover:border-secondary"
                                  }`}
                                >
                                  {sz}
                                </button>
                              );
                            });
                          })()}
                        </div>
                        {slot.size === "XXXL" && (
                          <div dir="rtl" className="mt-2 rounded-xl border border-amber-500/25 bg-zinc-900/90 p-2.5 flex items-start gap-2">
                            <Clock size={12} className="text-amber-400 mt-0.5 flex-shrink-0" />
                            <p className="text-[10px] text-zinc-300 leading-relaxed">
                              مقاس <span className="font-bold text-white">XXXL</span> بيتعمل بالطلب (ممكن يتأخر شوية) وبيزيد <span className="font-bold text-amber-400">+50 ج.م</span> رسوم ديزاينر للتيشرت (100 ج.م للقطعتين).
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-muted/30 rounded-xl bg-surface/50">
                    <Plus size={20} className="text-muted/60 mb-2" />
                    <p className="text-xs font-semibold text-primary">Select T-Shirt</p>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-border-light flex justify-between items-center text-[10px] font-semibold tracking-wider uppercase">
                  <span className="text-muted">Status:</span>
                  {slot.product ? (
                    slot.size ? (
                      <span className="text-emerald-400 flex items-center gap-1 font-extrabold">
                        <Check size={10} strokeWidth={3} /> Configured ({slot.size})
                      </span>
                    ) : (
                      <span className="text-amber-600 animate-pulse font-extrabold">Needs Size Selection</span>
                    )
                  ) : (
                    <span className="text-muted font-bold">Unselected</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Catalog Selector Modal */}
      {activeSelectIndex !== null && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setActiveSelectIndex(null)}
        >
          <div
            className="bg-[#0f0f0f] rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-white/8 animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between shrink-0">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-red-400">Slot {activeSelectIndex! + 1}</p>
                <h3 className="text-base font-bold text-white mt-0.5">Choose Your T-Shirt</h3>
              </div>
              <button
                onClick={() => setActiveSelectIndex(null)}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Grid */}
            <div className="p-4 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {products.map((p) => {
                  const hasSizesAvailable = p.sizes?.some((sz) => getAvailableStock(p.id, sz, activeSelectIndex!) > 0);
                  const isDisabled = !hasSizesAvailable;
                  const isCurrentlySelected = slots[activeSelectIndex!]?.product?.id === p.id;

                  return (
                    <div
                      key={p.id}
                      onClick={() => !isDisabled && handleSelectProduct(activeSelectIndex!, p)}
                      className={`group relative flex flex-col rounded-2xl border overflow-hidden transition-all duration-200 ${
                        isCurrentlySelected
                          ? "border-red-500 ring-2 ring-red-500/40 shadow-lg shadow-red-500/10"
                          : isDisabled
                          ? "border-white/5 opacity-40 grayscale cursor-not-allowed"
                          : "border-white/8 cursor-pointer hover:border-white/20 hover:shadow-xl hover:shadow-black/50"
                      }`}
                    >
                      {/* Image */}
                      <div className="relative aspect-[3/4] bg-zinc-900 overflow-hidden">
                        {p.image_url ? (
                          <ProductImage
                            src={p.image_url}
                            alt={p.title}
                            fill
                            className={`object-cover transition-transform duration-500 ${!isDisabled ? "group-hover:scale-105" : ""}`}
                            sizes="(max-width: 640px) 50vw, 33vw"
                          />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center bg-zinc-800">
                            <span className="text-zinc-600 text-xs">No Image</span>
                          </div>
                        )}

                        {/* Gradient overlay */}
                        {!isDisabled && (
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        )}

                        {isBestSeller(p.title) && (
                          <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm text-zinc-900 text-[8px] font-medium px-2 py-0.5 rounded z-10">
                            Best Seller
                          </div>
                        )}
                        {/* Selected checkmark */}
                        {isCurrentlySelected && (
                          <div className="absolute top-2 right-2 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center shadow-lg">
                            <Check size={12} strokeWidth={3} className="text-white" />
                          </div>
                        )}

                        {/* Out of stock overlay */}
                        {!hasSizesAvailable && (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <span className="text-zinc-400 text-[9px] font-bold uppercase tracking-widest">Out of Stock</span>
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="p-3 bg-zinc-900/80">
                        <h4 className="text-xs font-bold text-white uppercase truncate leading-tight">{p.title}</h4>
                        <p className="text-[11px] font-semibold text-zinc-400 mt-0.5">{formatPrice(p.price)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer hint */}
            <div className="px-5 py-3 border-t border-white/5 shrink-0">
              <p className="text-[10px] text-zinc-600 text-center">اضغط على أي منتج لاختياره في هذا الـ Slot</p>
            </div>
          </div>
        </div>
      )}

      {/* Cart Summary */}
      <div className="border-t border-border-light bg-surface p-6 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-inner">
        <div className="space-y-2 text-center md:text-left">
          <p className="text-[10px] font-bold text-muted uppercase tracking-[0.2em]">Summary</p>
          <div className="flex items-center gap-3 justify-center md:justify-start flex-wrap">
            <span className="text-xl font-bold text-primary">{formatPrice(bundlePrice)}</span>
            {isBundleComplete && (
              <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md uppercase tracking-wider">
                Saved {formatPrice(discountAmount)}
              </span>
            )}
          </div>
        </div>

        <button
          onClick={handleAddToCart}
          disabled={isAdding}
          className={`w-full md:w-auto min-w-[280px] h-16 flex items-center justify-center gap-3 rounded-2xl text-xs font-bold uppercase tracking-[0.2em] transition-all duration-500 shadow-xl ${
            isBundleComplete
              ? "bg-accent text-white hover:opacity-95 shadow-accent/10 hover:shadow-accent/20 scale-[1.02] cursor-pointer"
              : "bg-surface border border-border-light text-muted/60 cursor-pointer"
          }`}
        >
          {isAdding ? <RefreshCw className="h-4 w-4 animate-spin" /> : isBundleComplete ? <><ShoppingBag size={16} /> Add Bundle To Cart</> : <><AlertCircle size={16} /> Complete Selection</>}
        </button>
      </div>
    </div>
  );
}
