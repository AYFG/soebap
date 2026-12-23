package dev.soebap.nutrition.domain;

import java.math.BigDecimal;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.nutrition.api.NutritionSavedFoodData;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;

/** 자주 먹는 음식과 기본값 */
@Entity
public class NutritionSavedFood extends SyncedEntity<NutritionSavedFoodData> {

	private String name;

	private String amount;

	private Integer kcal;

	@Column(name = "protein_g")
	private BigDecimal proteinG;

	@Column(name = "carbs_g")
	private BigDecimal carbsG;

	@Column(name = "fat_g")
	private BigDecimal fatG;

	@Override
	protected void overwrite(NutritionSavedFoodData data) {
		this.name = data.name();
		this.amount = data.amount();
		this.kcal = data.kcal();
		this.proteinG = data.proteinG();
		this.carbsG = data.carbsG();
		this.fatG = data.fatG();
	}

	@Override
	protected NutritionSavedFoodData toData() {
		return new NutritionSavedFoodData(name, amount, kcal, proteinG, carbsG, fatG);
	}

}
