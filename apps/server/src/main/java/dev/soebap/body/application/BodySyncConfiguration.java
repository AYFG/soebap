package dev.soebap.body.application;

import dev.soebap.common.sync.JpaSyncHandler;
import dev.soebap.common.sync.RecordEraser;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.body.api.BodyGoalData;
import dev.soebap.body.api.BodyWeightData;
import dev.soebap.body.domain.BodyGoal;
import dev.soebap.body.domain.BodyWeight;
import dev.soebap.body.infra.BodyGoalRepository;
import dev.soebap.body.infra.BodyWeightRepository;
import jakarta.persistence.EntityManager;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 몸 모듈이 동기화하는 기록 종류. {@code @Order}는 상위 데이터가 먼저 오는 순서다. */
@Configuration(proxyBeanMethods = false)
class BodySyncConfiguration {

	@Bean
	@Order(301)
	SyncHandler<BodyWeightData> bodyWeightSync(BodyWeightRepository weights, EntityManager em) {
		return new JpaSyncHandler<>("body_weight", BodyWeightData.class, BodyWeight::new, weights, em);
	}

	@Bean
	@Order(302)
	SyncHandler<BodyGoalData> bodyGoalSync(BodyGoalRepository goals, EntityManager em) {
		return new JpaSyncHandler<>("body_goal", BodyGoalData.class, BodyGoal::new, goals, em);
	}

	@Bean
	RecordEraser bodyEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "body_weight", "body_goal");
	}

}
