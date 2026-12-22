package dev.soebap.common.api;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import org.springframework.beans.factory.annotation.Qualifier;

/** 조회만 할 수 있는 DB 계정으로 접속한 것. 통계를 읽는 {@code JdbcClient}에 붙인다. */
@Qualifier("readOnlyDatabase")
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.METHOD })
@Retention(RetentionPolicy.RUNTIME)
public @interface ReadOnlyDatabase {
}
