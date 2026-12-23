package dev.soebap.sync.application;

import java.util.List;
import java.util.UUID;

import dev.soebap.common.sync.ErasureLock;
import dev.soebap.common.sync.RecordEraser;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** 한 사용자의 기록을 모두 지운다. 하나라도 실패하면 아무것도 지우지 않는다. */
@Service
public class MyDataEraser {

	private final List<RecordEraser> erasers;

	private final ErasureLock lock;

	private final TransactionTemplate transaction;

	MyDataEraser(List<RecordEraser> erasers, ErasureLock lock, TransactionTemplate transaction) {
		this.erasers = erasers;
		this.lock = lock;
		this.transaction = transaction;
	}

	public void erase(UUID userId) {
		// 커밋한 뒤에 잠금을 풀어야 기다리던 업로드가 기기 토큰이 사라진 것을 본다.
		lock.erasing(() -> transaction.executeWithoutResult(status -> erasers.forEach(each -> each.erase(userId))));
	}

}
