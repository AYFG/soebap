import type { MealPhoto } from '@/entities/meal-photo';

type State = { connected: boolean; running: boolean; paused: string | null };

/** 사진의 분석 상태를 한 줄로. 서버에 연결하지 않았으면 null */
export function describeAnalysis({ foods, draft, analysisError }: Pick<MealPhoto, 'foods' | 'draft' | 'analysisError'>, { connected, running, paused }: State): string | null {
  if (draft && draft.length > 0) return draft.map((f) => f.name).join(', ');
  if (draft && foods && foods.length > 0) return '음식을 모두 뺐습니다';
  if (foods) return foods.length > 0 ? foods.map((f) => f.name).join(', ') : '음식을 찾지 못했습니다';
  if (!connected) return null;
  if (analysisError) return '분석하지 못했습니다';
  if (running) return '분석하는 중';
  if (paused === 'DAILY_LIMIT_REACHED') return '오늘 분석할 수 있는 수를 다 썼습니다. 내일 이어서 합니다.';
  return paused && paused !== 'ANALYSIS_BUSY' ? '지금은 분석할 수 없습니다. 나중에 다시 합니다.' : '분석을 기다리는 중';
}
