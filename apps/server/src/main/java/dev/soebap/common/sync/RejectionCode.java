package dev.soebap.common.sync;

public enum RejectionCode {

	/** 서버가 모르는 종류 */
	UNKNOWN_TYPE,

	/** 값이 빠졌거나 범위를 벗어남 */
	INVALID_DATA,

	/** 가리키는 상위 기록이 없음 */
	PARENT_NOT_FOUND,

	/** 다른 사용자의 id와 겹침 */
	ID_CONFLICT

}
