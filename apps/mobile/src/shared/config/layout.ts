type Layout = {
  /** 홈에서 루틴과 자유 운동을 '다른 운동' 안에 접는다. 끄면 A·B·C 와 '자유 운동'이 늘 보인다. */
  foldRoutines: boolean;
  /** 운동을 시작하면 첫 세트 전에 종목 순서를 먼저 보여준다. */
  orderBeforeStart: boolean;
  /** 세트와 휴식 화면에 '유산소'를 늘 보인다. 끄면 그 자리에 '순서'를 놓고, 유산소는 순서 화면에서 적는다. */
  cardioDuringWorkout: boolean;
  /** 식단 목록의 음식과 끼니 합계에 탄수화물, 지방, 기준 중량도 보인다. */
  fullNutritionInMeals: boolean;
};

/** 화면에 무엇을 늘 보일지. 여기만 바꾸면 화면이 따라 바뀐다. */
export const LAYOUT: Layout = {
  foldRoutines: true,
  orderBeforeStart: false,
  cardioDuringWorkout: true,
  fullNutritionInMeals: false,
};
