import { create } from 'zustand';

import { getEstimate, getMealItem, getSavedFood, listEstimates, nextWantedEstimate, setEstimate, sourceFrom, updateMealItem, updateSavedFood, type FoodEstimate } from '@/entities/meal';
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

/** 서버가 답을 만들지 못한 것. 다시 물으면 될 때가 많지만 하루 횟수를 쓰므로 몇 번만 한다. */
const FLAKY = ['ESTIMATE_TIMEOUT', 'ESTIMATE_FAILED'];
const MAX_TRIES = 3;
/** 음식마다 위의 까닭으로 못 한 횟수 */
const tries = new Map<string, number>();

/** 등록한 음식이나 자주 먹는 메뉴 */
const getTarget = (id: string) => getMealItem(id) ?? getSavedFood(id);

/** 값을 비운 채 저장한 음식을 하나씩 추정해 채운다. 연결하지 않았으면 두었다가 연결하면 채운다. */
export async function fillEstimates(): Promise<void> {
  if (running) return;
  running = true;
  clearTimeout(timer);
  try {
    if (!started) {
      started = true;
      // 앱이나 서버가 새로워져 이제는 될 수 있다.
      for (const row of listEstimates()) if (row.error && ['NEED_GRAMS', ...FLAKY].includes(row.error)) setEstimate(row.itemId, { ...row, error: null });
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
  const asked = getTarget(itemId);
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
  const now = getTarget(itemId);
  if (!now || now.deleted || now.name !== asked.name || now.amount !== asked.amount) return true;
  const latest = getEstimate(itemId);
  if (!latest) return true;
  if (!('estimate' in result)) {
    const tried = FLAKY.includes(result.code) ? (tries.get(itemId) ?? 0) + 1 : 0;
    if (tried > 0 ? tried >= MAX_TRIES : !canWait(result.code, result.status)) {
      tries.delete(itemId);
      setEstimate(itemId, { ...latest, error: result.code });
      return true;
    }
    if (tried > 0) tries.set(itemId, tried);
    useFillState.setState({ paused: result.code });
    if (result.code !== 'NOT_CONNECTED' && result.code !== 'UNAUTHORIZED') {
      timer = setTimeout(() => void fillEstimates(), result.retryAfterSeconds ? result.retryAfterSeconds * 1000 + 100 : RETRY_MS);
    }
    return false;
  }
  tries.delete(itemId);
  const { grams, understoodAs, ...values } = result.estimate;
  const filled = latest.wanted.filter((key) => now[key] === null && values[key] !== null);
  transact(() => {
    const found = Object.fromEntries(filled.map((key) => [key, values[key]]));
    const eaten = getMealItem(itemId);
    if (eaten) updateMealItem(itemId, { ...found, source: sourceFrom(filled) ?? eaten.source });
    else updateSavedFood(itemId, found);
    setEstimate(itemId, { estimated: [...latest.estimated, ...filled], grams, understoodAs });
  });
  return true;
}
