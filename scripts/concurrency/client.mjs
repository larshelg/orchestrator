// A private IPC hop. Clients echo opaque request IDs and never open the board.
process.on("message", ({ seq, command, receipt }) => {
  if (receipt) return process.send({ seq, ...receipt });
  if (command.op === "ready") return process.send({ seq, ready: true });
  if (command.op === "usage")
    return process.send({ seq, ...process.resourceUsage() });
  process.send({ seq, forward: true });
});
