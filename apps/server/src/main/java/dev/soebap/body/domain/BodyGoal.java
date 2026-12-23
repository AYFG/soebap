package dev.soebap.body.domain;

import java.math.BigDecimal;
import java.time.LocalDate;

import dev.soebap.body.api.ActivityLevel;
import dev.soebap.body.api.BodyGoalData;
import dev.soebap.body.api.Sex;
import dev.soebap.common.sync.SyncedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 목표와 계산에 쓴 신체 정보 */
@Entity
public class BodyGoal extends SyncedEntity<BodyGoalData> {

	private LocalDate startDate;

	private BigDecimal targetWeightKg;

	private BigDecimal weeklyLossKg;

	private int kcal;

	@Column(name = "protein_g")
	private Integer proteinG;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private Sex sex;

	private BigDecimal heightCm;

	private Integer birthYear;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private ActivityLevel activity;

	@Override
	protected void overwrite(BodyGoalData data) {
		this.startDate = data.startDate();
		this.targetWeightKg = data.targetWeightKg();
		this.weeklyLossKg = data.weeklyLossKg();
		this.kcal = data.kcal();
		this.proteinG = data.proteinG();
		this.sex = data.sex();
		this.heightCm = data.heightCm();
		this.birthYear = data.birthYear();
		this.activity = data.activity();
	}

	@Override
	protected BodyGoalData toData() {
		return new BodyGoalData(startDate, targetWeightKg, weeklyLossKg, kcal, proteinG, sex, heightCm,
				birthYear, activity);
	}

}
