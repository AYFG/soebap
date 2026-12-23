package dev.soebap.nutrition.domain;

import java.math.BigDecimal;
import java.util.UUID;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.nutrition.api.FoodSource;
import dev.soebap.nutrition.api.NutritionMealItemData;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 끼니에 먹은 음식 하나 */
@Entity
public class NutritionMealItem extends SyncedEntity<NutritionMealItemData> {

	private UUID mealId;

	private String name;

	private String amount;

	private Integer kcal;

	@Column(name = "protein_g")
	private BigDecimal proteinG;

	@Column(name = "carbs_g")
	private BigDecimal carbsG;

	@Column(name = "fat_g")
	private BigDecimal fatG;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private FoodSource source;

	@Override
	protected void overwrite(NutritionMealItemData data) {
		this.mealId = data.mealId();
		this.name = data.name();
		this.amount = data.amount();
		this.kcal = data.kcal();
		this.proteinG = data.proteinG();
		this.carbsG = data.carbsG();
		this.fatG = data.fatG();
		this.source = data.source();
	}

	@Override
	protected NutritionMealItemData toData() {
		return new NutritionMealItemData(mealId, name, amount, kcal, proteinG, carbsG, fatG, source);
	}

}
