package dev.soebap.nutrition.domain;

import java.time.Instant;
import java.time.LocalDate;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.nutrition.api.MealSlot;
import dev.soebap.nutrition.api.MealStatus;
import dev.soebap.nutrition.api.NutritionMealData;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 끼니 */
@Entity
public class NutritionMeal extends SyncedEntity<NutritionMealData> {

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private MealSlot slot;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private MealStatus status;

	private LocalDate date;

	private Instant eatenAt;

	private String note;

	@Override
	protected void overwrite(NutritionMealData data) {
		this.slot = data.slot();
		this.status = data.status();
		this.date = data.date();
		this.eatenAt = data.eatenAt();
		this.note = data.note();
	}

	@Override
	protected NutritionMealData toData() {
		return new NutritionMealData(slot, status, date, eatenAt, note);
	}

}
