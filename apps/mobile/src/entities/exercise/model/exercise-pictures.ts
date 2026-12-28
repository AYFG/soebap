import { compactNameKey } from '@/shared/lib/name';

import { DEFAULT_EXERCISES } from './default-exercises';

/** 기본 종목은 아니지만 자세 그림이 있는 종목. 직접 만든 종목의 이름이 이와 같으면 그림이 나온다. */
const MORE_POSES = [
  ['AB 슬라이드', 'ab-slide'],
  ['아놀드 덤벨 프레스', 'arnold-press'],
  ['백 익스텐션', 'back-extension'],
  ['밴드 레터럴 레이즈', 'band-lateral-raise'],
  ['바벨 프론트 레이즈', 'barbell-front-raise'],
  ['바벨 JM 벤치 프레스', 'barbell-jm-press'],
  ['바벨 오버헤드 슈러그', 'barbell-overhead-shrug'],
  ['바벨 리어 델트 로우', 'barbell-rear-delt-row'],
  ['바벨 리버스컬', 'barbell-reverse-curl'],
  ['바벨 리버스 리스트 컬', 'barbell-reverse-wrist-curl'],
  ['바벨 슈러그', 'barbell-shrug'],
  ['바벨 쓰러스터', 'barbell-thruster'],
  ['바벨 업라이트 로우', 'barbell-upright-row'],
  ['비하인드 넥 랫 풀 다운', 'behind-neck-pulldown'],
  ['맨몸 스쿼트', 'bodyweight-squat'],
  ['불가리안 스플릿 스쿼트', 'bulgarian-split-squat'],
  ['케이블 바이셉 컬', 'cable-biceps-curl'],
  ['케이블 프론트 레이즈', 'cable-front-raise'],
  ['케이블 크로스오버 하이 플라이', 'cable-high-fly'],
  ['케이블 시티드 하이 로우', 'cable-high-row'],
  ['케이블 로우 플라이', 'cable-low-fly'],
  ['케이블 크로스오버 리버스 플라이', 'cable-reverse-fly'],
  ['케이블 스트레이트 암 풀 다운', 'cable-straight-arm-pulldown'],
  ['케이블 업라이트 로우', 'cable-upright-row'],
  ['케이블 와이 레이즈', 'cable-y-raise'],
  ['클로즈 그립 벤치 프레스', 'close-grip-bench-press'],
  ['디클라인 체스트 프레스', 'decline-chest-press'],
  ['다이아몬드 푸시 업', 'diamond-push-up'],
  ['덤벨 플랫 벤치 프레스', 'dumbbell-bench-press'],
  ['덤벨 프론트 레이즈', 'dumbbell-front-raise'],
  ['덤벨 루마니안 데드리프트', 'dumbbell-romanian-deadlift'],
  ['덤벨 슈러그', 'dumbbell-shrug'],
  ['이지바 라잉 트라이셉스 익스텐션', 'ez-bar-lying-triceps-extension'],
  ['프론트 로우', 'front-row'],
  ['프론트 스쿼트', 'front-squat'],
  ['행잉 레그 레이즈', 'hanging-leg-raise'],
  ['힙 어브덕션', 'hip-abduction'],
  ['힙 어덕션', 'hip-adduction'],
  ['할로우 바디', 'hollow-body'],
  // 횟수 대신 초를 적는 종목
  ['할로우 바디 (초)', 'hollow-body'],
  ['덤벨 인클라인 컬', 'incline-dumbbell-curl'],
  ['덤벨 인클라인 로우', 'incline-dumbbell-row'],
  ['덤벨 인클라인 T-레이즈', 'incline-t-raise'],
  ['덤벨 인클라인 와이 레이즈', 'incline-y-raise'],
  ['머신 바이셉 컬', 'machine-biceps-curl'],
  ['머신 크런치', 'machine-crunch'],
  ['머신 플라이', 'machine-fly'],
  ['머신 핵 스쿼트', 'machine-hack-squat'],
  ['머신 인클라인 벤치 프레스', 'machine-incline-bench-press'],
  ['머신 레터럴 레이즈', 'machine-lateral-raise'],
  ['머신 레터럴 로우', 'machine-lateral-row'],
  ['머신 로우 로우', 'machine-low-row'],
  ['머신 프리쳐 컬', 'machine-preacher-curl'],
  ['머신 리버스 플라이', 'machine-reverse-fly'],
  ['머신 시티드 딥스', 'machine-seated-dips'],
  ['머신 시티드 로우', 'machine-seated-row'],
  ['머신 숄더 프레스', 'machine-shoulder-press'],
  ['머신 스탠딩 힙 어브덕션', 'machine-standing-hip-abduction'],
  ['원 암 케이블 바이셉 컬', 'one-arm-cable-curl'],
  ['원 암 케이블 레터럴 레이즈', 'one-arm-cable-lateral-raise'],
  ['원 암 케이블 시티드 로우', 'one-arm-cable-row'],
  ['원 암 덤벨 프리쳐 컬', 'one-arm-dumbbell-preacher-curl'],
  ['펜들레이 로우', 'pendlay-row'],
  ['플레이트 벤치 프레스', 'plate-bench-press'],
  ['원판 프론트 레이즈', 'plate-front-raise'],
  ['플레이트 힙 쓰러스트', 'plate-hip-thrust'],
  ['프리쳐 컬', 'preacher-curl'],
  ['푸시 업', 'push-up'],
  ['랙 풀', 'rack-pull'],
  ['스미스 머신 비하인드 넥 프레스', 'smith-behind-neck-press'],
  ['스미스 머신 벤치 프레스', 'smith-bench-press'],
  ['스미스 머신 인클라인 벤치 프레스', 'smith-incline-bench-press'],
  ['스미스 머신 오버헤드 숄더 프레스', 'smith-shoulder-press'],
  ['스미스 머신 스쿼트', 'smith-squat'],
  ['스파이더 바벨 컬', 'spider-curl'],
  ['티바 로우', 't-bar-row'],
] as const;

type Pose = (typeof DEFAULT_EXERCISES)[number][3] | (typeof MORE_POSES)[number][1];

/** 따로 그리지 않고 다른 자세의 그림을 함께 쓰는 것. 새로 그리면 여기서 빼고 그림 파일을 넣는다. */
const SAME_PICTURE = {
  'cable-high-fly': 'cable-crossover',
  'machine-biceps-curl': 'machine-preacher-curl',
  'machine-lateral-row': 'machine-seated-row',
  // 아직 그리지 않아 비슷한 그림을 빌려 쓴다.
  'front-row': 'machine-seated-row',
  'plate-bench-press': 'chest-press',
  'plate-hip-thrust': 'hip-thrust',
} as const satisfies Partial<Record<Pose, Pose>>;

/** 그림 파일의 이름(assets/exercises) */
export type ExercisePicture = Exclude<Pose, keyof typeof SAME_PICTURE>;

const POSES = new Map<string, Pose>([
  ...DEFAULT_EXERCISES.map(([, , name, pose]) => [compactNameKey(name), pose] as const),
  ...MORE_POSES.map(([name, pose]) => [compactNameKey(name), pose] as const),
]);

/** 이름이 같은 자세. 공백과 대소문자는 따지지 않는다. */
export const poseByName = (name: string): string | undefined => POSES.get(compactNameKey(name));

export const pictureOf = (pose: string): ExercisePicture =>
  (pose in SAME_PICTURE ? SAME_PICTURE[pose as keyof typeof SAME_PICTURE] : pose) as ExercisePicture;
