// SSLCommerz payment gateway. PAYMENT_MODE=sandbox calls the real SSLCommerz sandbox
// (session API + validation API); PAYMENT_MODE=mock (default) is the offline twin used in tests.
const SANDBOX = "https://sandbox.sslcommerz.com";

export function paymentMode(): "mock" | "sandbox" {
  return process.env.PAYMENT_MODE === "sandbox" ? "sandbox" : "mock";
}

export type InitInput = { tranId: string; amountTaka: number; productName: string; customerName: string; customerEmail: string };

/** Start a payment session: returns the gateway page the customer is sent to (bKash, Nagad or card). */
export async function initPayment(i: InitInput): Promise<{ gatewayUrl: string; sessionKey: string }> {
  if (paymentMode() === "mock") {
    // Relative URL: the mock gateway page is served by this same app.
    return { gatewayUrl: `/mock-sslcommerz?tran_id=${i.tranId}`, sessionKey: `mock_session_${i.tranId}` };
  }
  const body = new URLSearchParams({
    store_id: process.env.SSLCZ_STORE_ID ?? "",
    store_passwd: process.env.SSLCZ_STORE_PASSWORD ?? "",
    total_amount: i.amountTaka.toFixed(2),
    currency: "BDT",
    tran_id: i.tranId,
    // The browser comes back to our return route (it validates again, then redirects to the session).
    success_url: `${process.env.APP_URL}/api/payments/sslcommerz/return`,
    fail_url: `${process.env.APP_URL}/api/payments/sslcommerz/return`,
    cancel_url: `${process.env.APP_URL}/api/payments/sslcommerz/return`,
    ipn_url: `${process.env.APP_URL}/api/payments/sslcommerz/ipn`,
    product_name: i.productName,
    product_category: "Consultation",
    product_profile: "non-physical-goods",
    shipping_method: "NO",
    cus_name: i.customerName,
    cus_email: i.customerEmail,
    cus_phone: "01700000000",
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
  });
  const res = await fetch(`${SANDBOX}/gwprocess/v4/api.php`, { method: "POST", body, signal: AbortSignal.timeout(15_000) });
  const data = (await res.json()) as { status: string; GatewayPageURL?: string; sessionkey?: string; failedreason?: string };
  if (data.status !== "SUCCESS" || !data.GatewayPageURL) throw new Error(`SSLCommerz: ${data.failedreason ?? "session failed"}`);
  return { gatewayUrl: data.GatewayPageURL, sessionKey: data.sessionkey ?? "" };
}

/** Validation API: never trust the IPN alone — ask SSLCommerz whether this val_id really paid this amount. */
export type Validation = { valid: boolean; tranId: string | null; amount: number | null; cardType: string; bankTranId: string | null };

export async function validatePayment(valId: string): Promise<Validation> {
  if (paymentMode() === "mock") {
    // Mock val_ids look like "mock_<tran_id>_<method>" (made by the mock gateway page). The mock
    // doesn't know the amount (null = not checked); the sandbox returns the real amount.
    const m = valId.match(/^mock_(.+)_(BKASH|NAGAD|CARD)$/);
    const cardType = m ? { BKASH: "BKASH-BKash", NAGAD: "NAGAD-Nagad", CARD: "VISA-Dutch Bangla" }[m[2]]! : "";
    return { valid: Boolean(m), tranId: m?.[1] ?? null, amount: null, cardType, bankTranId: m ? `mock_bank_${m[1]}` : null };
  }
  const url = `${SANDBOX}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${process.env.SSLCZ_STORE_ID}&store_passwd=${process.env.SSLCZ_STORE_PASSWORD}&format=json`;
  const data = (await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json()) as { status: string; tran_id?: string; amount?: string; card_type?: string; bank_tran_id?: string };
  return {
    valid: data.status === "VALID" || data.status === "VALIDATED", tranId: data.tran_id ?? null,
    amount: data.amount ? Number(data.amount) : null, cardType: data.card_type ?? "", bankTranId: data.bank_tran_id ?? null,
  };
}

/** Refund API: send money back for a validated payment (needs the bank_tran_id from validation). */
export async function refundPayment(i: { bankTranId: string; amountTaka: number; remarks: string }): Promise<{ ok: boolean; refundRefId: string | null; message: string }> {
  if (paymentMode() === "mock") return { ok: true, refundRefId: `mock_refund_${i.bankTranId.slice(-8)}`, message: "Refund initiated (mock)" };
  const params = new URLSearchParams({
    bank_tran_id: i.bankTranId,
    refund_amount: i.amountTaka.toFixed(2),
    refund_remarks: i.remarks,
    store_id: process.env.SSLCZ_STORE_ID ?? "",
    store_passwd: process.env.SSLCZ_STORE_PASSWORD ?? "",
    format: "json",
  });
  const data = (await (await fetch(`${SANDBOX}/validator/api/merchantTransIDvalidationAPI.php?${params}`, { signal: AbortSignal.timeout(15_000) })).json()) as { APIConnect?: string; status?: string; refund_ref_id?: string; errorReason?: string };
  const ok = data.APIConnect === "DONE" && data.status === "success";
  return { ok, refundRefId: data.refund_ref_id ?? null, message: ok ? "Refund initiated" : data.errorReason ?? "Refund failed" };
}
