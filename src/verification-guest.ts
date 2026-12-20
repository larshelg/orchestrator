import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { guestNode, image } from "./verification-vm.js";

// The SDK is optional. Keep its small boundary here, outside the board process.
interface Builder {
  image(ref: string): Builder;
  pullPolicy(value: "never"): Builder;
  cpus(count: number): Builder;
  memory(size: unknown): Builder;
  user(user: string): Builder;
  network(
    fn: (net: { policy: (policy: unknown) => unknown }) => unknown,
  ): Builder;
  disableNetwork(): Builder;
  maxDurationSeconds(n: number): Builder;
  create(): Promise<{
    config(): Promise<unknown>;
    fs(): { copyFromHost: (from: string, to: string) => Promise<void> };
    execStream(
      command: string,
      args: string[],
    ): Promise<
      AsyncIterable<{ kind: string; data?: Uint8Array }> & {
        kill(): Promise<void>;
        wait(): Promise<{ code: number }>;
      }
    >;
    destroy(): Promise<void>;
  }>;
}
interface SDK {
  Sandbox: { builder: (name: string) => Builder };
  NetworkPolicy: { none: () => unknown };
  MiB: (size: number) => unknown;
}
const empty = z.array(z.unknown()).length(0);
export const guestPolicy = z.object({
  kind: z.literal("local"),
  unavailable: empty,
  redacted: empty,
  spec: z.object({
    image: z.object({
      Oci: z.object({
        reference: z.literal(image),
        rootDisk: z.object({
          kind: z.literal("managed"),
          sizeMib: z.literal(4096),
        }),
      }),
    }),
    resources: z.object({
      cpus: z.literal(2),
      maxCpus: z.literal(2),
      memoryMib: z.literal(1024),
      maxMemoryMib: z.literal(1024),
    }),
    runtime: z.object({ user: z.literal("1000:1000") }),
    env: z
      .array(
        z.object({ key: z.enum(["PATH", "NODE_VERSION", "YARN_VERSION"]) }),
      )
      .length(3),
    mounts: empty,
    patches: empty,
    pullPolicy: z.literal("never"),
    network: z.object({
      enabled: z.literal(false),
      ports: empty,
      secrets: z.object({ secrets: empty }),
      policy: z.object({
        defaultIngress: z.literal("deny"),
        defaultEgress: z.literal("deny"),
        rules: empty,
      }),
    }),
    lifecycle: z.object({ maxDurationSecs: z.literal(90) }),
  }),
});

// A single file transfer avoids mounts, tar metadata and special files. This
// script runs under the image's Node, outside the project's module resolution.
const unpack = `
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root="/home/node/check";
assert.equal(process.getuid(),1000);
assert.equal(process.getgid(),1000);
assert.equal(process.versions.node,"${guestNode}");
const data=fs.readFileSync("/tmp/source.json");
assert.equal(require("node:crypto").createHash("sha256").update(data).digest("hex"),process.argv[1]);
const write=process.argv[2]==="write";
if(write)fs.mkdirSync(root);
const files=JSON.parse(data);
for(const [name,mode,base64] of files){
 const file=path.resolve(root,name);
 assert(file.startsWith(root+"/"));
 if(write){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,Buffer.from(base64,"base64"),{flag:"wx",mode});
 }
 assert(fs.lstatSync(file).isFile());
 assert.equal(fs.readFileSync(file,"base64"),base64);
 assert.equal(fs.statSync(file).mode & 0o111,mode & 0o111);
}
for(const name of fs.readdirSync(root,{recursive:true})){
 const entry=fs.lstatSync(path.join(root,name));
 assert(entry.isDirectory() || (entry.isFile() && files.some(([key])=>key===name)));
}
`;

export async function guestController() {
  const home = process.cwd();
  const request = z
    .object({
      name: z.string().regex(/^coord-[a-f0-9]{24}$/),
      parent: z.int().positive(),
      tests: z.array(z.string()),
      sha: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .parse(JSON.parse(readFileSync(join(home, "request.json"), "utf8")));
  if (
    process.argv[3] !== request.name ||
    home !== join(dirname(process.env.MSB_HOME ?? ""), request.name)
  )
    throw Error("Invalid verification controller invocation.");
  // A dead supervisor cannot continue to authorize execution.
  const parentAlive = () => {
    if (process.ppid !== request.parent) process.exit(1);
  };
  parentAlive();
  setInterval(parentAlive, 200).unref();
  const url = pathToFileURL(
    join(
      dirname(process.env.MSB_HOME ?? ""),
      "node_modules/microsandbox/dist/index.js",
    ),
  );
  const sdk = (await import(url.href)) as SDK;
  const sb = await sdk.Sandbox.builder(request.name)
    .image(image)
    .pullPolicy("never")
    .cpus(2)
    .memory(sdk.MiB(1024))
    .user("1000:1000")
    .network((n) => n.policy(sdk.NetworkPolicy.none()))
    .disableNetwork()
    .maxDurationSeconds(90)
    .create();
  let bytes = 0;
  async function run(
    command: string,
    args: string[],
    failure: "snapshot" | "exit",
  ) {
    const handle = await sb.execStream(command, args);
    for await (const event of handle) {
      if (event.data) {
        bytes += event.data.length;
        if (bytes > 262144) {
          await handle.kill();
          return "output";
        }
      }
    }
    return (await handle.wait()).code === 0 ? "pass" : failure;
  }
  async function verify() {
    guestPolicy.parse(await sb.config());
    await sb.fs().copyFromHost(join(home, "files.json"), "/tmp/source.json");
    const inspect = (action: string) =>
      run(
        "/usr/local/bin/node",
        ["-e", unpack, request.sha, action],
        "snapshot",
      );
    const before = await inspect("write");
    if (before !== "pass") return before;
    const result = await run(
      "/bin/sh",
      [
        "-c",
        'cd /home/node/check && exec /usr/local/bin/node --test "$@"',
        "verify",
        ...request.tests,
      ],
      "exit",
    );
    return result === "pass" ? inspect("check") : result;
  }
  try {
    const status = await verify();
    console.log(JSON.stringify({ status, bytes: Math.min(bytes, 262144) }));
  } finally {
    await sb.destroy();
  }
}
