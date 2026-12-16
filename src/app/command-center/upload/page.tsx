"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/supabase-helpers";
import { Upload, FileSpreadsheet, FileText, Check, X, AlertTriangle, RefreshCw } from "lucide-react";

interface ParsedRow {
  orderNumber: number | null;
  trackingNumber: string;
  shippingCompany: string;
  status: string;
  currentStatus?: string;
  rawRow: Record<string, string>;
  dbCustomerName?: string;
  sheetCustomerName?: string;
}

const STATUS_KEYWORDS: Record<string, string[]> = {
  delivered: [
    "delivered", "completed", "received", "done",
    "تم التسليم", "تم الاستلام", "تم التوصيل", "مستلم", "تم تسليم",
    "تسليم ناجح", "حجان ميلست", "ميلست حجان", "استبدال او استلام طرد",
  ],
  returned: [
    "returned to sender", "rts", "return to shipper",
    "ارتجاع", "مرتجع", "ارتجاع للراسل", "راجع", "مرفوض", "رفض الاستلام", "لم يستلم",
    "رفض", "ضفر", "مشكلة في التسليم", "ةلكشم يف ميلستلا", "ميلستلا يف ةلكشم",
  ],
  cancelled: [
    "cancelled", "canceled", "failed",
    "ملغي", "الغاء", "إلغاء",
  ],
  shipped: [
    "shipped", "in transit", "picked up", "out for delivery", "on the way", "dispatched",
    "في الطريق", "جاري التوصيل", "تم الشحن", "خرج للتسليم",
  ],
};

const STATUS_COLUMN_NAMES = ["حالة الطلب", "حاله الطلب", "الحالة", "الحاله", "البيان", "status", "حالة"];

function detectStatus(row: Record<string, string>): string {
  let statusValue = "";
  for (const col of STATUS_COLUMN_NAMES) {
    for (const [key, val] of Object.entries(row)) {
      if (key.includes(col) || col.includes(key.trim())) {
        statusValue = val;
        break;
      }
    }
    if (statusValue) break;
  }

  const textToCheck = statusValue || Object.values(row).join(" ");

  const RETURNED_WORDS = [
    "ارتجاع", "مرتجع", "مرفوض", "رفض", "ضفر", "راجع",
    "مشكلة في التسليم", "ةلكشم يف ميلستلا", "ميلستلا يف ةلكشم",
    "returned", "rts", "return",
  ];
  if (RETURNED_WORDS.some((kw) => textToCheck.includes(kw))) return "returned";

  for (const [status, keywords] of Object.entries(STATUS_KEYWORDS)) {
    if (keywords.some((kw) => textToCheck.includes(kw))) return status;
  }
  return "delivered";
}

const PHONE_COLUMN_NAMES = ["موبايل 1", "موبايل", "هاتف المستلم", "هاتف", "تليفون", "رقم الهاتف", "الهاتف", "phone", "mobile"];
const NAME_COLUMN_NAMES = ["المرسل اليه", "المستلم", "اسم المستلم", "الاسم", "اسم العميل", "name", "customer"];

function detectPhoneFromColumns(row: Record<string, string>): string {
  for (const col of PHONE_COLUMN_NAMES) {
    for (const [key, val] of Object.entries(row)) {
      if (key.includes(col) || col.includes(key.trim())) {
        if (val?.trim()) return val.trim();
      }
    }
  }
  const allValues = Object.values(row).join(" ");
  const phones = allValues.match(PHONE_REGEX);
  return phones ? phones[0] : "";
}

function detectNameFromColumns(row: Record<string, string>): string {
  for (const col of NAME_COLUMN_NAMES) {
    for (const [key, val] of Object.entries(row)) {
      if (key.includes(col) || col.includes(key.trim())) {
        if (val?.trim()) return val.trim();
      }
    }
  }
  return "";
}

function detectOrderNumber(row: Record<string, string>): number | null {
  for (const [key, val] of Object.entries(row)) {
    const k = key.toLowerCase();
    if (k.includes("order") || k.includes("رقم") || k.includes("طلب") || k.includes("ref")) {
      const num = parseInt(val);
      if (!isNaN(num) && num > 0) return num;
    }
  }
  for (const val of Object.values(row)) {
    const num = parseInt(val);
    if (!isNaN(num) && num >= 1000 && num < 999999) return num;
  }
  return null;
}

