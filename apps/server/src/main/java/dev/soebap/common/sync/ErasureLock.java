package dev.soebap.common.sync;

import java.util.concurrent.locks.ReadWriteLock;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Supplier;

import org.springframework.stereotype.Component;

/**
 * 기록을 모두 지우는 동안 다른 작업이 기록을 다시 써넣지 못하게 한다. 업로드처럼 쓰는 작업은 서로 막지 않고, 지우는 작업만 혼자 한다.
 * 서버가 한 대뿐이라 자바의 잠금으로 충분하다.
 */
@Component
public class ErasureLock {

	private final ReadWriteLock lock = new ReentrantReadWriteLock();

	public <T> T using(Supplier<T> work) {
		lock.readLock().lock();
		try {
			return work.get();
		}
		finally {
			lock.readLock().unlock();
		}
	}

	public void erasing(Runnable work) {
		lock.writeLock().lock();
		try {
			work.run();
		}
		finally {
			lock.writeLock().unlock();
		}
	}

}
