import crypto from "node:crypto";
import readline from "node:readline";

interface GeneratedOperatorEntry {
  readonly username: string;
  readonly displayName: string;
  readonly passwordHash: string;
}

const USERNAME_REGEX = /^[a-z0-9._-]{2,64}$/;

function printUsage(): void {
  console.error(
    [
      "Usage:",
      "  Interactive multi-operator builder (recommended, hides passwords from shell history):",
      "    node scripts/hash-operator-password.ts --interactive",
      "",
      "  Single operator with hidden password prompt:",
      "    node scripts/hash-operator-password.ts <username> <displayName>",
      "",
      "  Single operator inline (password is visible in shell history):",
      "    node scripts/hash-operator-password.ts <username> <displayName> <password>",
      "",
      "  Single scrypt hash only:",
      "    node scripts/hash-operator-password.ts --hash-only <password>",
    ].join("\n")
  );
}

function normalizeUsername(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!USERNAME_REGEX.test(clean)) {
    throw new Error(
      "Username must be 2-64 characters using lowercase letters, numbers, '.', '_', or '-'."
    );
  }
  return clean;
}

function normalizeDisplayName(raw: string): string {
  const clean = raw.trim();
  if (clean.length < 1 || clean.length > 80) {
    throw new Error("Display name must be between 1 and 80 characters.");
  }
  return clean;
}

function hashPassword(password: string): string {
  if (!password) {
    throw new Error("Password cannot be empty.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, Buffer.from(salt, "hex"), 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

function askText(rl: readline.Interface, promptText: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => resolve(answer));
  });
}

function askHiddenPassword(promptText: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(
        new Error(
          "Interactive hidden input requires a TTY terminal. Pass arguments explicitly instead."
        )
      );
      return;
    }

    process.stderr.write(promptText);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    let value = "";
    const onData = (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      for (const ch of text) {
        if (ch === "\r" || ch === "\n") {
          cleanup();
          process.stderr.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          cleanup();
          process.stderr.write("\n");
          reject(new Error("Aborted by user."));
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stderr.write("\b \b");
          }
          continue;
        }
        if (ch >= " ") {
          value += ch;
          process.stderr.write("*");
        }
      }
    };

    const cleanup = () => {
      stdin.removeListener("data", onData);
      if (stdin.isTTY) {
        stdin.setRawMode(Boolean(wasRaw));
      }
      stdin.pause();
    };

    stdin.on("data", onData);
  });
}

async function runInteractiveBuilder(): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stderr,
  });

  const operators: GeneratedOperatorEntry[] = [];
  const seen = new Set<string>();

  try {
    const rawCount = await askText(rl, "How many operators (1-10, default 3)? ");
    const count = rawCount.trim() ? Number(rawCount.trim()) : 3;
    if (!Number.isInteger(count) || count < 1 || count > 10) {
      throw new Error("Operator count must be an integer between 1 and 10.");
    }

    for (let i = 1; i <= count; i += 1) {
      console.error(`\n--- Operator ${i} of ${count} ---`);
      const username = normalizeUsername(await askText(rl, "Username: "));
      if (seen.has(username)) {
        throw new Error(`Duplicate username "${username}".`);
      }
      seen.add(username);

      const displayName = normalizeDisplayName(
        await askText(rl, "Display name: ")
      );
      rl.pause();
      const password = await askHiddenPassword("Password (hidden): ");
      const confirm = await askHiddenPassword("Confirm password: ");
      rl.resume();

      if (password !== confirm) {
        throw new Error("Passwords did not match.");
      }

      operators.push({
        username,
        displayName,
        passwordHash: hashPassword(password),
      });
    }
  } finally {
    rl.close();
  }

  console.log("\n# Compact single-line format (.env.local or Vercel):");
  console.log(`CHECKIN_OPERATORS_JSON=${JSON.stringify(operators)}`);
  console.log("\n# Or readable per-operator entries (.env.local / Vercel):");
  operators.forEach((op, index) => {
    console.log(`CHECKIN_OPERATOR_${index + 1}=${JSON.stringify(op)}`);
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 1 && args[0] === "--interactive") {
    await runInteractiveBuilder();
    return;
  }

  if (args.length === 2 && args[0] === "--hash-only" && args[1]) {
    console.log(hashPassword(args[1]));
    return;
  }

  if (args.length === 2 && args[0] && args[1]) {
    const username = normalizeUsername(args[0]);
    const displayName = normalizeDisplayName(args[1]);
    const password = await askHiddenPassword("Password (hidden): ");
    const entry: GeneratedOperatorEntry = {
      username,
      displayName,
      passwordHash: hashPassword(password),
    };
    console.log(JSON.stringify(entry));
    return;
  }

  if (args.length === 3 && args[0] && args[1] && args[2]) {
    const entry: GeneratedOperatorEntry = {
      username: normalizeUsername(args[0]),
      displayName: normalizeDisplayName(args[1]),
      passwordHash: hashPassword(args[2]),
    };
    console.log(JSON.stringify(entry));
    return;
  }

  printUsage();
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Failed to generate hash.");
  process.exit(1);
});
