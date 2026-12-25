from pathlib import Path

from services.common.db import SQLiteRepository


def test_queue_dedupe_priority_retry_and_dead_state(tmp_path: Path) -> None:
    repo = SQLiteRepository(tmp_path / "q.db")
    try:
        j1 = repo.enqueue_job(job_type="fetch", payload={"repo": "a/b"}, dedupe_key="fetch:a/b", priority=50)
        dup = repo.enqueue_job(job_type="fetch", payload={"repo": "a/b"}, dedupe_key="fetch:a/b", priority=1)
        j2 = repo.enqueue_job(job_type="scan", payload={"repo": "c/d"}, dedupe_key="scan:c/d", priority=10, max_attempts=2)
        assert j1 is not None
        assert dup is None
        assert j2 is not None

        # Higher priority (lower number) claimed first
        claimed = repo.claim_job("worker-1")
        assert claimed is not None and claimed["id"] == j2["id"]
        assert claimed["attempts"] == 1

        # Fail once -> requeued (max_attempts=2)
        state = repo.fail_job(claimed["id"], "worker-1", "transient error")
        assert state == "queued"

        # Force run_after to past to simulate backoff elapsed
        repo._conn.execute("update jobs set run_after='2000-01-01T00:00:00+00:00' where id=?", (j2["id"],))
        repo._conn.commit()

        claimed2 = repo.claim_job("worker-2")
        assert claimed2 is not None and claimed2["id"] == j2["id"]
        assert claimed2["attempts"] == 2

        state2 = repo.fail_job(claimed2["id"], "worker-2", "permanent failure")
        assert state2 == "dead"

        # Admin retry requeues dead job
        assert repo.retry_dead_jobs(j2["id"]) == 1
        claimed3 = repo.claim_job("worker-3")
        assert claimed3 is not None and claimed3["id"] == j2["id"]
        repo.complete_job(claimed3["id"], "worker-3")
    finally:
        repo.close()


def test_lease_expiry_reaper(tmp_path: Path) -> None:
    repo = SQLiteRepository(tmp_path / "reap.db")
    try:
        j = repo.enqueue_job(job_type="fetch", payload={"repo": "x/y"}, dedupe_key="fetch:x/y")
        assert j is not None
        claimed = repo.claim_job("dead-worker", lease_seconds=60)
        assert claimed is not None
        repo._conn.execute("update jobs set lease_until='2000-01-01T00:00:00+00:00' where id=?", (claimed["id"],))
        repo._conn.commit()
        assert repo.reap_expired_leases() == 1
        reclaimed = repo.claim_job("healthy-worker")
        assert reclaimed is not None and reclaimed["id"] == claimed["id"]
    finally:
        repo.close()
