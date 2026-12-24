import { create } from 'zustand';

import { getEstimate, getMealItem, listEstimates, nextWantedEstimate, setEstimate, updateMealItem, type FoodEstimate } from '@/entities/meal';
import { transact } from '@/shared/db';

import { requestEstimate } from './estimate';

type FillState = {
  /** 추정하고 있는 음식 */
  runningId: string | null;
  /** 지금 추정할 수 없는 까닭. ApiError 의 code */
  paused: string | null;
};

export const useFillState = create<FillState>(() => ({ runningId: null, paused: null }));

let running = false;
let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** 서버가 까닭을 알려주지 않았을 때 다시 해 보기까지 기다리는 시간 */
const RETRY_MS = 60_000;

/** 음식 때문이 아니라 서버나 통신 때문에 못 한 것. 두었다가 나중에 다시 묻는다. */
const canWait = (code: string, status: number) =>
  ['NOT_CONNECTED', 'UNAUTHORIZED', 'NETWORK', 'TIMEOUT', 'DAILY_LIMIT_REACHED', 'ESTIMATE_BUSY', 'ESTIMATE_UNAVAILABLE', 'ESTIMATE_NOT_CONFIGURED', 'TOO_MANY_ATTEMPTS', 'OLD_SERVER'].includes(code) ||
  (code === 'UNKNOWN' && status >= 500);

/** 값을 비운 채 저장한 음식을 하나씩 추정해 채운다. 연결하지 않았으면 두었다가 연결하면 채운다. */
export async function fillEstimates(): Promise<void> {
  if (running) return;
  running = true;
  clearTimeout(timer);
  try {
    if (!started) {
      started = true;
      // 앱이나 서버가 새로워져 이제는 될 수 있다.
      for (const row of listEstimates()) if (row.error === 'NEED_GRAMS') setEstimate(row.itemId, { ...row, error: null });
    }
    for (let wanted = nextWantedEstimate(); wanted; wanted = nextWantedEstimate()) {
      useFillState.setState({ runningId: wanted.itemId });
      if (!(await fillOne(wanted))) break;
      useFillState.setState({ paused: null });
    }
  } finally {
    running = false;
    useFillState.setState({ runningId: null });
  }
}

/** 다음 음식으로 넘어가도 되면 true */
async function fillOne(row: FoodEstimate): Promise<boolean> {
  const { itemId } = row;
  const asked = getMealItem(itemId);
  if (!asked || asked.deleted) {
    setEstimate(itemId, null);
    return true;
  }
  if (row.wanted.every((key) => asked[key] !== null)) {
    setEstimate(itemId, { ...row, wanted: [] });
    return true;
  }
  const result = await requestEstimate(asked);
  // 묻는 사이 고쳤으면 고친 것으로 다시 묻고, 지웠으면 버린다.
  const now = getMealItem(itemId);
  if (!now || now.deleted || now.name !== asked.name || now.amount !== asked.amount) return true;
  const latest = getEstimate(itemId);
  if (!latest) return true;
  if (!('estimate' in result)) {
    if (!canWait(result.code, result.status)) {
      setEstimate(itemId, { ...latest, error: result.code });
      return true;
    }
    useFillState.setState({ paused: result.code });
    if (result.code !== 'NOT_CONNECTED' && result.code !== 'UNAUTHORIZED') {
      timer = setTimeout(() => void fillEstimates(), result.retryAfterSeconds ? result.retryAfterSeconds * 1000 + 100 : RETRY_MS);
    }
    return false;
  }
  const { grams, understoodAs, ...values } = result.estimate;
  const filled = latest.wanted.filter((key) => now[key] === null && values[key] !== null);
  transact(() => {
    // 칼로리나 단백질을 추정했으면 추정한 음식이다. 직접 적은 값이 섞였으면 고친 것으로 본다.
    const estimated = filled.includes('kcal') || filled.includes('proteinG');
    const source = !estimated ? now.source : filled.length === 4 ? 'AI' : 'AI_EDITED';
    updateMealItem(itemId, { ...Object.fromEntries(filled.map((key) => [key, values[key]])), source });
    setEstimate(itemId, { estimated: [...latest.estimated, ...filled], grams, understoodAs });
  });
  return true;
}
