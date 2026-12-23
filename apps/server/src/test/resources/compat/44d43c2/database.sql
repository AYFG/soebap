/*M!999999\- enable the sandbox mode */ 

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*M!100616 SET @OLD_NOTE_VERBOSITY=@@NOTE_VERBOSITY, NOTE_VERBOSITY=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `EVENT_PUBLICATION` (
  `ID` varchar(36) NOT NULL,
  `LISTENER_ID` varchar(512) NOT NULL,
  `EVENT_TYPE` varchar(512) NOT NULL,
  `SERIALIZED_EVENT` varchar(4000) NOT NULL,
  `PUBLICATION_DATE` timestamp(6) NOT NULL,
  `COMPLETION_DATE` timestamp(6) NULL DEFAULT NULL,
  `STATUS` varchar(20) DEFAULT NULL,
  `COMPLETION_ATTEMPTS` int(11) DEFAULT NULL,
  `LAST_RESUBMISSION_DATE` timestamp(6) NULL DEFAULT NULL,
  PRIMARY KEY (`ID`),
  KEY `EVENT_PUBLICATION_BY_COMPLETION_DATE_IDX` (`COMPLETION_DATE`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `EVENT_PUBLICATION` DISABLE KEYS */;
/*!40000 ALTER TABLE `EVENT_PUBLICATION` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `assistant_model_call` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `question_id` uuid NOT NULL,
  `called_at` datetime(3) NOT NULL,
  `model` varchar(100) NOT NULL,
  `outcome` varchar(50) NOT NULL,
  `input_tokens` bigint(20) DEFAULT NULL,
  `cache_write_tokens` bigint(20) DEFAULT NULL,
  `cache_read_tokens` bigint(20) DEFAULT NULL,
  `output_tokens` bigint(20) DEFAULT NULL,
  `cost_usd` decimal(12,6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_assistant_model_call_called_at` (`user_id`,`called_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `assistant_model_call` DISABLE KEYS */;
INSERT INTO `assistant_model_call` VALUES
('01890000-0000-7000-8000-000000000052','71d55a41-aaac-46e6-b029-3b772a068e60','01890000-0000-7000-8000-000000000050','2026-12-14 12:00:01.000','claude-sonnet-5-6','end_turn',100,2000,3000,400,0.010000);
/*!40000 ALTER TABLE `assistant_model_call` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `assistant_question` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `conversation_id` uuid NOT NULL,
  `question` varchar(1000) NOT NULL,
  `status` varchar(20) NOT NULL,
  `answer` text DEFAULT NULL,
  `asked_at` datetime(3) NOT NULL,
  `started_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_assistant_question_conversation` (`user_id`,`conversation_id`,`asked_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `assistant_question` DISABLE KEYS */;
INSERT INTO `assistant_question` VALUES
('01890000-0000-7000-8000-000000000050','71d55a41-aaac-46e6-b029-3b772a068e60','01890000-0000-7000-8000-000000000051','가상의 질문','ANSWERED','가상의 답','2026-12-14 12:00:00.123','2026-12-14 12:00:00.123');
/*!40000 ALTER TABLE `assistant_question` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `auth_account` (
  `id` uuid NOT NULL,
  `username` varchar(100) NOT NULL,
  `password_hash` varchar(200) NOT NULL,
  `created_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_auth_account_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `auth_account` DISABLE KEYS */;
INSERT INTO `auth_account` VALUES
('71d55a41-aaac-46e6-b029-3b772a068e60','tester','{bcrypt}$2a$10$mZF3HYmgqpkBnxbhlTCcpuxL5gosqjMLpEwYnAmtNxveCfxo/QlIK','2026-12-23 13:07:06.465');
/*!40000 ALTER TABLE `auth_account` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `body_goal` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `start_date` date NOT NULL,
  `target_weight_kg` decimal(5,2) NOT NULL,
  `weekly_loss_kg` decimal(4,2) NOT NULL,
  `kcal` int(11) NOT NULL,
  `protein_g` int(11) NOT NULL,
  `sex` varchar(20) NOT NULL,
  `height_cm` decimal(4,1) NOT NULL,
  `birth_year` int(11) NOT NULL,
  `activity` varchar(20) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_body_goal_user` (`user_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `body_goal` DISABLE KEYS */;
INSERT INTO `body_goal` VALUES
('01890000-0000-7000-8000-000000000042','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'2026-12-01',67.50,0.35,2050,120,'FEMALE',170.5,1990,'NORMAL');
/*!40000 ALTER TABLE `body_goal` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `body_weight` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `date` date NOT NULL,
  `weight_kg` decimal(5,2) NOT NULL,
  `measured_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_body_weight_user` (`user_id`,`id`),
  KEY `ix_body_weight_date` (`user_id`,`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `body_weight` DISABLE KEYS */;
INSERT INTO `body_weight` VALUES
('01890000-0000-7000-8000-000000000040','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'2026-12-14',70.35,'2026-12-13 22:00:00.000'),
('01890000-0000-7000-8000-000000000041','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'2026-12-15',70.10,NULL);
/*!40000 ALTER TABLE `body_weight` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `device` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `name` varchar(100) NOT NULL,
  `token_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `created_at` datetime(3) NOT NULL,
  `revoked_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_device_token_hash` (`token_hash`),
  KEY `ix_device_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `device` DISABLE KEYS */;
INSERT INTO `device` VALUES
('a8d821f6-1b0f-46f8-bc54-fd2ad3e1e1d6','71d55a41-aaac-46e6-b029-3b772a068e60','가상의 휴대폰','755fe925f331b5b509659ac7b51e9bec0d74f56323ee9f9d1ae9fb719b9e1692','2026-12-23 13:07:28.087',NULL);
/*!40000 ALTER TABLE `device` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `device_pairing_code` (
  `user_id` uuid NOT NULL,
  `code_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `expires_at` datetime(3) NOT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uk_device_pairing_code_hash` (`code_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `device_pairing_code` DISABLE KEYS */;
/*!40000 ALTER TABLE `device_pairing_code` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `flyway_schema_history` (
  `installed_rank` int(11) NOT NULL,
  `version` varchar(50) DEFAULT NULL,
  `description` varchar(200) NOT NULL,
  `type` varchar(20) NOT NULL,
  `script` varchar(1000) NOT NULL,
  `checksum` int(11) DEFAULT NULL,
  `installed_by` varchar(100) NOT NULL,
  `installed_on` timestamp NOT NULL DEFAULT current_timestamp(),
  `execution_time` int(11) NOT NULL,
  `success` tinyint(1) NOT NULL,
  PRIMARY KEY (`installed_rank`),
  KEY `flyway_schema_history_s_idx` (`success`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `flyway_schema_history` DISABLE KEYS */;
INSERT INTO `flyway_schema_history` VALUES
(1,'1','create auth account','SQL','V1__create_auth_account.sql',-1952817398,'soebap','2026-12-23 13:06:59',27,1),
(2,'2','create device','SQL','V2__create_device.sql',-168544801,'soebap','2026-12-23 13:06:59',24,1),
(3,'3','create device pairing code','SQL','V3__create_device_pairing_code.sql',1451014459,'soebap','2026-12-23 13:06:59',19,1),
(4,'4','create workout exercise','SQL','V4__create_workout_exercise.sql',-2129687736,'soebap','2026-12-23 13:06:59',20,1),
(5,'5','create workout routine','SQL','V5__create_workout_routine.sql',89155740,'soebap','2026-12-23 13:06:59',21,1),
(6,'6','create workout routine exercise','SQL','V6__create_workout_routine_exercise.sql',1575990460,'soebap','2026-12-23 13:06:59',28,1),
(7,'7','create workout session','SQL','V7__create_workout_session.sql',-395424507,'soebap','2026-12-23 13:06:59',22,1),
(8,'8','create workout session exercise','SQL','V8__create_workout_session_exercise.sql',-1283448416,'soebap','2026-12-23 13:06:59',36,1),
(9,'9','create workout set','SQL','V9__create_workout_set.sql',-1729848478,'soebap','2026-12-23 13:06:59',53,1),
(10,'10','create workout cardio','SQL','V10__create_workout_cardio.sql',1159717114,'soebap','2026-12-23 13:06:59',22,1),
(11,'11','create nutrition meal','SQL','V11__create_nutrition_meal.sql',-1673236073,'soebap','2026-12-23 13:06:59',21,1),
(12,'12','create nutrition meal item','SQL','V12__create_nutrition_meal_item.sql',814209137,'soebap','2026-12-23 13:06:59',32,1),
(13,'13','create nutrition saved food','SQL','V13__create_nutrition_saved_food.sql',-1557225546,'soebap','2026-12-23 13:06:59',16,1),
(14,'14','create body weight','SQL','V14__create_body_weight.sql',-1218627888,'soebap','2026-12-23 13:06:59',19,1),
(15,'15','create body goal','SQL','V15__create_body_goal.sql',978182051,'soebap','2026-12-23 13:06:59',21,1),
(16,'16','create oauth2 registered client','SQL','V16__create_oauth2_registered_client.sql',330313629,'soebap','2026-12-23 13:06:59',33,1),
(17,'17','create oauth2 authorization','SQL','V17__create_oauth2_authorization.sql',1336572987,'soebap','2026-12-23 13:06:59',18,1),
(18,'18','create oauth2 authorization consent','SQL','V18__create_oauth2_authorization_consent.sql',940562470,'soebap','2026-12-23 13:07:00',18,1),
(19,'19','create user entities','SQL','V19__create_user_entities.sql',-1098672832,'soebap','2026-12-23 13:07:00',20,1),
(20,'20','create user credentials','SQL','V20__create_user_credentials.sql',-1012811536,'soebap','2026-12-23 13:07:00',24,1),
(21,'21','create sync status','SQL','V21__create_sync_status.sql',-60627384,'soebap','2026-12-23 13:07:00',16,1),
(22,'22','add date indexes','SQL','V22__add_date_indexes.sql',-1462907318,'soebap','2026-12-23 13:07:00',116,1),
(23,'23','create nutrition photo analysis','SQL','V23__create_nutrition_photo_analysis.sql',1169201690,'soebap','2026-12-23 13:07:00',21,1),
(24,'24','create event publication','SQL','V24__create_event_publication.sql',2102066809,'soebap','2026-12-23 13:07:00',46,1),
(25,'25','create report weekly summary','SQL','V25__create_report_weekly_summary.sql',-2073882964,'soebap','2026-12-23 13:07:00',14,1),
(26,'26','create report weekly build','SQL','V26__create_report_weekly_build.sql',-1617612286,'soebap','2026-12-23 13:07:00',14,1),
(27,'27','create assistant question','SQL','V27__create_assistant_question.sql',-1518431255,'soebap','2026-12-23 13:07:00',25,1),
(28,'28','create assistant model call','SQL','V28__create_assistant_model_call.sql',-683981427,'soebap','2026-12-23 13:07:00',18,1);
/*!40000 ALTER TABLE `flyway_schema_history` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `nutrition_meal` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `slot` varchar(20) NOT NULL,
  `status` varchar(20) NOT NULL,
  `date` date NOT NULL,
  `eaten_at` datetime(3) DEFAULT NULL,
  `note` varchar(1000) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_nutrition_meal_user` (`user_id`,`id`),
  KEY `ix_nutrition_meal_date` (`user_id`,`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `nutrition_meal` DISABLE KEYS */;
INSERT INTO `nutrition_meal` VALUES
('01890000-0000-7000-8000-000000000030','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'LUNCH','EATEN','2026-12-14','2026-12-14 03:20:00.000','가상의 메모'),
('01890000-0000-7000-8000-000000000031','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'BREAKFAST','SKIPPED','2026-12-14',NULL,NULL),
('01890000-0000-7000-8000-000000000032','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'DINNER','SKIPPED','2026-12-14',NULL,NULL);
/*!40000 ALTER TABLE `nutrition_meal` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `nutrition_meal_item` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `meal_id` uuid NOT NULL,
  `name` varchar(100) NOT NULL,
  `amount` varchar(50) NOT NULL,
  `kcal` int(11) DEFAULT NULL,
  `protein_g` decimal(4,1) DEFAULT NULL,
  `source` varchar(20) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_nutrition_meal_item_meal` (`meal_id`),
  KEY `ix_nutrition_meal_item_user` (`user_id`,`id`),
  CONSTRAINT `fk_nutrition_meal_item_meal` FOREIGN KEY (`meal_id`) REFERENCES `nutrition_meal` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `nutrition_meal_item` DISABLE KEYS */;
INSERT INTO `nutrition_meal_item` VALUES
('01890000-0000-7000-8000-000000000033','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000030','가상의 도시락','1개',520,31.5,'AI_EDITED'),
('01890000-0000-7000-8000-000000000034','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000030','김치','조금',NULL,NULL,'MANUAL');
/*!40000 ALTER TABLE `nutrition_meal_item` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `nutrition_photo_analysis` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `date` date NOT NULL,
  `requested_at` datetime(3) NOT NULL,
  `model` varchar(100) NOT NULL,
  `status` varchar(20) NOT NULL,
  `input_tokens` bigint(20) DEFAULT NULL,
  `output_tokens` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_nutrition_photo_analysis_date` (`user_id`,`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `nutrition_photo_analysis` DISABLE KEYS */;
INSERT INTO `nutrition_photo_analysis` VALUES
('01890000-0000-7000-8000-000000000053','71d55a41-aaac-46e6-b029-3b772a068e60','2026-12-14','2026-12-14 12:00:00.000','claude-opus-5-6','SUCCEEDED',2400,180);
/*!40000 ALTER TABLE `nutrition_photo_analysis` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `nutrition_saved_food` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `name` varchar(100) NOT NULL,
  `amount` varchar(50) NOT NULL,
  `kcal` int(11) DEFAULT NULL,
  `protein_g` decimal(4,1) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_nutrition_saved_food_user` (`user_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `nutrition_saved_food` DISABLE KEYS */;
INSERT INTO `nutrition_saved_food` VALUES
('01890000-0000-7000-8000-000000000035','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'바나나','1개',100,1.1);
/*!40000 ALTER TABLE `nutrition_saved_food` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `oauth2_authorization` (
  `id` varchar(100) NOT NULL,
  `registered_client_id` varchar(100) NOT NULL,
  `principal_name` varchar(200) NOT NULL,
  `authorization_grant_type` varchar(100) NOT NULL,
  `authorized_scopes` varchar(1000) DEFAULT NULL,
  `attributes` text DEFAULT NULL,
  `state` varchar(500) DEFAULT NULL,
  `authorization_code_value` text DEFAULT NULL,
  `authorization_code_issued_at` datetime(3) DEFAULT NULL,
  `authorization_code_expires_at` datetime(3) DEFAULT NULL,
  `authorization_code_metadata` text DEFAULT NULL,
  `access_token_value` text DEFAULT NULL,
  `access_token_issued_at` datetime(3) DEFAULT NULL,
  `access_token_expires_at` datetime(3) DEFAULT NULL,
  `access_token_metadata` text DEFAULT NULL,
  `access_token_type` varchar(100) DEFAULT NULL,
  `access_token_scopes` varchar(1000) DEFAULT NULL,
  `oidc_id_token_value` text DEFAULT NULL,
  `oidc_id_token_issued_at` datetime(3) DEFAULT NULL,
  `oidc_id_token_expires_at` datetime(3) DEFAULT NULL,
  `oidc_id_token_metadata` text DEFAULT NULL,
  `refresh_token_value` text DEFAULT NULL,
  `refresh_token_issued_at` datetime(3) DEFAULT NULL,
  `refresh_token_expires_at` datetime(3) DEFAULT NULL,
  `refresh_token_metadata` text DEFAULT NULL,
  `user_code_value` text DEFAULT NULL,
  `user_code_issued_at` datetime(3) DEFAULT NULL,
  `user_code_expires_at` datetime(3) DEFAULT NULL,
  `user_code_metadata` text DEFAULT NULL,
  `device_code_value` text DEFAULT NULL,
  `device_code_issued_at` datetime(3) DEFAULT NULL,
  `device_code_expires_at` datetime(3) DEFAULT NULL,
  `device_code_metadata` text DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `oauth2_authorization` DISABLE KEYS */;
/*!40000 ALTER TABLE `oauth2_authorization` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `oauth2_authorization_consent` (
  `registered_client_id` varchar(100) NOT NULL,
  `principal_name` varchar(200) NOT NULL,
  `authorities` varchar(1000) NOT NULL,
  PRIMARY KEY (`registered_client_id`,`principal_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `oauth2_authorization_consent` DISABLE KEYS */;
/*!40000 ALTER TABLE `oauth2_authorization_consent` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `oauth2_registered_client` (
  `id` varchar(100) NOT NULL,
  `client_id` varchar(100) NOT NULL,
  `client_id_issued_at` datetime(3) NOT NULL,
  `client_secret` varchar(200) DEFAULT NULL,
  `client_secret_expires_at` datetime(3) DEFAULT NULL,
  `client_name` varchar(200) NOT NULL,
  `client_authentication_methods` varchar(1000) NOT NULL,
  `authorization_grant_types` varchar(1000) NOT NULL,
  `redirect_uris` varchar(1000) DEFAULT NULL,
  `post_logout_redirect_uris` varchar(1000) DEFAULT NULL,
  `scopes` varchar(1000) NOT NULL,
  `client_settings` varchar(2000) NOT NULL,
  `token_settings` varchar(2000) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_oauth2_registered_client_client_id` (`client_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `oauth2_registered_client` DISABLE KEYS */;
/*!40000 ALTER TABLE `oauth2_registered_client` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_weekly_build` (
  `user_id` uuid NOT NULL,
  `built_at` datetime(3) NOT NULL,
  PRIMARY KEY (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `report_weekly_build` DISABLE KEYS */;
INSERT INTO `report_weekly_build` VALUES
('71d55a41-aaac-46e6-b029-3b772a068e60','2026-12-23 13:07:28.864');
/*!40000 ALTER TABLE `report_weekly_build` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_weekly_summary` (
  `user_id` uuid NOT NULL,
  `week_start` date NOT NULL,
  `workouts` int(11) NOT NULL,
  `sets` int(11) NOT NULL,
  `volume_kg` double NOT NULL,
  `sets_without_volume` int(11) NOT NULL,
  `cardio_count` int(11) NOT NULL,
  `cardio_minutes` int(11) NOT NULL,
  `cardio_km` double NOT NULL,
  `avg_kcal` double DEFAULT NULL,
  `avg_protein_g` double DEFAULT NULL,
  `ai_estimated_share` double DEFAULT NULL,
  `foods_without_kcal` int(11) NOT NULL,
  `complete_days` int(11) NOT NULL,
  `target_kcal` int(11) DEFAULT NULL,
  `target_protein_g` int(11) DEFAULT NULL,
  `weight_before_kg` double DEFAULT NULL,
  `weight_kg` double DEFAULT NULL,
  PRIMARY KEY (`user_id`,`week_start`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `report_weekly_summary` DISABLE KEYS */;
INSERT INTO `report_weekly_summary` VALUES
('71d55a41-aaac-46e6-b029-3b772a068e60','2026-12-14',2,1,500,0,2,30,2,520,31.5,1,1,1,2050,120,NULL,70.225);
/*!40000 ALTER TABLE `report_weekly_summary` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_status` (
  `user_id` uuid NOT NULL,
  `last_synced_at` datetime(3) NOT NULL,
  PRIMARY KEY (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `sync_status` DISABLE KEYS */;
INSERT INTO `sync_status` VALUES
('71d55a41-aaac-46e6-b029-3b772a068e60','2026-12-23 13:07:28.819');
/*!40000 ALTER TABLE `sync_status` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_credentials` (
  `credential_id` varchar(700) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `user_entity_user_id` varchar(200) NOT NULL,
  `public_key` blob NOT NULL,
  `signature_count` bigint(20) NOT NULL,
  `uv_initialized` tinyint(1) NOT NULL,
  `backup_eligible` tinyint(1) NOT NULL,
  `authenticator_transports` varchar(200) DEFAULT NULL,
  `public_key_credential_type` varchar(100) DEFAULT NULL,
  `backup_state` tinyint(1) NOT NULL,
  `attestation_object` blob DEFAULT NULL,
  `attestation_client_data_json` blob DEFAULT NULL,
  `created` datetime(3) NOT NULL,
  `last_used` datetime(3) NOT NULL,
  `label` varchar(200) NOT NULL,
  PRIMARY KEY (`credential_id`),
  KEY `ix_user_credentials_user` (`user_entity_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `user_credentials` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_credentials` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_entities` (
  `id` varchar(200) NOT NULL,
  `name` varchar(100) NOT NULL,
  `display_name` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_entities_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `user_entities` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_entities` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_cardio` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `kind` varchar(20) NOT NULL,
  `date` date NOT NULL,
  `duration_seconds` int(11) NOT NULL,
  `distance_meters` int(11) DEFAULT NULL,
  `speed_level` decimal(4,1) DEFAULT NULL,
  `incline` decimal(4,1) DEFAULT NULL,
  `resistance` decimal(4,1) DEFAULT NULL,
  `session_id` uuid DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_workout_cardio_session` (`session_id`),
  KEY `ix_workout_cardio_user` (`user_id`,`id`),
  KEY `ix_workout_cardio_date` (`user_id`,`date`),
  CONSTRAINT `fk_workout_cardio_session` FOREIGN KEY (`session_id`) REFERENCES `workout_session` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_cardio` DISABLE KEYS */;
INSERT INTO `workout_cardio` VALUES
('01890000-0000-7000-8000-000000000026','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'ROWING','2026-12-14',600,2000,NULL,NULL,5.5,'01890000-0000-7000-8000-000000000020'),
('01890000-0000-7000-8000-000000000027','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'STAIR_CLIMBER','2026-12-15',1200,NULL,7.5,NULL,NULL,NULL);
/*!40000 ALTER TABLE `workout_cardio` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_exercise` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `name` varchar(100) NOT NULL,
  `body_part` varchar(20) NOT NULL,
  `equipment` varchar(20) NOT NULL,
  `bar_weight_kg` decimal(5,2) DEFAULT NULL,
  `rest_seconds` int(11) NOT NULL,
  `increment_kg` decimal(5,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_workout_exercise_user` (`user_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_exercise` DISABLE KEYS */;
INSERT INTO `workout_exercise` VALUES
('01890000-0000-7000-8000-000000000001','71d55a41-aaac-46e6-b029-3b772a068e60',3,0,'벤치프레스','CHEST','BARBELL',20.00,120,2.50),
('01890000-0000-7000-8000-000000000002','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'풀업','BACK','BODYWEIGHT',NULL,90,1.25);
/*!40000 ALTER TABLE `workout_exercise` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_routine` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `name` varchar(100) NOT NULL,
  `position` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_workout_routine_user` (`user_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_routine` DISABLE KEYS */;
INSERT INTO `workout_routine` VALUES
('01890000-0000-7000-8000-000000000010','71d55a41-aaac-46e6-b029-3b772a068e60',2,0,'가슴·등',0),
('01890000-0000-7000-8000-000000000011','71d55a41-aaac-46e6-b029-3b772a068e60',4,1,'지운 루틴',1);
/*!40000 ALTER TABLE `workout_routine` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_routine_exercise` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `routine_id` uuid NOT NULL,
  `exercise_id` uuid NOT NULL,
  `position` int(11) NOT NULL,
  `target_sets` int(11) NOT NULL,
  `min_reps` int(11) NOT NULL,
  `max_reps` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_workout_routine_exercise_routine` (`routine_id`),
  KEY `fk_workout_routine_exercise_exercise` (`exercise_id`),
  KEY `ix_workout_routine_exercise_user` (`user_id`,`id`),
  CONSTRAINT `fk_workout_routine_exercise_exercise` FOREIGN KEY (`exercise_id`) REFERENCES `workout_exercise` (`id`),
  CONSTRAINT `fk_workout_routine_exercise_routine` FOREIGN KEY (`routine_id`) REFERENCES `workout_routine` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_routine_exercise` DISABLE KEYS */;
INSERT INTO `workout_routine_exercise` VALUES
('01890000-0000-7000-8000-000000000012','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000010','01890000-0000-7000-8000-000000000001',0,3,8,12);
/*!40000 ALTER TABLE `workout_routine_exercise` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_session` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `routine_id` uuid NOT NULL,
  `date` date NOT NULL,
  `started_at` datetime(3) DEFAULT NULL,
  `ended_at` datetime(3) DEFAULT NULL,
  `auto_ended` tinyint(1) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_workout_session_routine` (`routine_id`),
  KEY `ix_workout_session_user` (`user_id`,`id`),
  KEY `ix_workout_session_date` (`user_id`,`date`),
  CONSTRAINT `fk_workout_session_routine` FOREIGN KEY (`routine_id`) REFERENCES `workout_routine` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_session` DISABLE KEYS */;
INSERT INTO `workout_session` VALUES
('01890000-0000-7000-8000-000000000020','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000010','2026-12-14','2026-12-14 10:00:00.123','2026-12-14 11:05:00.000',0),
('01890000-0000-7000-8000-000000000021','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000011','2026-12-16',NULL,NULL,1);
/*!40000 ALTER TABLE `workout_session` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_session_exercise` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `session_id` uuid NOT NULL,
  `exercise_id` uuid NOT NULL,
  `position` int(11) NOT NULL,
  `target_sets` int(11) NOT NULL,
  `min_reps` int(11) NOT NULL,
  `max_reps` int(11) NOT NULL,
  `status` varchar(20) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_workout_session_exercise_session` (`session_id`),
  KEY `fk_workout_session_exercise_exercise` (`exercise_id`),
  KEY `ix_workout_session_exercise_user` (`user_id`,`id`),
  CONSTRAINT `fk_workout_session_exercise_exercise` FOREIGN KEY (`exercise_id`) REFERENCES `workout_exercise` (`id`),
  CONSTRAINT `fk_workout_session_exercise_session` FOREIGN KEY (`session_id`) REFERENCES `workout_session` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_session_exercise` DISABLE KEYS */;
INSERT INTO `workout_session_exercise` VALUES
('01890000-0000-7000-8000-000000000022','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000020','01890000-0000-7000-8000-000000000001',0,3,8,12,'ACTIVE'),
('01890000-0000-7000-8000-000000000023','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000020','01890000-0000-7000-8000-000000000002',1,3,5,8,'SKIPPED');
/*!40000 ALTER TABLE `workout_session_exercise` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workout_set` (
  `id` uuid NOT NULL,
  `user_id` uuid NOT NULL,
  `revision` bigint(20) NOT NULL,
  `deleted` tinyint(1) NOT NULL,
  `session_exercise_id` uuid NOT NULL,
  `set_number` int(11) NOT NULL,
  `weight_kg` decimal(5,2) NOT NULL,
  `reps` int(11) NOT NULL,
  `warmup` tinyint(1) NOT NULL,
  `rpe` int(11) DEFAULT NULL,
  `completed_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_workout_set_session_exercise` (`session_exercise_id`),
  KEY `ix_workout_set_user` (`user_id`,`id`),
  CONSTRAINT `fk_workout_set_session_exercise` FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercise` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
/*!40000 ALTER TABLE `workout_set` DISABLE KEYS */;
INSERT INTO `workout_set` VALUES
('01890000-0000-7000-8000-000000000024','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000022',1,62.50,8,0,9,'2026-12-14 10:05:00.000'),
('01890000-0000-7000-8000-000000000025','71d55a41-aaac-46e6-b029-3b772a068e60',1,0,'01890000-0000-7000-8000-000000000023',1,-10.25,5,1,NULL,NULL);
/*!40000 ALTER TABLE `workout_set` ENABLE KEYS */;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*M!100616 SET NOTE_VERBOSITY=@OLD_NOTE_VERBOSITY */;

