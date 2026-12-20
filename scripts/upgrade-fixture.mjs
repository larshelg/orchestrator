// Remove the projections before constructing a pre-15 test database.
export const dropOperational = `
DROP TRIGGER update_operational_state;
DROP TRIGGER initial_task_state;
DROP TRIGGER task_state_edge;
DROP TABLE attempt_activity;
DROP TABLE cloud_routes;
DROP TABLE operation_sources;
DROP TABLE verification_heads;
`;
