// Backfill once, then update the corresponding state in the event writer's
// transaction. IDs are historical receipt / observation tokens, never offsets.
export const operationalState = `
CREATE TABLE attempt_activity (
  attempt_id INTEGER PRIMARY KEY REFERENCES attempts(id),
  id INTEGER NOT NULL, kind TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE cloud_routes (
  attempt_id INTEGER PRIMARY KEY REFERENCES attempts(id),
  generation INTEGER NOT NULL, approved INTEGER NOT NULL CHECK(approved IN (0,1))
);
CREATE TABLE operation_sources (
  source TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL
);
CREATE TABLE verification_heads (
  candidate TEXT PRIMARY KEY NOT NULL, run INTEGER NOT NULL
);

INSERT INTO attempt_activity
 SELECT attempt_id,id,kind,created_at FROM events WHERE id IN (
   SELECT max(id) FROM events WHERE task_id IS NOT NULL AND attempt_id IS NOT NULL GROUP BY attempt_id
 );
INSERT INTO cloud_routes
 SELECT attempt_id,id,kind='cloud_approved' FROM events WHERE id IN (
   SELECT max(id) FROM events WHERE kind IN ('cloud_approved','cloud_revoked') AND attempt_id IS NOT NULL GROUP BY attempt_id
 );
INSERT INTO operation_sources SELECT source,kind FROM events WHERE source IS NOT NULL;
INSERT INTO verification_heads SELECT detail,max(id) FROM events WHERE kind='verification_started' GROUP BY detail;

CREATE TRIGGER update_operational_state AFTER INSERT ON events BEGIN
 INSERT INTO attempt_activity SELECT NEW.attempt_id,NEW.id,NEW.kind,NEW.created_at
 WHERE NEW.task_id IS NOT NULL AND NEW.attempt_id IS NOT NULL
 ON CONFLICT(attempt_id) DO UPDATE SET id=excluded.id, kind=excluded.kind, created_at=excluded.created_at
 WHERE excluded.id>attempt_activity.id;

 INSERT INTO cloud_routes SELECT NEW.attempt_id,NEW.id,NEW.kind='cloud_approved'
 WHERE NEW.kind IN ('cloud_approved','cloud_revoked') AND NEW.attempt_id IS NOT NULL
 ON CONFLICT(attempt_id) DO UPDATE SET generation=excluded.generation,approved=excluded.approved
 WHERE excluded.generation>cloud_routes.generation;

 INSERT INTO operation_sources SELECT NEW.source,NEW.kind WHERE NEW.source IS NOT NULL;
 INSERT INTO verification_heads SELECT NEW.detail,NEW.id WHERE NEW.kind='verification_started'
 ON CONFLICT(candidate) DO UPDATE SET run=excluded.run WHERE excluded.run>verification_heads.run;
END;

CREATE TRIGGER initial_task_state BEFORE INSERT ON tasks WHEN NEW.state<>'queued'
BEGIN SELECT RAISE(ABORT,'Tasks start queued.'); END;
CREATE TRIGGER task_state_edge BEFORE UPDATE OF state ON tasks
WHEN NOT (
 (OLD.state='queued' AND NEW.state IN ('assigned','cancelled')) OR
 (OLD.state='assigned' AND NEW.state IN ('running','blocked','queued','cancelled')) OR
 (OLD.state IN ('running','blocked') AND NEW.state IN ('running','blocked','review','failed','queued','cancelled')) OR
 (OLD.state='review' AND NEW.state IN ('done','queued','failed')) OR
 (OLD.state='failed' AND NEW.state IN ('queued','failed'))
)
BEGIN SELECT RAISE(ABORT,'Invalid task transition.'); END;
`;
