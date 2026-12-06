import { fmtINR } from '../shared/finance';

export interface UpiRequestParams {
  payeeVpa: string;
  payeeName: string;
  amountCents: number;
  note?: string;
}

export function buildUpiRequestUri(params: UpiRequestParams): string {
  const cleanVpa = params.payeeVpa.trim() || 'maya.lin@okbank';
  const cleanName = params.payeeName.trim() || 'Maya Lin';
  const rupees = (Math.max(100, params.amountCents) / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: cleanVpa,
    pn: cleanName,
    am: rupees,
    cu: 'INR',
  });
  if (params.note?.trim()) {
    query.set('tn', params.note.trim().slice(0, 60));
  }
  return `upi://pay?${query.toString()}`;
}

export function buildWhatsAppMoneyRequestUrl(params: {
  recipientPhone?: string;
  recipientName: string;
  requesterName: string;
  amountCents: number;
  note?: string;
  upiUri: string;
  payeeVpa: string;
}): string {
  const amt = fmtINR(params.amountCents);
  const noteLine = params.note?.trim() ? ` for "${params.note.trim()}"` : '';
  const text = `Hey ${params.recipientName}! ${params.requesterName} requested ${amt}${noteLine} via Mintly.\nUPI ID: ${params.payeeVpa}\nPay link: ${params.upiUri}`;
  const cleanPhone = (params.recipientPhone || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(text);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