function detectTracking(row: Record<string, string>): string {
  for (const [key, val] of Object.entries(row)) {
    const k = key.toLowerCase();
    if (k.includes("track") || k.includes("awb") || k.includes("waybill") || k.includes("بوليصة")) {
      if (val?.trim()) return val.trim();
    }
  }
  return "";
}

function detectCompany(row: Record<string, string>, fileName: string): string {
  const all = (Object.values(row).join(" ") + " " + fileName).toLowerCase();
  if (all.includes("arrive") || /\barv\d+/i.test(all) || /\d+arv\b/i.test(all)) return "Arrive";
  if (all.includes("j&t") || all.includes("jnt")) return "J&T Express";
  if (all.includes("aramex")) return "Aramex";
  if (all.includes("bosta")) return "Bosta";
  if (all.includes("mylerz")) return "Mylerz";
  if (all.includes("sprint")) return "Sprint";
  if (all.includes("imile") || all.includes("i-mile")) return "iMile";
  if (all.includes("fedex")) return "FedEx";
  if (all.includes("alsafwa") || all.includes("الصفوة") || all.includes("الصفوه")) return "ALSAFWA";
  return "Unknown";
}

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  return lines.slice(1).map((line) => {
    const values: string[] = [];
    let current = "";
    let inQuotes = false;
    for (const ch of line) {
      if (ch === '"') { inQuotes = !inQuotes; continue; }
      if (ch === "," && !inQuotes) { values.push(current.trim()); current = ""; continue; }
      current += ch;
    }
    values.push(current.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] || ""; });
    return row;
  });
}

interface DBOrder {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  status: string;
}

const TRACKING_PATTERNS: Record<string, RegExp> = {
  "J&T Express": /\b(JT\d{10,13}|6\d{12,14})\b/i,
  "Aramex":      /\b(\d{10,12})\b/,
  "Bosta":       /\b(BS-?\d{6,10}|\d{8,10})\b/i,
  "Mylerz":      /\b(MY\d{8,12}|\d{10,12})\b/i,
  "Sprint":      /\b(SP\d{8,10}|\d{9,12})\b/i,
  "iMile":       /\b(IM\d{8,12}|\d{10,14})\b/i,
};

const PHONE_REGEX = /(?:0|\+?2\s*0)\s*1\s*[0125]\s*\d[\s\-.]?\d[\s\-.]?\d[\s\-.]?\d[\s\-.]?\d[\s\-.]?\d[\s\-.]?\d[\s\-.]?\d/g;

async function extractPDFText(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const items = content.items as any[];
    let lastY: number | null = null;
    for (const item of items) {
      if (lastY !== null && Math.abs(item.transform[5] - lastY) > 5) {
        fullText += "\n";
      }
      fullText += item.str + " ";
      lastY = item.transform[5];
    }
    fullText += "\n---PAGE_BREAK---\n";
  }
  return fullText;
}

function normalizePhone(phone: string): string {
  let digits = phone.replace(/[\s\-\+\(\)]/g, "");
  if (/^1[0125]\d{8}$/.test(digits)) digits = "0" + digits;
  return digits.replace(/^0/, "20").replace(/^20{2,}/, "20");
}

function normalizeAddress(addr: string): string {
  return addr.replace(/[\s,،\-\.]+/g, " ").trim().toLowerCase();
}

