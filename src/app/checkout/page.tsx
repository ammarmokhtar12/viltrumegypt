"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Lock, ChevronRight, ChevronDown, Sparkles, Copy, Clock, Package, Mail, Star, ShoppingBag, Tag } from "lucide-react";
import { useCartStore } from "@/store/cart";
import { supabase } from "@/lib/supabase";
import { formatPrice } from "@/lib/utils";
import CheckoutForm from "@/components/checkout/CheckoutForm";
import OrderPolicyCard from "@/components/checkout/OrderPolicyCard";
import PaymentUpload from "@/components/checkout/PaymentUpload";
import Image from "next/image";
import ProductImage from "@/components/products/ProductImage";
import { toast } from "sonner";
import { trackTikTokEvent } from "@/lib/tiktok";
import { trackMetaEvent } from "@/lib/meta";
import { sendOrderNotification, sendCustomerConfirmation } from "@/app/actions/notify";

export default function CheckoutPage() {
  const { items, totalPrice, clearCart } = useCartStore();
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"vodafone_cash" | "instapay">("vodafone_cash");
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState<{
    name: string;
    phone: string;
    email: string;
    city: string;
    address: string;
    referral_source: string;
    paymentMethod: "vodafone_cash" | "instapay";
  } | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [orderNumber, setOrderNumber] = useState<string | number | null>(null);
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Affiliate / Coupon system state
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    id: string;
    coupon_code: string;
    commission_percent: number;
    discount_percent?: number;
    is_special?: boolean;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  // Special hardcoded coupons (no DB lookup needed)
  const SPECIAL_COUPONS: Record<string, { discount_percent: number; commission_percent: number }> = {
    WB: { discount_percent: 5, commission_percent: 0 },
  };

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const refCode = localStorage.getItem("viltrum_ref") || (() => {
        const match = document.cookie.match(/(?:^|; )viltrum_ref=([^;]*)/);
        return match ? decodeURIComponent(match[1]) : null;
      })();

      if (refCode) {
        autoApplyCoupon(refCode);
      }
    }
  }, []);

  useEffect(() => {
    if (mounted && items.length > 0) {
      trackTikTokEvent("InitiateCheckout", {
        content_type: "product",
        contents: items.map((item) => ({
          content_id: item.product_id,
          content_type: "product",
          content_name: item.title,
          quantity: item.quantity,
          price: item.price,
        })),
        value: totalPrice(),
        currency: "EGP",
      });
      trackMetaEvent("InitiateCheckout", {
        content_type: "product",
        content_ids: items.map((item) => item.product_id),
        value: totalPrice(),
        currency: "EGP",
        contents: items.map((item) => ({ id: item.product_id, quantity: item.quantity, item_price: item.price })),
        num_items: items.reduce((sum, item) => sum + item.quantity, 0),
      });
    }
  }, [mounted]);

  const autoApplyCoupon = async (code: string) => {
    setValidatingCoupon(true);
    try {
      const cleanCode = code.trim().toUpperCase();
      const { data, error } = await supabase
        .from("influencers")
        .select("*")
        .eq("coupon_code", cleanCode)
        .eq("status", "active")
        .maybeSingle();

      if (!error && data) {
        setAppliedCoupon(data);
        setCouponCode(cleanCode);
      }
    } catch (err) {
      console.error("Failed to auto-apply referral coupon:", err);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleApplyCoupon = async (code: string) => {
    if (!code.trim()) return;
    setValidatingCoupon(true);
    setCouponError(null);
    try {
      const cleanCode = code.trim().toUpperCase();

      // Check special hardcoded coupons first
      if (SPECIAL_COUPONS[cleanCode]) {
        const special = SPECIAL_COUPONS[cleanCode];
        setAppliedCoupon({
          id: `special_${cleanCode}`,
          coupon_code: cleanCode,
          commission_percent: special.commission_percent,
          discount_percent: special.discount_percent,
          is_special: true,
        });
        toast.success(`Coupon "${cleanCode}" applied! You get ${special.discount_percent}% off.`);
        return;
      }

      const { data: influencer, error } = await supabase
        .from("influencers")
        .select("*")
        .eq("coupon_code", cleanCode)
        .eq("status", "active")
        .maybeSingle();

      if (error) {
        setCouponError("Failed to validate coupon. Please try again.");
        return;
      }

      if (!influencer) {
        setCouponError("Invalid or inactive coupon code.");
        return;
      }

      if (formData && formData.phone) {
        const cleanCustomerPhone = formData.phone.replace(/\D/g, "");
        const cleanInfluencerPhone = influencer.phone.replace(/\D/g, "");

        if (cleanCustomerPhone && cleanInfluencerPhone && cleanCustomerPhone === cleanInfluencerPhone) {
          setCouponError("You cannot use your own influencer coupon code.");
          return;
        }
      }

      setAppliedCoupon(influencer);
      toast.success(`Coupon "${cleanCode}" applied!`);
    } catch (err) {
      setCouponError("Error checking coupon code.");
      console.error(err);
    } finally {
      setValidatingCoupon(false);
    }
  };

  if (!mounted) return null;

  const handleCopyOrderNumber = () => {
    if (orderNumber) {
      navigator.clipboard.writeText(String(orderNumber));
      setCopied(true);
      toast.success("Order number copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isSuccess) {
    const contactPhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "201031429229";
    return (
      <main className="min-h-screen bg-[#fafafa] flex items-center justify-center px-6 py-16 relative overflow-hidden font-sans">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-radial from-neutral-200/40 to-transparent blur-3xl -z-10" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-radial from-neutral-200/30 to-transparent blur-3xl -z-10" />

        <div className="max-w-lg w-full bg-white border border-neutral-100 rounded-[2.5rem] p-8 md:p-12 space-y-10 shadow-[0_32px_96px_-16px_rgba(0,0,0,0.06)] relative animate-in fade-in slide-in-from-bottom-8 duration-1000">

          <div className="text-center space-y-6">
            <div className="flex justify-center">
              <div className="relative flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-neutral-100 scale-150 animate-pulse" />
                <div className="absolute inset-0 rounded-full bg-neutral-50 scale-125" />
                <div className="relative w-16 h-16 rounded-full bg-neutral-900 flex items-center justify-center text-white shadow-lg z-10">
                  <Check size={28} strokeWidth={2.5} className="animate-in zoom-in duration-500 delay-300" />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <p className="text-[10px] font-sans font-bold uppercase tracking-[0.25em] text-neutral-400">
                Fulfillment Protocol initiated
              </p>
              <h1 className="text-3xl md:text-4xl font-display text-neutral-900 tracking-tight leading-tight">
                Order Registered
              </h1>
              <p className="text-neutral-500 text-sm max-w-sm mx-auto leading-relaxed">
                Thank you. Your order has been successfully logged into the Viltrum Egypt directory.
              </p>
            </div>
          </div>

          <div className="bg-[#fcfcfd] border border-neutral-200/60 rounded-2xl p-6 relative overflow-hidden space-y-4">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-neutral-300 via-neutral-900 to-neutral-300" />

            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">Reference ID</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">Secure</span>
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <span className="text-3xl font-mono font-black text-neutral-900 tracking-wider">
                #{orderNumber}
              </span>
              <button
                onClick={handleCopyOrderNumber}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold uppercase tracking-wider text-neutral-700 hover:text-neutral-900 hover:bg-neutral-50 active:scale-95 transition-all cursor-pointer shadow-sm"
              >
                {copied ? (
                  <>
                    <Check size={14} className="text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-3 border-t border-dashed border-neutral-200 text-left">
              <p className="text-xs text-neutral-600 leading-relaxed flex items-start gap-2.5">
                <span className="text-neutral-800 text-xs font-bold leading-none">!</span>
                <span>
                  Please <strong className="text-neutral-950 font-bold">save this order number</strong>. You will need it to track your order status or request updates.
                </span>
              </p>
            </div>
          </div>

          {/* Estimated Delivery */}
          <div className="bg-emerald-50/70 border border-emerald-200/60 rounded-2xl p-5 text-center space-y-2">
            <div className="flex items-center justify-center gap-2">
              <Package size={18} className="text-emerald-700" />
              <span className="text-sm font-bold text-emerald-800">Estimated Delivery</span>
            </div>
            <p className="text-2xl font-black text-emerald-900">5 Business Days</p>
            <p className="text-xs text-emerald-700">من تاريخ تأكيد الأوردر</p>
          </div>

          <OrderPolicyCard variant="light" />

          <div className="space-y-4">
            {[
              {
                icon: <Clock size={16} />,
                title: "Logistics Contact (24 Hours)",
                desc: "Our dispatch managers will contact you within 24 hours to confirm your address and schedule delivery."
              },
              ...(customerEmail ? [{
                icon: <Mail size={16} />,
                title: "Confirmation Email Sent",
                desc: `A confirmation email with your order details has been sent to ${customerEmail}.`
              }] : []),
              {
                icon: <Sparkles size={16} />,
                title: "Quality Guaranteed",
                desc: "Every piece is inspected before dispatch. Your satisfaction is our priority."
              }
            ].map((step, idx) => (
              <div key={idx} className="flex gap-4 items-start text-left p-4 rounded-2xl hover:bg-neutral-50 transition-colors duration-300">
                <div className="w-9 h-9 rounded-xl bg-neutral-100 flex-shrink-0 flex items-center justify-center text-neutral-800 mt-0.5">
                  {step.icon}
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">{step.title}</h4>
                  <p className="text-xs text-neutral-500 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 space-y-3">
            <Link
              href="/products"
              className="w-full h-14 bg-neutral-950 text-white rounded-xl text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-neutral-800 active:scale-[0.98] transition-all flex items-center justify-center shadow-lg shadow-neutral-900/5 cursor-pointer"
            >
              Continue Shopping
            </Link>

            <a
              href={`https://wa.me/${contactPhone}?text=Hello,%20I'm%20inquiring%20about%20my%20order%20%23${orderNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-14 bg-white text-neutral-900 border border-neutral-200 rounded-xl text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-neutral-50 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              Contact Support
            </a>
          </div>

        </div>
      </main>
    );
  }

  const cartTotal = totalPrice();
  const cartItems = items;

  const FAR_CITIES = ["أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد", "مطروح", "شمال سيناء", "جنوب سيناء"];

  // Discount: special coupons use their own discount_percent, influencer coupons use 7%
  const discountPct = appliedCoupon
    ? (appliedCoupon.discount_percent ?? 7)
    : 0;
  const discountAmount = appliedCoupon ? Math.round(cartTotal * (discountPct / 100)) : 0;
  const finalTotal = cartTotal - discountAmount;

  // Free shipping when cart (after discount) >= 1000, otherwise 80 or 90 for far cities
  const effectiveTotalForShipping = finalTotal;
  const shippingFee = effectiveTotalForShipping >= 1000 ? 0 : (formData?.city && FAR_CITIES.includes(formData.city) ? 90 : 80);

  if (cartItems.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface">
        <h1 className="text-2xl font-bold text-primary mb-4">Your cart is empty</h1>
        <Link href="/products" className="btn-primary">
          Continue Shopping
        </Link>
      </div>
    );
  }

  const handleFormSubmit = (data: {
    name: string;
    phone: string;
    email: string;
    city: string;
    address: string;
    referral_source: string;
    paymentMethod: "vodafone_cash" | "instapay";
  }) => {
    setFormData(data);
  };

  const handlePaymentMethodChange = (method: "vodafone_cash" | "instapay") => {
    setPaymentMethod(method);
    trackTikTokEvent("AddPaymentInfo", {
      content_type: "product",
      contents: cartItems.map((item) => ({
        content_id: item.product_id,
        content_type: "product",
        content_name: item.title,
        quantity: item.quantity,
        price: item.price,
      })),
      value: finalTotal,
      currency: "EGP",
    });
    trackMetaEvent("AddPaymentInfo", {
      content_type: "product",
      content_ids: cartItems.map((item) => item.product_id),
      value: finalTotal,
      currency: "EGP",
      contents: cartItems.map((item) => ({ id: item.product_id, quantity: item.quantity, item_price: item.price })),
    });
  };

  const handleFinalSubmit = async () => {
    if (!formData || !formData.name || !formData.phone || !formData.city || !formData.address) {
       alert("Please fill in all contact and shipping details.");
       return;
    }
    if (formData.paymentMethod === 'instapay' && !screenshotUrl) {
       alert("Please upload your payment screenshot to proceed.");
       return;
    }

    setSubmitting(true);

    try {
      const orderItems = cartItems.map((item) => ({
        product_id: item.product_id,
        title: item.title,
        size: item.size,
        quantity: item.quantity,
        price: item.price,
        bundle_id: item.bundle_id,
        bundle_label: item.bundle_label,
      }));

      const netTotal = cartTotal - discountAmount;
      const commissionPct = appliedCoupon ? appliedCoupon.commission_percent : 0;
      const commissionAmt = appliedCoupon ? Math.round(netTotal * (commissionPct / 100) * 100) / 100 : 0;

      const { data, error } = await supabase
        .from("orders")
        .insert({
          customer_name: formData.name,
          customer_phone: formData.phone,
          customer_address: `${formData.city} - ${formData.address}`,
          payment_method: formData.paymentMethod,
          payment_screenshot_url: screenshotUrl,
          items: orderItems,
          total: finalTotal + shippingFee,
          status: "pending",
          coupon_code: appliedCoupon ? appliedCoupon.coupon_code : null,
          influencer_id: appliedCoupon ? appliedCoupon.id : null,
          discount_amount: discountAmount,
          commission_amount: commissionAmt,
          referral_source: formData.referral_source || null,
        })
        .select("id, order_number")
        .single();

      if (error) throw error;

      if (appliedCoupon) {
        const { error: commError } = await supabase
          .from("commissions")
          .insert({
            influencer_id: appliedCoupon.id,
            order_id: data.id,
            order_number: data.order_number,
            coupon_code: appliedCoupon.coupon_code,
            order_total_before_discount: cartTotal,
            discount_amount: discountAmount,
            net_amount: netTotal,
            commission_percent: commissionPct,
            commission_amount: commissionAmt,
            status: "pending"
          });

        if (commError) {
          console.error("Failed to create commission record:", commError);
        }

        document.cookie = "viltrum_ref=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
        localStorage.removeItem("viltrum_ref");
      }

      try {
        for (const item of orderItems) {
          await supabase.rpc("decrement_stock", {
            p_product_id: item.product_id,
            p_size: item.size,
            p_quantity: item.quantity,
          });
        }
      } catch (stockErr) {
        console.error("Failed to update inventory during checkout:", stockErr);
      }

      const trackingProps = {
        content_type: "product",
        contents: orderItems.map((item) => ({
          content_id: item.product_id,
          content_type: "product",
          content_name: item.title,
          quantity: item.quantity,
          price: item.price,
        })),
        value: finalTotal,
        currency: "EGP",
      };
      const userData = {
        phone: formData.phone,
      };

      trackTikTokEvent("PlaceAnOrder", trackingProps, userData, `ord_${data.order_number}_place`);
      trackTikTokEvent("Purchase", trackingProps, userData, `ord_${data.order_number}_purch`);
      trackMetaEvent("Purchase", {
        content_type: "product",
        content_ids: orderItems.map((item) => item.product_id),
        value: finalTotal,
        currency: "EGP",
        contents: orderItems.map((item) => ({ id: item.product_id, quantity: item.quantity, item_price: item.price })),
        num_items: orderItems.reduce((sum, item) => sum + item.quantity, 0),
      });

      clearCart();
      toast.success("Order Confirmed! Your package is being prepared.", {
         description: `Order #${data.order_number} has been successfully recorded.`,
         duration: 5000,
      });

      setOrderNumber(data.order_number);
      setCustomerEmail(formData.email || "");
      setIsSuccess(true);

      // Send admin notification email
      try {
        await sendOrderNotification({
          orderNumber: Number(data.order_number),
          customerName: formData.name,
          customerPhone: formData.phone,
          customerAddress: `${formData.city} - ${formData.address}`,
          paymentMethod: formData.paymentMethod,
          items: orderItems,
          total: finalTotal + shippingFee,
        });
      } catch (emailErr) {
        console.error("Failed to send admin notification email:", emailErr);
      }

      // Send customer confirmation email if email was provided
      if (formData.email) {
        try {
          await sendCustomerConfirmation({
            orderNumber: Number(data.order_number),
            customerName: formData.name,
            customerEmail: formData.email,
            customerPhone: formData.phone,
            customerAddress: `${formData.city} - ${formData.address}`,
            items: orderItems,
            total: finalTotal + shippingFee,
          });
        } catch (emailErr) {
          console.error("Failed to send customer confirmation email:", emailErr);
        }
      }

    } catch (err) {
      console.error("Order error:", err);
      alert("Failed to submit order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-background text-primary font-sans selection:bg-primary selection:text-white pb-24">
      <header className="border-b border-border-light bg-background py-4 px-6 md:px-12 flex items-center justify-between z-10 relative">
         <Link href="/" className="inline-block">
           <Image src="/viltrum-logo.png" alt="Viltrum Egypt" width={48} height={48} className="object-contain" />
         </Link>
         <Link href="/products" className="text-sm font-medium flex items-center gap-2 hover:text-accent transition-colors">
            <ArrowLeft size={16} /> Return to Cart
         </Link>
      </header>

      <div className="max-w-6xl mx-auto px-6 md:px-12 pt-8 md:pt-16">
         {/* Mobile Order Summary Accordion (Shopify Style) */}
         <div className="lg:hidden mb-6 -mx-6 sm:mx-0">
           <button
             type="button"
             onClick={() => setMobileSummaryOpen((prev) => !prev)}
             className="w-full bg-surface border-y sm:border sm:rounded-xl border-border-light px-6 py-4 flex items-center justify-between transition-colors hover:bg-surface/80"
             aria-expanded={mobileSummaryOpen}
           >
             <div className="flex items-center gap-2 text-sm font-semibold text-primary">
               <ShoppingBag size={18} className="text-accent" />
               <span>{mobileSummaryOpen ? "Hide order summary" : "Show order summary"}</span>
               <ChevronDown
                 size={16}
                 className={`text-muted transition-transform duration-300 ${
                   mobileSummaryOpen ? "rotate-180" : ""
                 }`}
               />
             </div>
             <div className="text-base font-bold text-primary tracking-tight">
               {formatPrice(finalTotal + shippingFee)}
             </div>
           </button>

           <div
             className={`transition-all duration-300 ease-in-out overflow-hidden bg-surface/50 border-b border-border-light sm:border-x sm:rounded-b-xl ${
               mobileSummaryOpen ? "max-h-[2000px] opacity-100 p-6" : "max-h-0 opacity-0 p-0 pointer-events-none"
             }`}
           >
             {/* Mobile Items List */}
             <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">
               {(() => {
                  const groupedCheckoutItems: Array<
                    | { type: "single"; item: typeof cartItems[0] }
                    | { type: "bundle"; bundleId: string; bundleLabel: string; items: typeof cartItems; price: number }
                  > = [];
                  const checkoutBundlesMap: Record<string, { bundleLabel: string; items: typeof cartItems; price: number }> = {};

                  cartItems.forEach((item) => {
                    if (item.bundle_id) {
                      if (!checkoutBundlesMap[item.bundle_id]) {
                        checkoutBundlesMap[item.bundle_id] = {
                          bundleLabel: item.bundle_label || "Bundle Offer",
                          items: [],
                          price: 0,
                        };
                      }
                      checkoutBundlesMap[item.bundle_id].items.push(item);
                      checkoutBundlesMap[item.bundle_id].price += item.price * item.quantity;
                    } else {
                      groupedCheckoutItems.push({ type: "single", item });
                    }
                  });

                  Object.entries(checkoutBundlesMap).forEach(([bundleId, data]) => {
                    groupedCheckoutItems.push({
                      type: "bundle",
                      bundleId,
                      bundleLabel: data.bundleLabel,
                      items: data.items,
                      price: data.price,
                    });
                  });

                  return groupedCheckoutItems.map((grouped) => {
                     if (grouped.type === "single") {
                        const item = grouped.item;
                        return (
                           <div key={`m-${item.product_id}-${item.size}`} className="flex items-center gap-3">
                              <div className="relative w-14 h-14 rounded-lg bg-surface border border-border-light overflow-hidden flex-shrink-0">
                                 <span className="absolute -top-1 -right-1 bg-accent text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full z-10 font-bold border-2 border-surface">
                                    {item.quantity}
                                 </span>
                                 {item.image_url ? (
                                    <ProductImage src={item.image_url} alt={item.title} fill className="object-cover" />
                                 ) : (
                                    <div className="w-full h-full bg-surface" />
                                 )}
                              </div>
                              <div className="flex-1 min-w-0">
                                 <p className="text-xs font-semibold text-primary truncate">{item.title}</p>
                                 <p className="text-[11px] text-muted mt-0.5">Size: {item.size}</p>
                              </div>
                              <div className="font-semibold text-primary text-xs">
                                 {formatPrice(item.price * item.quantity)}
                              </div>
                           </div>
                        );
                     } else {
                        return (
                           <div key={`m-${grouped.bundleId}`} className="p-3 rounded-xl bg-surface border border-border-light space-y-3 relative overflow-hidden">
                              <div className="flex justify-between items-center">
                                 <div className="flex items-center gap-1.5">
<span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />
                                    <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-accent">
                                       {grouped.bundleLabel}
                                    </span>
                                 </div>
                                 <span className="font-bold text-primary text-xs">
                                    {formatPrice(grouped.price)}
                                 </span>
                              </div>
                              <div className="space-y-2 pl-2 border-l-2 border-accent/20">
                                 {grouped.items.map((subItem, index) => (
                                    <div key={`m-${subItem.product_id}-${subItem.size}-${index}`} className="flex items-center gap-2.5">
                                       <div className="relative w-8 h-8 rounded bg-surface border border-border-light overflow-hidden flex-shrink-0">
                                          {subItem.image_url ? (
                                             <ProductImage src={subItem.image_url} alt={subItem.title} fill className="object-cover" />
                                          ) : (
                                             <div className="w-full h-full bg-surface" />
                                          )}
                                       </div>
                                       <div className="flex-1 min-w-0">
                                          <p className="text-[11px] font-semibold text-primary truncate">{subItem.title}</p>
                                          <p className="text-[9px] text-muted">Size: {subItem.size}</p>
                                       </div>
                                    </div>
                                 ))}
                              </div>
                           </div>
                        );
                     }
                  });
               })()}
             </div>

             {/* Mobile Coupon Code Input */}
             <div className="mt-6 pt-4 border-t border-border-light space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted block flex items-center gap-1">
                   <Tag size={12} /> Discount Coupon
                </label>
                <div className="flex gap-2">
                   <input
                      type="text"
                      placeholder="COUPON CODE"
                      value={couponCode}
                      onChange={(e) => {
                         setCouponCode(e.target.value);
                         setCouponError(null);
                      }}
                      disabled={!!appliedCoupon || validatingCoupon}
                      className="viltrum-input flex-1 uppercase h-10 text-xs"
                   />
                   {appliedCoupon ? (
                      <button
                         onClick={() => {
                            setAppliedCoupon(null);
                            setCouponCode("");
                            document.cookie = "viltrum_ref=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
                            localStorage.removeItem("viltrum_ref");
                            toast.info("Coupon removed.");
                         }}
                         className="px-3 h-10 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all"
                      >
                         Remove
                      </button>
                   ) : (
                      <button
                         onClick={() => handleApplyCoupon(couponCode)}
                         disabled={validatingCoupon || !couponCode.trim()}
                         className="btn-primary px-4 h-10 text-[10px] font-bold uppercase tracking-wider"
                      >
                         {validatingCoupon ? "..." : "Apply"}
                      </button>
                   )}
                </div>
                {couponError && (
                   <p className="text-xs text-red-500 font-medium">{couponError}</p>
                )}
                {appliedCoupon && (
                   <div className="flex items-center gap-2 p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs">
                      <Check size={14} strokeWidth={3} />
                      <span>Code &ldquo;{appliedCoupon.coupon_code}&rdquo; applied!</span>
                   </div>
                )}
             </div>

             {/* Mobile Cost Breakdown */}
             <div className="mt-4 space-y-2.5 pt-4 border-t border-border-light text-xs">
                <div className="flex justify-between text-secondary">
                   <span>Subtotal</span>
                   <span className="font-medium text-primary">{formatPrice(cartTotal)}</span>
                </div>
                {appliedCoupon && discountAmount > 0 && (
                   <div className="flex justify-between text-emerald-500 font-semibold">
                      <span>Coupon Discount</span>
                      <span>-{formatPrice(discountAmount)}</span>
                   </div>
                )}
                <div className="flex justify-between text-secondary">
                   <span>Shipping</span>
                   <span className="font-semibold text-primary">{formatPrice(shippingFee)}</span>
                </div>
                <div className="pt-2 border-t border-border-light flex justify-between items-baseline text-sm font-bold text-primary">
                   <span>Total</span>
                   <span className="text-xl text-primary">{formatPrice(finalTotal + shippingFee)}</span>
                </div>
             </div>
           </div>
         </div>

         <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24 relative">

            <div className="max-w-xl">

               <div className="text-xs text-muted flex items-center gap-2 mb-10">
                  <span className="font-semibold text-primary px-2 py-1 bg-primary/5 rounded-md">1. Shipping</span>
                  <ChevronRight size={12} className="text-muted" />
                  <span className="font-semibold text-muted">2. Payment</span>
                  <ChevronRight size={12} className="text-muted" />
                  <span className="font-semibold text-muted">3. Confirm</span>
               </div>

               <CheckoutForm
                  onSubmit={handleFormSubmit}
                  paymentMethod={paymentMethod}
                  onPaymentMethodChange={handlePaymentMethodChange}
               />

               <div className={`transition-all duration-500 overflow-hidden ${paymentMethod === 'instapay' ? 'max-h-[500px] opacity-100 mt-10' : 'max-h-0 opacity-0 mt-0'}`}>
                  <h2 className="text-xl font-bold text-primary mb-4">Payment Verification</h2>
                  <PaymentUpload onUploadComplete={setScreenshotUrl} uploaded={!!screenshotUrl} />
               </div>

                <div className="mt-12 pt-8 border-t border-border-light space-y-6">
                  <button
                     onClick={handleFinalSubmit}
                     disabled={submitting}
                     className="btn-primary w-full h-14 text-sm relative overflow-hidden group"
                  >
                     <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                     <span className="relative flex items-center justify-center gap-2">
                       {submitting ? "Processing Securely..." : (
                          <>
                             <Lock size={16} /> Complete Order
                          </>
                       )}
                     </span>
                  </button>

                  <div className="flex items-center justify-center gap-6 pt-4 border-t border-border-light/50">
                    <div className="flex flex-col items-center gap-1.5 opacity-60 hover:opacity-100 transition-opacity cursor-default">
                      <Lock size={20} className="text-primary" />
                      <span className="text-[9px] uppercase font-bold tracking-widest text-primary">SSL Secure</span>
                    </div>
                    <div className="w-px h-8 bg-border-light" />
                    <div className="flex flex-col items-center gap-1.5 opacity-60 hover:opacity-100 transition-opacity cursor-default">
                      <Check size={20} className="text-primary" />
                      <span className="text-[9px] uppercase font-bold tracking-widest text-primary">Quality Check</span>
                    </div>
                    <div className="w-px h-8 bg-border-light" />
                    <div className="flex flex-col items-center gap-1.5 opacity-60 hover:opacity-100 transition-opacity cursor-default">
                      <Package size={20} className="text-primary" />
                      <span className="text-[9px] uppercase font-bold tracking-widest text-primary">Fast Delivery</span>
                    </div>
                  </div>
               </div>
            </div>

            <div className="hidden lg:block lg:order-2">
               <div className="lg:sticky lg:top-10 bg-surface p-8 md:p-10 rounded-2xl border border-border-light">
                  <h3 className="font-semibold text-primary mb-6">Order Summary</h3>

                  <div className="space-y-6 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
                     {(() => {
                        const groupedCheckoutItems: Array<
                          | { type: "single"; item: typeof cartItems[0] }
                          | { type: "bundle"; bundleId: string; bundleLabel: string; items: typeof cartItems; price: number }
                        > = [];

                        const checkoutBundlesMap: Record<string, { bundleLabel: string; items: typeof cartItems; price: number }> = {};

                        cartItems.forEach((item) => {
                          if (item.bundle_id) {
                            if (!checkoutBundlesMap[item.bundle_id]) {
                              checkoutBundlesMap[item.bundle_id] = {
                                bundleLabel: item.bundle_label || "Bundle Offer",
                                items: [],
                                price: 0,
                              };
                            }
                            checkoutBundlesMap[item.bundle_id].items.push(item);
                            checkoutBundlesMap[item.bundle_id].price += item.price * item.quantity;
                          } else {
                            groupedCheckoutItems.push({ type: "single", item });
                          }
                        });

                        Object.entries(checkoutBundlesMap).forEach(([bundleId, data]) => {
                          groupedCheckoutItems.push({
                            type: "bundle",
                            bundleId,
                            bundleLabel: data.bundleLabel,
                            items: data.items,
                            price: data.price,
                          });
                        });

                        return groupedCheckoutItems.map((grouped) => {
                           if (grouped.type === "single") {
                              const item = grouped.item;
                              return (
                                 <div key={`${item.product_id}-${item.size}`} className="flex items-center gap-4">
                                    <div className="relative w-16 h-16 rounded-lg bg-white border border-border-light overflow-hidden flex-shrink-0">
                                       <span className="absolute -top-1 -right-1 bg-primary text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full z-10 font-bold border-2 border-white">
                                          {item.quantity}
                                       </span>
                                       {item.image_url ? (
                                          <ProductImage src={item.image_url} alt={item.title} fill className="object-cover" />
                                       ) : (
                                          <div className="w-full h-full bg-surface" />
                                       )}
                                    </div>
                                    <div className="flex-1">
                                       <p className="text-sm font-semibold text-primary truncate">{item.title}</p>
                                       <p className="text-xs text-muted mt-0.5">Size: {item.size}</p>
                                    </div>
                                    <div className="font-medium text-primary text-sm">
                                       {formatPrice(item.price * item.quantity)}
                                    </div>
                                 </div>
                              );
                           } else {
                              return (
                                 <div key={grouped.bundleId} className="p-4 rounded-xl bg-white border border-border-light space-y-4 relative overflow-hidden">
                                    <div className="absolute top-0 left-0 right-0 h-0.5 bg-primary" />
                                    <div className="flex justify-between items-center">
                                       <div className="flex items-center gap-2">
                                          <Sparkles size={12} className="text-primary animate-pulse" />
                                          <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-primary">
                                             {grouped.bundleLabel}
                                          </span>
                                       </div>
                                       <span className="font-bold text-primary text-sm">
                                          {formatPrice(grouped.price)}
                                       </span>
                                    </div>
                                    <div className="space-y-3 pl-3 border-l-2 border-primary/20">
                                       {grouped.items.map((subItem, index) => (
                                          <div key={`${subItem.product_id}-${subItem.size}-${index}`} className="flex items-center gap-3">
                                             <div className="relative w-10 h-10 rounded bg-surface border border-border-light overflow-hidden flex-shrink-0">
                                                {subItem.image_url ? (
                                                   <ProductImage src={subItem.image_url} alt={subItem.title} fill className="object-cover" />
                                                ) : (
                                                   <div className="w-full h-full bg-surface" />
                                                )}
                                             </div>
                                             <div className="flex-1 min-w-0">
                                                <p className="text-xs font-semibold text-primary truncate">{subItem.title}</p>
                                                <p className="text-[10px] text-muted mt-0.5">Size: {subItem.size}</p>
                                             </div>
                                          </div>
                                       ))}
                                    </div>
                                 </div>
                              );
                           }
                        });
                     })()}
                  </div>

                  {/* Coupon Code Input */}
                  <div className="mt-8 pt-6 border-t border-border-light space-y-2">
                     <label className="text-[11px] font-bold uppercase tracking-wider text-muted block">Discount Coupon</label>
                     <div className="flex gap-2">
                        <input
                           type="text"
                           placeholder="ENTER COUPON CODE"
                           value={couponCode}
                           onChange={(e) => {
                              setCouponCode(e.target.value);
                              setCouponError(null);
                           }}
                           disabled={!!appliedCoupon || validatingCoupon}
                           className="viltrum-input flex-1 uppercase h-11 text-xs"
                        />
                        {appliedCoupon ? (
                           <button
                              onClick={() => {
                                 setAppliedCoupon(null);
                                 setCouponCode("");
                                 document.cookie = "viltrum_ref=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
                                 localStorage.removeItem("viltrum_ref");
                                 toast.info("Coupon removed.");
                              }}
                              className="px-4 h-11 bg-red-500/10 hover:bg-red-500/20 text-red-600 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
                           >
                              Remove
                           </button>
                        ) : (
                           <button
                              onClick={() => handleApplyCoupon(couponCode)}
                              disabled={validatingCoupon || !couponCode.trim()}
                              className="btn-primary px-6 h-11 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                           >
                              {validatingCoupon ? "Checking..." : "Apply"}
                           </button>
                        )}
                     </div>
                     {couponError && (
                        <p className="text-xs text-red-500 font-medium animate-in fade-in slide-in-from-top-1">{couponError}</p>
                     )}
                     {appliedCoupon && (
                        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl animate-in zoom-in-95 fade-in duration-300">
                           <div className="w-8 h-8 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                              <Check size={16} strokeWidth={3} />
                           </div>
                           <div>
                              <p className="text-xs text-emerald-800 font-semibold">
                                 Code &ldquo;{appliedCoupon.coupon_code}&rdquo; applied!
                              </p>
                              <p className="text-[10px] text-emerald-600 font-medium">
                                 Discount applied to your order
                              </p>
                           </div>
                        </div>
                     )}
                  </div>

                  <div className="mt-8 space-y-4 pt-6 border-t border-border-light">
                     <div className="flex justify-between text-sm text-secondary">
                        <span>Subtotal</span>
                        <span className="font-medium text-primary">{formatPrice(cartTotal)}</span>
                     </div>
                     {appliedCoupon && discountAmount > 0 && (
                        <div className="flex justify-between text-sm text-emerald-600 font-semibold">
                           <span>Coupon Discount</span>
                           <span>-{formatPrice(discountAmount)}</span>
                        </div>
                     )}
                     <div className="flex justify-between text-sm text-secondary">
                        <span>Shipping</span>
                        <span className="font-semibold text-primary">
                          {formatPrice(shippingFee)}
                        </span>
                     </div>
                  </div>

                  <div className="mt-6 pt-6 border-t border-border-light flex justify-between items-baseline">
                     <span className="font-semibold text-primary">Total</span>
                     <div className="flex items-baseline gap-2">
                        <span className="text-xs text-muted font-medium tracking-wide">EGP</span>
                        <span className="text-3xl font-bold text-primary tracking-tight">{formatPrice(finalTotal + shippingFee)}</span>
                     </div>
                  </div>

                  {/* Customer Reviews */}
                  {(() => {
                     const allReviews = [
                        { name: "Mohamed Elakkad", text: "التصميم تحفة و أجمد خامة شوفتها يستحق كل جنيه بيتدفع", rating: 5 },
                        { name: "Elenany", text: "احسن خامه شوفتها في السوق واحسن تعامل شكرا ليكو جدا", rating: 5 },
                        { name: "Mohammed Elsayed", text: "Wow", rating: 5 },
                        { name: "Malak", text: "Perfect fit, great quality, looks the same as it does in the photo", rating: 5 },
                        { name: "Yaseen", text: "Honestly its the best compression shirt money can buy, the price and quality is super awesome", rating: 5 },
                        { name: "Kero", text: "perfect", rating: 5 },
                        { name: "Abdo Mota", text: "يجدعان جامد فشخ وربنا", rating: 5 },
                        { name: "Waterblade", text: "It doesn't nerf your physique, that's the good thing, and it gives Viltrum vibes", rating: 5 },
                        { name: "Seif Eldeeb", text: "Perfect fit, great quality, looks amazing... 100% recommend", rating: 5 },
                        { name: "Mohanad", text: "خامه تحفه تستاهل سعرها والتصميم حلو اوي وشكرا جدا علي التعامل والاحترام", rating: 5 },
                        { name: "Mohamed Samir", text: "Comfortable and fit, you actually feel like Nightwing because of details", rating: 5 },
                        { name: "Yousef Uchii", text: "خامه حلوة و تقفيل جميل الديزاين مظبوط من اجمل القطع اللي هنزل بيها الجيم", rating: 5 },
                        { name: "Mohab Thabet", text: "The quality is amazing, I love it, it's perfect for conquering planets", rating: 5 },
                        { name: "Shady Emad", text: "I conquered Earth with this", rating: 5 },
                        { name: "Shady", text: "Top quality and fits perfectly", rating: 5 },
                        { name: "Shady Emad", text: "It's perfect", rating: 5 },
                     ];
                     const seed = new Date().getDate();
                     const shuffled = [...allReviews].sort((a, b) => {
                        const ha = a.name.charCodeAt(0) * 31 + seed;
                        const hb = b.name.charCodeAt(0) * 31 + seed;
                        return (ha % 97) - (hb % 97);
                     });
                     const shown = shuffled.slice(0, 3);
                     return (
                        <div className="mt-8 pt-6 border-t border-border-light space-y-4">
                           <div className="flex items-center justify-between">
                              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">What customers say</p>
                              <div className="flex items-center gap-1">
                                 <div className="flex">{[1,2,3,4,5].map(i => <Star key={i} size={10} className="text-primary fill-primary" />)}</div>
                                 <span className="text-[10px] font-bold text-primary ml-1">4.9</span>
                                 <span className="text-[10px] text-muted ml-1">({allReviews.length})</span>
                              </div>
                           </div>
                           <div className="space-y-4">
                              {shown.map((review, i) => (
                                 <div key={i} className="flex gap-4 items-start bg-background p-4 rounded-2xl border border-border-light shadow-sm hover:border-primary/20 transition-colors">
                                    <div className="w-10 h-10 rounded-full bg-surface border border-border-light flex items-center justify-center flex-shrink-0">
                                       <span className="text-sm font-bold text-primary">{review.name[0]}</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                       <div className="flex items-center justify-between gap-2 mb-1">
                                          <span className="text-sm font-bold text-primary">{review.name}</span>
                                          <div className="flex gap-0.5">{Array.from({length: review.rating}).map((_, j) => <Star key={j} size={12} className="text-primary fill-primary" />)}</div>
                                       </div>
                                       <p className="text-sm text-secondary leading-relaxed" dir="auto">{review.text}</p>
                                    </div>
                                 </div>
                              ))}
                           </div>
                        </div>
                     );
                  })()}
               </div>
            </div>
         </div>
      </div>
    </main>
  );
}

