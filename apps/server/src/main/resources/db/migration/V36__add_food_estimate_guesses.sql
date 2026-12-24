-- 중량 없이 물은 음식은 grams를 0으로 저장하고, 추정에 쓴 1인분의 중량을 guessed_grams에 둔다. 중량을 받았으면 비어 있다.
-- 오타처럼 이름을 다르게 알아들었으면 그 이름을 understood_as에 둔다.
alter table nutrition_food_estimate
	add column guessed_grams int,
	add column understood_as varchar(100);
