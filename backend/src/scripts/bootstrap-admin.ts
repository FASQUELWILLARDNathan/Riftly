import "dotenv/config";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { bootstrapAdmin } from "../modules/admin/admin.service";

async function main() {
  const email = z.string().trim().email().safeParse(process.argv[2]);
  if (!email.success || process.argv.length !== 3) {
    console.error("Usage : npm run admin:bootstrap -- adresse@exemple.fr");
    process.exitCode = 1;
    return;
  }
  try {
    const username = await bootstrapAdmin(email.data);
    console.log(`Le compte « ${username} » est administrateur. Ouvrez une nouvelle session.`);
  } catch (error) {
    const expected = error instanceof Error && "statusCode" in error;
    console.error(expected ? error.message : "Activation impossible. Vérifiez la connexion PostgreSQL et les migrations.");
    process.exitCode = 1;
  }
}

void main().finally(() => prisma.$disconnect());