async function smartParsePDF(file: File): Promise<{ rows: ParsedRow[]; debugText: string }> {
  const text = await extractPDFText(file);

  const dbOrders = await fetchAllRows<DBOrder>(
    "orders",
    "id, order_number, customer_name, customer_phone, customer_address, status",
    "created_at",
    false
  );

  // Store all orders per normalized phone so we can prefer "shipped" orders
  const ordersListByPhone = new Map<string, DBOrder[]>();
  const ordersByName = new Map<string, DBOrder>();
  const allOrders: DBOrder[] = dbOrders || [];

  allOrders.forEach((o: DBOrder) => {
    if (o.customer_phone) {
      const normalized = normalizePhone(o.customer_phone);
      const list = ordersListByPhone.get(normalized) || [];
      list.push(o);
      ordersListByPhone.set(normalized, list);
    }
    if (o.customer_name) {
      const normName = o.customer_name.trim().toLowerCase();
      if (!ordersByName.has(normName)) {
        ordersByName.set(normName, o);
      }
    }
  });

  const findBestOrderByPhone = (phone: string, seen: Set<number>): DBOrder | undefined => {
    const normalized = normalizePhone(phone);
    const candidates = ordersListByPhone.get(normalized);
    if (!candidates || candidates.length === 0) return undefined;
    // Prefer an order currently in "shipped" status that hasn't been matched yet
    const shippedMatch = candidates.find((o) => o.status === "shipped" && !seen.has(o.order_number));
    if (shippedMatch) return shippedMatch;
    return candidates.find((o) => !seen.has(o.order_number));
  };

  const fullText = text.replace(/---PAGE_BREAK---/g, "\n");
  const blocks = fullText.split(/\n{2,}/).filter((b) => b.trim());
  const lines = fullText.split(/\n/).filter((l) => l.trim());

  console.log("[PDF Debug] Extracted text length:", fullText.length);
  console.log("[PDF Debug] Lines:", lines.length, "Blocks:", blocks.length);
  console.log("[PDF Debug] First 1000 chars:", fullText.substring(0, 1000));
  console.log("[PDF Debug] DB orders loaded:", allOrders.length);
  console.log("[PDF Debug] Phone map size:", ordersListByPhone.size);
  console.log("[PDF Debug] Name map size:", ordersByName.size);

  const results: ParsedRow[] = [];
  const seenOrders = new Set<number>();

  const extractSheetName = (context: string, phone: string): string => {
    const cleaned = context
      .replace(PHONE_REGEX, "")
      .replace(/\d{10,}/g, "")
      .replace(/\b(shipped|delivered|pending|confirmed|cancelled|returned|تم التسليم|ارتجاع|مرتجع|تم الشحن|في الطريق)\b/gi, "");

    const arabicName = cleaned.match(/[؀-ۿ]{2,}[\s؀-ۿ]*/);
    if (arabicName) return arabicName[0].trim().substring(0, 40);

    const englishName = cleaned.match(/[A-Za-z]{2,}(?:\s+[A-Za-z]{2,}){0,3}/);
    if (englishName) return englishName[0].trim().substring(0, 40);

    return "";
  };

  const processMatch = (matchedOrder: DBOrder, context: string, matchMethod: string) => {
    if (seenOrders.has(matchedOrder.order_number)) return;
    seenOrders.add(matchedOrder.order_number);

    let trackingNumber = "";
    const company = detectCompany({ raw_line: context }, file.name);

    for (const [, pattern] of Object.entries(TRACKING_PATTERNS)) {
      const m = context.match(pattern);
      if (m) { trackingNumber = m[1]; break; }
    }
    if (!trackingNumber) {
      const genericTrack = context.match(/\b([A-Z]{2,3}\d{8,14})\b/) || context.match(/\b(\d{10,15})\b/);
      if (genericTrack) trackingNumber = genericTrack[1];
    }

    const sheetName = extractSheetName(context, matchedOrder.customer_phone || "");

    results.push({
      orderNumber: matchedOrder.order_number,
      trackingNumber,
      shippingCompany: company !== "Unknown" ? company : detectCompanyFromTracking(trackingNumber),
      status: detectStatus({ raw_line: context }),
      currentStatus: matchedOrder.status,
      rawRow: { raw_line: context.substring(0, 200), matched_by: matchMethod },
      dbCustomerName: matchedOrder.customer_name,
      sheetCustomerName: sheetName,
    });
  };

  // --- Arrive Cash Collection PDF Format (تقارير التوريد النقدي) ---
  // Each row contains an ARV waybill (ARV9997144 or reversed 9997144ARV) and a phone number
  const isArrivePDF = /ARRIVE|التوريد النقدي|ديروتلا النقدي|ARV\d{5,}|\d{5,}ARV/i.test(fullText);
  const arriveEntries: { tracking: string; text: string }[] = [];

  if (isArrivePDF) {
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const arvMatch = line.match(/\b(ARV\d{5,10})\b/i) || line.match(/\b(\d{5,10}ARV)\b/i);
      if (!arvMatch) continue;
      // Skip header/summary lines without shipment data
      let tracking = arvMatch[1].toUpperCase();
      if (tracking.endsWith("ARV")) {
        tracking = "ARV" + tracking.slice(0, -3);
      }
      // Include current line (and check adjacent line if wrapped)
      const context = line;
      arriveEntries.push({ tracking, text: context });
    }
  }

  if (arriveEntries.length > 0) {
    for (const entry of arriveEntries) {
      // Match 11-digit 01xxxxxxxxx OR 10-digit 1xxxxxxxxx (like 1501589062 in Arrive PDF)
      const rawPhones = entry.text.match(/\b(?:0?1[0125]\d{8})\b/g) || [];
      let matchedOrder: DBOrder | undefined;
      let matchMethod = "";
      let matchedPhone = "";

      // 1. Match by phone number (prioritizing orders in "shipped" status)
      for (const phone of rawPhones) {
        const found = findBestOrderByPhone(phone, seenOrders);
        if (found) {
          matchedOrder = found;
          matchMethod = "phone";
          matchedPhone = phone;
          break;
        }
      }

      if (matchedOrder) {
        seenOrders.add(matchedOrder.order_number);

        // Detect status from Arrive البيان column (normal or RTL-reversed OCR)
        let status = "delivered";
        if (/رفض|ضفر|ارتجاع|مرتجع|مرفوض|راجع|مشكلة في التسليم|ةلكشم يف ميلستلا|ميلستلا يف ةلكشم/.test(entry.text)) {
          status = "returned";
        } else if (/تسليم ناجح|حجان ميلست|ميلست حجان|تم التسليم|تم الاستلام|استبدال او استلام/.test(entry.text)) {
          status = "delivered";
        } else if (/ملغي|إلغاء/.test(entry.text)) {
          status = "cancelled";
        }

        const sheetName = extractSheetName(entry.text, matchedPhone);
        results.push({
          orderNumber: matchedOrder.order_number,
          trackingNumber: entry.tracking,
          shippingCompany: "Arrive",
          status,
          currentStatus: matchedOrder.status,
          rawRow: { raw_line: entry.text.substring(0, 200), matched_by: matchMethod },
          dbCustomerName: matchedOrder.customer_name,
          sheetCustomerName: sheetName,
        });
      }
    }
  }

  // --- Structured parsing: split PDF into per-shipment entries ---
  // ALSAFWA format: each entry starts with tracking code like N1017327
  // followed by dates, then a line with: name phone location payment status numbers
  const phonePattern11 = /\b(0\d{10})\b/g;

  // Split text into entries by tracking code
  const entryChunks: { tracking: string; text: string }[] = [];
  const trackingIndices: { tracking: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  const trackingRegex = /\b(N\d{6,10})\b/g;
  while ((m = trackingRegex.exec(fullText)) !== null) {
    trackingIndices.push({ tracking: m[1], index: m.index });
  }

  for (let i = 0; i < trackingIndices.length; i++) {
    const start = trackingIndices[i].index;
    const end = i + 1 < trackingIndices.length ? trackingIndices[i + 1].index : fullText.length;
    entryChunks.push({ tracking: trackingIndices[i].tracking, text: fullText.substring(start, end) });
  }

  console.log("[PDF Debug] Tracking entries found:", entryChunks.length);

  // If structured entries found (and Arrive didn't already parse), parse each one
  if (results.length === 0 && entryChunks.length > 0) {
    for (const entry of entryChunks) {
      const phones = entry.text.match(phonePattern11) || [];
      const entryPhones = phones.filter((p) => p.startsWith("01") && p.length === 11);

      let matchedOrder: DBOrder | undefined;
      let matchMethod = "";
      let matchedPhone = "";

      // Try phone match first
      for (const phone of entryPhones) {
        const found = findBestOrderByPhone(phone, seenOrders);
        if (found) {
          matchedOrder = found;
          matchMethod = "phone";
          matchedPhone = phone;
          break;
        }
      }

      // Try name match as fallback
      if (!matchedOrder) {
        for (const [normName, order] of ordersByName.entries()) {
          if (seenOrders.has(order.order_number)) continue;
          if (normName.length < 3) continue;
          if (entry.text.toLowerCase().includes(normName)) {
            matchedOrder = order;
            matchMethod = "name";
            break;
          }
        }
      }

      if (matchedOrder) {
        // Detect status from entry text
        let status = "delivered";
        if (/ارتجاع|مرتجع|مرفوض|رفض/.test(entry.text)) status = "returned";
        else if (/تم التسليم|تم الاستلام/.test(entry.text)) status = "delivered";
        else if (/ملغي|إلغاء/.test(entry.text)) status = "cancelled";

        if (!seenOrders.has(matchedOrder.order_number)) {
          seenOrders.add(matchedOrder.order_number);

          const sheetName = extractSheetName(entry.text, matchedPhone);

          results.push({
            orderNumber: matchedOrder.order_number,
            trackingNumber: entry.tracking,
            shippingCompany: detectCompany({ raw_line: entry.text }, file.name),
            status,
            currentStatus: matchedOrder.status,
            rawRow: { raw_line: entry.text.substring(0, 200), matched_by: matchMethod },
            dbCustomerName: matchedOrder.customer_name,
            sheetCustomerName: sheetName,
          });
        }
      }
    }
    console.log("[PDF Debug] Structured parse results:", results.length);
  }

  // Fallback: generic phone/name matching if structured parse found nothing
  if (results.length === 0) {
    // Pass 1: Match by phone number
    const allPhones: string[] = [];
    for (const line of lines) {
      const phones = line.match(PHONE_REGEX);
      if (!phones) continue;
      for (const phone of phones) {
        const normalized = normalizePhone(phone);
        allPhones.push(normalized);
        const matched = findBestOrderByPhone(phone, seenOrders);
        if (matched) {
          const contextLines = lines.filter((l) => l.includes(phone) || l === line);
          processMatch(matched, contextLines.join(" "), "phone");
        }
      }
    }
    console.log("[PDF Debug] Fallback phones found:", allPhones.length);

    // Pass 1b: Loose phone matching
    if (results.length === 0) {
      const allDigitSequences = fullText.match(/\d[\d\s\-.]{8,15}\d/g) || [];
      for (const seq of allDigitSequences) {
        const digits = seq.replace(/[\s\-.]/g, "");
        if (digits.length < 10 || digits.length > 13) continue;
        const matched = findBestOrderByPhone(digits.startsWith("2") ? digits : "0" + digits, seenOrders);
        if (matched) {
          const lineIdx = lines.findIndex((l) => l.includes(seq));
          const context = lineIdx >= 0 ? lines.slice(Math.max(0, lineIdx - 2), lineIdx + 3).join(" ") : seq;
          processMatch(matched, context, "phone-loose");
        }
      }
    }

    // Pass 2: Address matching
    for (const block of blocks) {
      if (seenOrders.size === allOrders.length) break;
      const blockNorm = normalizeAddress(block);
      for (const order of allOrders) {
        if (seenOrders.has(order.order_number)) continue;
        if (!order.customer_address || order.customer_address.length < 5) continue;
        const addrParts = order.customer_address.split(/[,،\-\/]/).map((p) => p.trim()).filter((p) => p.length > 3);
        let matchCount = 0;
        for (const part of addrParts) {
          if (blockNorm.includes(part.toLowerCase())) matchCount++;
        }
        if (addrParts.length > 0 && matchCount >= Math.min(2, addrParts.length)) {
          processMatch(order, block, "address");
        }
      }
    }

    // Pass 3: Name matching
    const fullTextLower = fullText.toLowerCase();
    for (const [normName, order] of ordersByName.entries()) {
      if (seenOrders.has(order.order_number)) continue;
      if (normName.length < 3) continue;
      if (fullTextLower.includes(normName)) {
        const lineIdx = lines.findIndex((l) => l.toLowerCase().includes(normName));
        const context = lineIdx >= 0 ? lines.slice(Math.max(0, lineIdx - 2), lineIdx + 3).join(" ") : normName;
        processMatch(order, context, "name");
      }
    }
  }

  console.log("[PDF Debug] Total matches:", results.length);

  const debugPreview = `Extracted ${lines.length} lines, ${blocks.length} blocks.\nTracking entries: ${entryChunks.length}\nMatches: ${results.length}\n\nFirst 1000 chars:\n${fullText.substring(0, 1000)}`;
  return { rows: results, debugText: debugPreview };
}

