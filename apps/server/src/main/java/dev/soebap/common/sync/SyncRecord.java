package dev.soebap.common.sync;

import java.util.UUID;

/** 휴대폰과 주고받는 기록 하나. {@code data}의 모양은 종류마다 다르다. */
public record SyncRecord<D>(UUID id, long revision, boolean deleted, D data) {
}
