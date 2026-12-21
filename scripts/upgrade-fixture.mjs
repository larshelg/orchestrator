// Remove the projections before constructing a pre-15 test database.
export const dropResearch = `
DROP TRIGGER immutable_research;
DROP TRIGGER no_research_workspace;
DROP TRIGGER fixed_workspace_attempt;
ALTER TABLE attempts DROP COLUMN read_only_research;
`;
export const dropOperational = `${dropResearch}
DROP TRIGGER update_operational_state;
DROP TRIGGER initial_task_state;
DROP TRIGGER task_state_edge;
DROP TABLE attempt_activity;
DROP TABLE cloud_routes;
DROP TABLE operation_sources;
DROP TABLE verification_heads;
`;
