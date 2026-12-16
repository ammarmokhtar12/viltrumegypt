"use client";

import { useState } from "react";
import { Ruler, CheckCircle2 } from "lucide-react";
import gsap from "gsap";

const SIZE_LADDER = ["S", "M", "L", "XL", "XXL", "XXXL"] as const;

interface SizeRecommendation {
  fitSize: string;
  longerSize: string | null;
}

interface SizeRecommenderProps {
  onSelectSize?: (size: string) => void;
}

export default function SizeRecommender({ onSelectSize }: SizeRecommenderProps) {
  const [weight, setWeight] = useState<string>("");
  const [height, setHeight] = useState<string>("");
  const [result, setResult] = useState<SizeRecommendation | "error" | null>(null);

  const calculateSize = () => {
    const w = parseFloat(weight);
    const h = parseFloat(height);

    if (isNaN(w) || isNaN(h) || w <= 0 || h <= 0) {
      setResult("error");
      return;
    }

    let sizeIdx = 2; // Default L

    if (w < 50) {
      sizeIdx = 0; // S
    } else if (w <= 63 && h <= 170) {
      sizeIdx = 1; // M
    } else if (w <= 73 && h <= 180) {
      sizeIdx = 2; // L
    } else if (w <= 85) {
      sizeIdx = 3; // XL
    } else if (w <= 95) {
      sizeIdx = 4; // XXL
    } else {
      sizeIdx = 5; // XXXL
    }

    const fitSize = SIZE_LADDER[sizeIdx];
    const longerSize = sizeIdx < SIZE_LADDER.length - 1 ? SIZE_LADDER[sizeIdx + 1] : null;

    setResult({ fitSize, longerSize });

    setTimeout(() => {
      gsap.fromTo(
        ".result-box",
        { opacity: 0, y: 10, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: "power2.out" }
      );
    }, 30);
  };

  return (
    <div dir="rtl" className="w-full p-4 sm:p-5 rounded-xl bg-surface border border-border-light shadow-sm flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary">
            <Ruler size={13} />
          </div>
          <div>
            <h3 className="font-bold text-foreground text-xs sm:text-sm">اعرف مقاسك بالظبط</h3>
            <p className="text-[10px] text-muted">ادخل وزنك وطولك وهنرشحلك الأنسب ليك</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap sm:flex-nowrap gap-2.5 items-end">
        <div className="flex-1 min-w-[110px]">
          <label className="text-[10px] font-bold text-muted block mb-1">الوزن (كجم)</label>
          <input
            type="number"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="مثال: 75"
            className="w-full bg-background border border-border-light rounded-lg px-3 py-2 text-sm sm:text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
          />
        </div>
        <div className="flex-1 min-w-[110px]">
          <label className="text-[10px] font-bold text-muted block mb-1">الطول (سم)</label>
          <input
            type="number"
            value={height}
            onChange={(e) => setHeight(e.target.value)}
            placeholder="مثال: 175"
            className="w-full bg-background border border-border-light rounded-lg px-3 py-2 text-sm sm:text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
          />
        </div>
        <button
          type="button"
          onClick={calculateSize}
          className="w-full sm:w-auto bg-foreground text-background font-bold text-xs px-5 py-2.5 h-[38px] rounded-lg hover:bg-foreground/90 transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
        >
          احسب المقاس
        </button>
      </div>

      {result && result !== "error" && (
        <div className="result-box grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Option 1: Fit & Compression */}
          <button
            type="button"
            onClick={() => onSelectSize?.(result.fitSize)}
            className={`text-right p-3.5 rounded-xl bg-background border border-primary/30 hover:border-primary transition-all flex flex-col gap-1.5 ${
              onSelectSize ? "cursor-pointer active:scale-[0.98]" : "cursor-default"
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-base font-bold text-foreground font-display tracking-wide">
                {result.fitSize}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                <CheckCircle2 size={11} />
                مقاسك الأساسي
              </span>
            </div>
            <p className="text-[11px] text-secondary leading-relaxed">
              لو حابه يكون تلبيسه <strong className="text-foreground">فيت وكومبريشن</strong>
            </p>
            {result.fitSize === "XXXL" && (
              <span className="text-[10px] text-amber-400 font-medium">+50 ج.م (بيتعمل بالطلب)</span>
            )}
          </button>

          {/* Option 2: Fit & Slightly Longer */}
          {result.longerSize && (
            <button
              type="button"
              onClick={() => onSelectSize?.(result.longerSize!)}
              className={`text-right p-3.5 rounded-xl bg-background border border-border-light hover:border-secondary transition-all flex flex-col gap-1.5 ${
                onSelectSize ? "cursor-pointer active:scale-[0.98]" : "cursor-default"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-base font-bold text-foreground font-display tracking-wide">
                  {result.longerSize}
                </span>
                <span className="text-[10px] font-semibold text-zinc-400 bg-zinc-800 px-2 py-0.5 rounded-md">
                  المقاس الأكبر
                </span>
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                لو حابه يكون <strong className="text-foreground">فيت وأطول شوية</strong>
              </p>
              {result.longerSize === "XXXL" && (
                <span className="text-[10px] text-amber-400 font-medium">+50 ج.م (بيتعمل بالطلب)</span>
              )}
            </button>
          )}
        </div>
      )}

      {result === "error" && (
        <p className="text-xs text-red-500 font-medium">
          من فضلك أدخل الوزن والطول بشكل صحيح.
        </p>
      )}
    </div>
  );
}
