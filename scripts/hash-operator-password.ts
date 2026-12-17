import crypto from "node:crypto";

function printUsage(): void {
  console.error(
    [
      "Usage:",
      "  node scripts/hash-operator-password.ts <username> <displayName> <password>",
      "",
      "Or generate a single hash:",
      "  node scripts/hash-operator-password.ts --hash-only <password>",
    ].join("\n")
  );
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, Buffer.from(salt, "hex"), 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

const args = process.argv.slice(2);

if (args.length === 2 && args[0] === "--hash-only" && args[1]) {
  console.log(hashPassword(args[1]));
  process.exit(0);
}

if (args.length === 3 && args[0] && args[1] && args[2]) {
  const entry = {
    username: args[0].trim().toLowerCase(),
    displayName: args[1].trim(),
    passwordHash: hashPassword(args[2]),
  };
  console.log(JSON.stringify(entry));
  process.exit(0);
}

printUsage();
process.exit(1);

