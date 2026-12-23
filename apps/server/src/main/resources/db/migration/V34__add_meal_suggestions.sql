-- 답과 함께 준 식단 제안(JSON). 제안이 없으면 비어 있다. 같은 답을 다시 받을 때 쓰고, 식단 기록으로 쓰지 않는다.
alter table assistant_question add column meal_suggestions text;
