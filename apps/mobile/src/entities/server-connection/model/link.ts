export type PairLink = { url: string; code: string };

/** 끝의 / 를 떼고, 방식을 빼고 적으면 https 로 본다. 쓸 수 없는 주소면 null */
export function normalizeServerUrl(text: string, allowHttp: boolean): string | null {
  const trimmed = text.trim().replace(/\/+$/, '');
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!/^https?:\/\/[\p{L}\p{N}.-]+(:\d{1,5})?$/iu.test(url)) return null;
  // 기록과 토큰이 그대로 드러나므로 http 는 개발할 때만 쓴다.
  return /^https:/i.test(url) || allowHttp ? url : null;
}

export const normalizeCode = (text: string): string => text.replace(/[\s-]/g, '').toUpperCase();

/** QR 의 soebap://pair?url=…&code=… 를 읽는다. 다른 QR 이면 null */
export function parsePairLink(text: string, allowHttp: boolean): PairLink | null {
  const query = /^soebap:\/\/pair\/?\?(.+)$/i.exec(text.trim())?.[1];
  if (!query) return null;
  const params = new Map(query.split('&').map((part) => part.split('=', 2) as [string, string]));
  try {
    const url = normalizeServerUrl(decodeURIComponent(params.get('url') ?? ''), allowHttp);
    const code = normalizeCode(decodeURIComponent(params.get('code') ?? ''));
    return url && code ? { url, code } : null;
  } catch {
    return null;
  }
}
