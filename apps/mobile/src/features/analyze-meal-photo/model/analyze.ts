import { create } from 'zustand';

import { nextPhotoToAnalyze, updatePhoto } from '@/entities/meal-photo';
import { getConnection, setRevoked } from '@/entities/server-connection';
import { analyzeMealPhoto, ApiError } from '@/shared/api';
import { readForAnalysis } from '@/shared/photos';

type AnalysisState = {
  /** 분석하고 있는 사진 */
  runningId: string | null;
  /** 대기하는 사진을 지금 보낼 수 없는 까닭. ApiError 의 code */
  paused: string | null;
};

export const useAnalysisState = create<AnalysisState>(() => ({ runningId: null, paused: null }));

let running = false;
let resumeAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** 사진 때문이 아니라 서버나 통신 때문에 못 한 것. 횟수를 쓰지 않으므로 대기 목록에 두고 나중에 다시 보낸다. */
const canWait = (e: ApiError) =>
  ['NETWORK', 'DAILY_LIMIT_REACHED', 'ANALYSIS_BUSY', 'ANALYSIS_UNAVAILABLE', 'TOO_MANY_ATTEMPTS'].includes(e.code) ||
  (e.code === 'UNKNOWN' && e.status !== 413);

/**
 * 확인할 사진을 한 장씩 서버에 보내 음식을 찾는다. 연결하지 않았으면 아무것도 하지 않는다.
 * 요금이 나왔을 수 있는 실패는 저절로 반복하지 않고 사진에 적어 둔다.
 */
export async function analyzePhotos(): Promise<void> {
  if (running || Date.now() < resumeAt) return;
  running = true;
  try {
    for (;;) {
      const connection = getConnection();
      const photo = nextPhotoToAnalyze();
      if (!connection || connection.revoked || !photo) break;
      useAnalysisState.setState({ runningId: photo.id });
      if (!(await analyzeOne(photo.id, connection.server))) break;
      useAnalysisState.setState({ paused: null });
    }
  } finally {
    running = false;
    useAnalysisState.setState({ runningId: null });
  }
}

/** 다음 사진으로 넘어가도 되면 true */
async function analyzeOne(id: string, server: Parameters<typeof analyzeMealPhoto>[0]): Promise<boolean> {
  try {
    const { foods } = await analyzeMealPhoto(server, await readForAnalysis(id));
    updatePhoto(id, { foods, analysisError: null });
    return true;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'UNAUTHORIZED') {
      if (getConnection()?.server.token === server.token) setRevoked();
      return false;
    }
    if (e instanceof ApiError && canWait(e)) {
      useAnalysisState.setState({ paused: e.code });
      if (e.retryAfterSeconds) wait(e.retryAfterSeconds * 1000);
      return false;
    }
    updatePhoto(id, { analysisError: e instanceof ApiError ? e.code : 'PHOTO' });
    return true;
  }
}

/** 서버가 알려준 시간이 지나기 전에는 보내지 않는다. 앱을 다시 열면 한 번 더 확인한다. */
function wait(ms: number): void {
  resumeAt = Date.now() + ms;
  clearTimeout(timer);
  timer = setTimeout(() => void analyzePhotos(), ms + 100);
}

/** 못 한 사진을 사용자가 다시 시킨다. */
export function retryAnalysis(id: string): void {
  updatePhoto(id, { foods: null, analysisError: null });
  void analyzePhotos();
}
