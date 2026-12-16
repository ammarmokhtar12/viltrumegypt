import { ShieldCheck, RefreshCw, Clock, AlertCircle } from "lucide-react";

interface OrderPolicyCardProps {
  variant?: "light" | "dark";
}

export default function OrderPolicyCard({ variant = "light" }: OrderPolicyCardProps) {
  const isLight = variant === "light";

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border p-5 text-right space-y-3.5 ${
        isLight
          ? "bg-neutral-50 border-neutral-200/80 text-neutral-800"
          : "bg-surface border-border-light text-foreground"
      }`}
    >
      <div className={`flex items-center gap-2 pb-2.5 border-b ${isLight ? "border-neutral-200" : "border-border-light"}`}>
        <ShieldCheck size={16} className={isLight ? "text-neutral-900" : "text-primary"} />
        <h3 className={`text-xs sm:text-sm font-bold ${isLight ? "text-neutral-900" : "text-foreground"}`}>
          سياسة الاستلام والاستبدال والاسترجاع
        </h3>
      </div>

      <ul className="space-y-3 text-xs leading-relaxed">
        <li className="flex items-start gap-2.5">
          <ShieldCheck size={15} className="text-emerald-600 mt-0.5 flex-shrink-0" />
          <span className={isLight ? "text-neutral-700" : "text-secondary"}>
            <strong className={isLight ? "text-neutral-950" : "text-foreground"}>المعاينة مع المندوب:</strong> متاح معاينة المنتج والتأكد منه مع المندوب وقت الاستلام.
          </span>
        </li>

        <li className="flex items-start gap-2.5">
          <RefreshCw size={15} className="text-blue-600 mt-0.5 flex-shrink-0" />
          <span className={isLight ? "text-neutral-700" : "text-secondary"}>
            <strong className={isLight ? "text-neutral-950" : "text-foreground"}>الاستبدال:</strong> الاستبدال متاح ضد عيوب الصناعة أو في حالة وجود مشكلة في المقاس.
          </span>
        </li>

        <li className="flex items-start gap-2.5">
          <Clock size={15} className="text-amber-600 mt-0.5 flex-shrink-0" />
          <span className={isLight ? "text-neutral-700" : "text-secondary"}>
            <strong className={isLight ? "text-neutral-950" : "text-foreground"}>توافر المقاسات:</strong> في حالة وجود عجز في المقاس المطلوب للاستبدال، قد يستغرق التجهيز من <strong className={isLight ? "text-neutral-950" : "text-foreground"}>7 إلى 10 أيام</strong> لحين توافر المقاس والنوع مرة أخرى، وذلك بعد عرض الاختيارات المتاحة عليك عبر <strong className={isLight ? "text-neutral-950" : "text-foreground"}>الواتساب</strong>.
          </span>
        </li>

        <li className="flex items-start gap-2.5">
          <AlertCircle size={15} className="text-red-500 mt-0.5 flex-shrink-0" />
          <span className={isLight ? "text-neutral-700" : "text-secondary"}>
            <strong className={isLight ? "text-neutral-950" : "text-foreground"}>الاسترجاع والريفاند:</strong> لا يوجد استرجاع أو استرداد للمبلغ (Refund) إلا في حالة وجود <strong className={isLight ? "text-neutral-950" : "text-foreground"}>عيوب صناعة</strong> فقط، وذلك خلال <strong className={isLight ? "text-neutral-950" : "text-foreground"}>7 أيام</strong> من الاستلام.
          </span>
        </li>
      </ul>
    </div>
  );
}
