-- 통계는 항상 한 사용자의 기간으로 찾는다.
create index ix_workout_session_date on workout_session (user_id, date);
create index ix_workout_cardio_date on workout_cardio (user_id, date);
create index ix_nutrition_meal_date on nutrition_meal (user_id, date);
create index ix_body_weight_date on body_weight (user_id, date);
