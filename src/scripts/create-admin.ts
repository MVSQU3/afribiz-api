/**
 * Crée le premier compte admin.
 * Usage : npx ts-node src/scripts/create-admin.ts admin@afriqueexit.com +2250700000000 MotDePasseFort
 */
import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import dataSource from '../data-source';
import { User, UserRole, UserLanguage } from '../users/user.entity';

async function main() {
  const [email, phone, password] = process.argv.slice(2);
  if (!email || !phone || !password) {
    console.error('Usage: ts-node src/scripts/create-admin.ts <email> <phone> <password>');
    process.exit(1);
  }
  await dataSource.initialize();
  const repo = dataSource.getRepository(User);

  const existing = await repo.findOneBy({ email: email.toLowerCase() });
  if (existing) {
    existing.role = UserRole.ADMIN;
    await repo.save(existing);
    console.log(`Utilisateur existant promu admin : ${email}`);
  } else {
    await repo.save(
      repo.create({
        email: email.toLowerCase(),
        phone,
        passwordHash: await bcrypt.hash(password, 12),
        role: UserRole.ADMIN,
        firstName: 'Admin',
        lastName: 'Afriqueexit',
        country: 'CI',
        language: UserLanguage.FR,
        isVerified: true,
      }),
    );
    console.log(`Admin créé : ${email}`);
  }
  await dataSource.destroy();
}

void main();
