package dev.soebap.common.sync;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

/** revision 판단. 스프링도 DB도 없이 확인한다. */
class SyncedEntityTests {

	private static final UUID ID = UUID.fromString("01890000-0000-7000-8000-000000000001");

	private static final UUID OWNER = UUID.randomUUID();

	@ParameterizedTest
	@CsvSource({ "4, false", "5, false", "6, true", "100, true" })
	void 저장된_revision_5보다_클_때만_받아들인다(long revision, boolean accepted) {
		assertThat(saved(5).accepts(OWNER, record(revision, "새 값"))).isEqualTo(accepted);
	}

	@Test
	void 다른_사용자의_기록이면_revision이_커도_거절한다() {
		assertThatExceptionOfType(SyncRejectedException.class)
			.isThrownBy(() -> saved(5).accepts(UUID.randomUUID(), record(6, "새 값")))
			.satisfies(ex -> assertThat(ex.code()).isEqualTo(RejectionCode.ID_CONFLICT));
	}

	@Test
	void 저장한_것을_그대로_돌려준다() {
		SyncRecord<String> record = new SyncRecord<>(ID, 7, true, "값");
		Note note = new Note();
		note.write(OWNER, record);
		assertThat(note.toRecord()).isEqualTo(record);
	}

	private static Note saved(long revision) {
		Note note = new Note();
		note.write(OWNER, record(revision, "처음 값"));
		return note;
	}

	private static SyncRecord<String> record(long revision, String text) {
		return new SyncRecord<>(ID, revision, false, text);
	}

	private static class Note extends SyncedEntity<String> {

		private String text;

		@Override
		protected void overwrite(String data) {
			this.text = data;
		}

		@Override
		protected String toData() {
			return text;
		}

	}

}