function detectCompanyFromTracking(tracking: string): string {
  if (!tracking) return "Unknown";
  if (/^JT/i.test(tracking)) return "J&T Express";
  if (/^BS/i.test(tracking)) return "Bosta";
  if (/^MY/i.test(tracking)) return "Mylerz";
  if (/^SP/i.test(tracking)) return "Sprint";
  if (/^IM/i.test(tracking)) return "iMile";
  return "Unknown";
}

export default function UploadPage() {
  const [parsed, setParsed] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [fileType, setFileType] = useState<"csv" | "pdf">("csv");
  const [updating, setUpdating] = useState(false);
  const [results, setResults] = useState<{ orderNumber: number; success: boolean; message: string }[]>([]);
  const [done, setDone] = useState(false);
  const [debugInfo, setDebugInfo] = useState("");

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setDone(false);
    setResults([]);
    setDebugInfo("");
    setFileType(file.name.toLowerCase().endsWith(".pdf") ? "pdf" : "csv");

    try {
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const { rows: parsedRows, debugText } = await smartParsePDF(file);
        console.log("[PDF Debug]", debugText);
        setDebugInfo(debugText);
        setParsed(parsedRows);
      } else {
        const text = await file.text();
        const rows = parseCSV(text);

        const dbOrders = await fetchAllRows<DBOrder>(
          "orders",
          "id, order_number, customer_name, customer_phone, customer_address, status",
          "created_at",
          false
        );

        const phoneToOrders = new Map<string, DBOrder[]>();
        (dbOrders || []).forEach((o: DBOrder) => {
          if (o.customer_phone) {
            const norm = normalizePhone(o.customer_phone);
            const list = phoneToOrders.get(norm) || [];
            list.push(o);
            phoneToOrders.set(norm, list);
          }
        });

        const parsedRows: ParsedRow[] = rows.map((row) => {
          const sheetPhone = detectPhoneFromColumns(row);
          const sheetName = detectNameFromColumns(row);
          const status = detectStatus(row);

          let dbMatch: DBOrder | undefined;
          if (sheetPhone) {
            const candidates = phoneToOrders.get(normalizePhone(sheetPhone)) || [];
            dbMatch = candidates.find((o) => o.status === "shipped") || candidates[0];
          }

          return {
            orderNumber: dbMatch ? dbMatch.order_number : detectOrderNumber(row),
            trackingNumber: detectTracking(row),
            shippingCompany: detectCompany(row, file.name),
            status,
            currentStatus: dbMatch?.status || "",
            rawRow: row,
            dbCustomerName: dbMatch?.customer_name || "",
            sheetCustomerName: sheetName,
          };
        }).filter((r) => r.orderNumber !== null);
        setParsed(parsedRows);
      }
    } catch (err) {
      console.error("Error parsing file:", err);
      setParsed([]);
    }
  };

  const handleUpdate = async () => {
    setUpdating(true);
    const res: { orderNumber: number; success: boolean; message: string }[] = [];

    for (const row of parsed) {
      if (!row.orderNumber) {
        res.push({ orderNumber: 0, success: false, message: "No order number detected" });
        continue;
      }
      const { data: order, error: findErr } = await supabase
        .from("orders")
        .select("id, status")
        .eq("order_number", row.orderNumber)
        .single();

      if (findErr || !order) {
        res.push({ orderNumber: row.orderNumber, success: false, message: "Order not found" });
        continue;
      }

      const updates: any = { status: row.status, updated_at: new Date().toISOString() };
      if (row.trackingNumber) updates.tracking_number = row.trackingNumber;
      if (row.shippingCompany !== "Unknown") updates.shipping_company = row.shippingCompany;

      const { error: upErr } = await supabase.from("orders").update(updates).eq("id", order.id);
      if (upErr) {
        res.push({ orderNumber: row.orderNumber, success: false, message: upErr.message });
      } else {
        res.push({ orderNumber: row.orderNumber, success: true, message: `${order.status} → ${row.status}` });
      }
    }

    setResults(res);
    setDone(true);
    setUpdating(false);
  };

  const successCount = results.filter((r) => r.success).length;
  const failCount = results.filter((r) => !r.success).length;

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="text-[10px] font-bold text-red-500 uppercase tracking-[0.3em] mb-1">Bulk Operations</p>
        <h1 className="text-3xl font-bold text-white tracking-tight">Upload Shipping Sheet</h1>
        <p className="text-xs text-zinc-500 mt-2">Upload a CSV or PDF file from your shipping company. The system will auto-detect order numbers, tracking info, and update statuses.</p>
      </div>

      {/* Upload Area */}
      <label className="flex flex-col items-center justify-center p-12 border-2 border-dashed border-zinc-800 rounded-2xl bg-zinc-900/30 hover:bg-zinc-900/60 hover:border-zinc-700 transition-all cursor-pointer">
        <Upload size={40} className="text-zinc-700 mb-4" />
        <span className="text-sm font-bold text-zinc-400 mb-1">Drop CSV or PDF file here or click to upload</span>
        <span className="text-[10px] text-zinc-600">Supports: Arrive (شيت التوريد النقدي), J&T, Aramex, Bosta, Mylerz, Sprint, iMile, FedEx</span>
        <input type="file" accept=".csv,.txt,.pdf" onChange={handleFile} className="hidden" />
      </label>

      {fileName && (
        <div className="flex items-center gap-3 px-4 py-3 bg-zinc-900/60 border border-zinc-800/60 rounded-xl">
          {fileType === "pdf" ? <FileText size={18} className="text-red-400" /> : <FileSpreadsheet size={18} className="text-emerald-400" />}
          <span className="text-sm font-bold text-white">{fileName}</span>
          <span className="text-[10px] text-zinc-500">{parsed.length} rows detected</span>
        </div>
      )}

      {/* Debug Info */}
      {debugInfo && parsed.length === 0 && !done && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-400" />
            <span className="text-sm font-bold text-amber-400">PDF Debug Info — No matches found</span>
          </div>
          <pre className="text-[11px] text-zinc-400 whitespace-pre-wrap font-mono max-h-[300px] overflow-y-auto">{debugInfo}</pre>
        </div>
      )}

      {/* Parsed Preview */}
      {parsed.length > 0 && !done && (
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-zinc-400 uppercase tracking-wider">Preview ({parsed.length} rows) — <span className="text-zinc-500 normal-case">click any field to edit</span></h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] text-zinc-600 uppercase tracking-wider border-b border-zinc-800">
                  <th className="text-left py-3 px-3">Order #</th>
                  <th className="text-left py-3 px-3">DB Name</th>
                  <th className="text-left py-3 px-3">Sheet Name</th>
                  <th className="text-left py-3 px-3">Tracking</th>
                  <th className="text-left py-3 px-3">Company</th>
                  <th className="text-left py-3 px-3">Current</th>
                  <th className="text-left py-3 px-3">→ New</th>
                  <th className="text-left py-3 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {parsed.slice(0, 50).map((row, i) => (
                  <tr key={i} className="border-b border-zinc-800/50 hover:bg-zinc-800/20">
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        value={row.orderNumber || ""}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || null;
                          setParsed((prev) => prev.map((r, idx) => idx === i ? { ...r, orderNumber: val } : r));
                        }}
                        className="w-24 px-2 py-1.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white font-bold text-xs focus:outline-none focus:border-red-500/50"
                        placeholder="Order #"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <span className="text-xs text-emerald-400 font-medium">{row.dbCustomerName || "-"}</span>
                    </td>
                    <td className="py-2 px-2">
                      <span className="text-xs text-amber-400 font-medium">{row.sheetCustomerName || "-"}</span>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={row.trackingNumber}
                        onChange={(e) => {
                          setParsed((prev) => prev.map((r, idx) => idx === i ? { ...r, trackingNumber: e.target.value } : r));
                        }}
                        className="w-36 px-2 py-1.5 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-300 font-mono text-xs focus:outline-none focus:border-red-500/50"
                        placeholder="Tracking #"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        value={row.shippingCompany}
                        onChange={(e) => {
                          setParsed((prev) => prev.map((r, idx) => idx === i ? { ...r, shippingCompany: e.target.value } : r));
                        }}
                        className="px-2 py-1.5 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-300 text-xs focus:outline-none focus:border-red-500/50"
                      >
                        <option value="Arrive">Arrive</option>
                        <option value="J&T Express">J&T Express</option>
                        <option value="Aramex">Aramex</option>
                        <option value="Bosta">Bosta</option>
                        <option value="Mylerz">Mylerz</option>
                        <option value="Sprint">Sprint</option>
                        <option value="iMile">iMile</option>
                        <option value="FedEx">FedEx</option>
                        <option value="ALSAFWA">ALSAFWA</option>
                        <option value="Unknown">Unknown</option>
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <span className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase ${
                        row.currentStatus === "delivered" ? "text-emerald-400 bg-emerald-500/10" :
                        row.currentStatus === "returned" ? "text-red-400 bg-red-500/10" :
                        row.currentStatus === "shipped" ? "text-purple-400 bg-purple-500/10" :
                        row.currentStatus === "confirmed" ? "text-blue-400 bg-blue-500/10" :
                        "text-amber-400 bg-amber-500/10"
                      }`}>{row.currentStatus || "?"}</span>
                    </td>
                    <td className="py-2 px-2">
                      <select
                        value={row.status}
                        onChange={(e) => {
                          setParsed((prev) => prev.map((r, idx) => idx === i ? { ...r, status: e.target.value } : r));
                        }}
                        className={`px-2 py-1.5 bg-zinc-800 border border-zinc-700 rounded-lg text-xs font-bold focus:outline-none focus:border-red-500/50 ${
                          row.status === "delivered" ? "text-emerald-400" :
                          row.status === "returned" ? "text-red-400" :
                          row.status === "cancelled" ? "text-red-400" :
                          "text-purple-400"
                        }`}
                      >
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="returned">Returned</option>
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <button
                        onClick={() => setParsed((prev) => prev.filter((_, idx) => idx !== i))}
                        className="w-7 h-7 flex items-center justify-center rounded-lg text-zinc-600 hover:text-red-400 hover:bg-red-500/10 transition-all"
                        title="Remove row"
                      >
                        <X size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsed.length > 50 && <p className="text-[10px] text-zinc-600">Showing 50 of {parsed.length} rows</p>}

          <button onClick={handleUpdate} disabled={updating} className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-colors">
            {updating ? "Updating Orders..." : `Update ${parsed.length} Orders`}
          </button>
        </div>
      )}

      {/* Results */}
      {done && (
        <div className="space-y-4">
          <div className="flex gap-3">
            <div className="flex-1 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-center">
              <p className="text-2xl font-black text-emerald-400">{successCount}</p>
              <p className="text-[10px] text-emerald-400/60 font-bold uppercase tracking-wider">Updated</p>
            </div>
            <div className="flex-1 bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-center">
              <p className="text-2xl font-black text-red-400">{failCount}</p>
              <p className="text-[10px] text-red-400/60 font-bold uppercase tracking-wider">Failed</p>
            </div>
          </div>

          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {results.map((r, i) => (
              <div key={i} className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs ${
                r.success ? "bg-emerald-500/5 border border-emerald-500/10" : "bg-red-500/5 border border-red-500/10"
              }`}>
                {r.success ? <Check size={14} className="text-emerald-400" /> : <X size={14} className="text-red-400" />}
                <span className="font-bold text-white">#{r.orderNumber || "?"}</span>
                <span className={r.success ? "text-emerald-400" : "text-red-400"}>{r.message}</span>
              </div>
            ))}
          </div>

          <button onClick={() => { setParsed([]); setDone(false); setResults([]); setFileName(""); setFileType("csv"); setDebugInfo(""); }} className="px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-xl text-xs font-bold text-zinc-400 hover:text-white transition-all">
            <RefreshCw size={14} className="inline mr-2" />Upload Another
          </button>
        </div>
      )}
    </div>
  );
}
