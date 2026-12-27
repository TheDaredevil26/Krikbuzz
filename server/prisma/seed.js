require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const SALT_ROUNDS = 10;

async function ensureDemoMatch(prisma) {
  return prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      title: 'India vs Australia — 1st T20I',
      teamA: 'IND',
      teamB: 'AUS',
      status: 'LIVE',
      cycle: 1,
      currentInnings: 1,
      currentOver: 0,
      lastSeq: 0,
    },
  });
}

async function seedDemoData(prisma) {
  const adminPasswordHash = await bcrypt.hash(
    process.env.SEED_ADMIN_PASSWORD || 'admin123',
    SALT_ROUNDS
  );
  const fanPasswordHash = await bcrypt.hash(
    process.env.SEED_FAN_PASSWORD || 'fan123',
    SALT_ROUNDS
  );

  const admin = await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.live' },
    update: {
      name: 'Match Admin',
      role: 'ADMIN',
      passwordHash: adminPasswordHash,
    },
    create: {
      email: 'admin@krikbuzz.live',
      name: 'Match Admin',
      role: 'ADMIN',
      passwordHash: adminPasswordHash,
    },
  });

  const fan = await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.live' },
    update: {
      name: 'Demo Fan',
      role: 'FAN',
      passwordHash: fanPasswordHash,
    },
    create: {
      email: 'fan@krikbuzz.live',
      name: 'Demo Fan',
      role: 'FAN',
      passwordHash: fanPasswordHash,
    },
  });

  const demoMatch = await ensureDemoMatch(prisma);

  return { admin, fan, demoMatch };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedDemoData(prisma)
    .then(({ admin, fan, demoMatch }) => {
      console.log('Seed completed:', {
        admin: { id: admin.id, email: admin.email, role: admin.role },
        fan: { id: fan.id, email: fan.email, role: fan.role },
        match: { id: demoMatch.id, title: demoMatch.title, status: demoMatch.status },
      });
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

module.exports = {
  ensureDemoMatch,
  seedDemoData,
};
