require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { getInningsRoster } = require('../src/services/rosters');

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

/**
 * Generates a realistic ball sequence strictly adhering to cricket rules:
 * - Two batters at the crease (striker & nonStriker)
 * - Strike rotation on odd runs and at end of over
 * - Bowler rotation (no bowler bowls consecutive overs)
 * - Wides/No-balls do not increment legal ball count
 */
function buildRuleCompliantBalls(matchId, innings, scriptedOvers) {
  const roster = getInningsRoster(matchId, innings);
  const lineup = roster.batters;
  const bowlers = roster.bowlers;

  let striker = lineup[0];
  let nonStriker = lineup[1];
  let nextBatterIdx = 2;

  const balls = [];

  for (let over = 0; over < scriptedOvers.length; over += 1) {
    const bowler = bowlers[over % bowlers.length];
    let legalInOver = 0;

    for (const ev of scriptedOvers[over]) {
      const isLegal = ev.isLegal !== false;
      if (isLegal) legalInOver += 1;

      const batter = striker;
      const ball = {
        innings,
        over,
        ballInOver: Math.max(1, legalInOver),
        isLegal,
        runs: ev.runs || 0,
        extras: ev.extras || 0,
        extraType: ev.extraType || null,
        isWicket: Boolean(ev.isWicket),
        batter,
        bowler,
        commentary: ev.commentary || `${over}.${Math.max(1, legalInOver)} ${bowler} to ${batter}, ${ev.runs || 0} run(s).`,
      };
      balls.push(ball);

      if (ball.isWicket) {
        if (nextBatterIdx < lineup.length) {
          striker = lineup[nextBatterIdx];
          nextBatterIdx += 1;
        }
      } else {
        const runningRuns =
          ball.extraType === 'B' || ball.extraType === 'LB' ? ball.extras : ball.runs;
        if (runningRuns % 2 === 1) {
          const tmp = striker;
          striker = nonStriker;
          nonStriker = tmp;
        }
      }

      if (isLegal && legalInOver === 6) {
        const tmp = striker;
        striker = nonStriker;
        nonStriker = tmp;
      }
    }
  }

  return balls;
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

  // 2. Active LIVE match: India vs England — 2nd T20I
  let indEngMatch = await prisma.match.findUnique({ where: { id: 'ind-eng-t20' } });
  if (!indEngMatch) {
    const indEngBalls = buildRuleCompliantBalls('ind-eng-t20', 1, [
      [
        { runs: 1, commentary: '0.1 Jaiswal tucks a sharp delivery into the leg side for a single.' },
        { runs: 4, commentary: '0.2 FOUR! Samson punches through cover with crisp timing.' },
        { runs: 0, commentary: '0.3 Dot ball, 148 kph thunderbolt beaten on the outside edge.' },
        { runs: 6, commentary: '0.4 SIX! Picked up effortlessly over deep square leg!' },
        { runs: 1, commentary: '0.5 Samson rotates strike with a dab to third man.' },
        { runs: 2, commentary: '0.6 Good running between the wickets for a brace.' },
      ],
      [
        { runs: 0, isWicket: true, commentary: '1.1 WICKET! Wood castles Samson with raw pace!' },
        { runs: 4, commentary: '1.2 FOUR! Trademark flick behind square by SKY.' },
      ],
    ]);

    indEngMatch = await prisma.match.create({
      data: {
        id: 'ind-eng-t20',
        title: 'India vs England — 2nd T20I',
        teamA: 'IND',
        teamB: 'ENG',
        status: 'LIVE',
        cycle: 1,
        currentInnings: 1,
        currentOver: 1,
        lastSeq: indEngBalls.length,
      },
    });

    for (let i = 0; i < indEngBalls.length; i += 1) {
      await prisma.ball.create({
        data: { matchId: indEngMatch.id, cycle: 1, seq: i + 1, ...indEngBalls[i] },
      });
    }
  }

  // 3. Fully COMPLETED 5-over match: Mumbai vs Chennai — IPL Classic
  // MI: 55/2 (5.0 ov) | CSK: 49/3 (5.0 ov) -> MI won by 6 runs
  const existingMiCsk = await prisma.match.findUnique({ where: { id: 'mi-csk-t20' } });
  const existingMiCskBalls = existingMiCsk
    ? await prisma.ball.count({ where: { matchId: 'mi-csk-t20' } })
    : 0;
  if (existingMiCsk && (existingMiCsk.status !== 'COMPLETED' || existingMiCskBalls === 0)) {
    await prisma.ball.deleteMany({ where: { matchId: 'mi-csk-t20' } });
    await prisma.match.delete({ where: { id: 'mi-csk-t20' } });
  }

  let miCskMatch = await prisma.match.findUnique({ where: { id: 'mi-csk-t20' } });
  if (!miCskMatch) {
    const miInnings1 = buildRuleCompliantBalls('mi-csk-t20', 1, [
      [
        { runs: 4, commentary: '0.1 FOUR! Rohit leans into a classic cover drive.' },
        { runs: 0, commentary: '0.2 Dot ball, hint of swing away from Rohit.' },
        { runs: 1, commentary: '0.3 Nudged to mid-on for a quick single.' },
        { runs: 6, commentary: '0.4 SIX! Kishan deposits it into the Wankhede stands!' },
        { runs: 0, commentary: '0.5 Solid defense back down the pitch.' },
        { runs: 2, commentary: '0.6 Guided past backward point for two.' },
      ],
      [
        { runs: 1, commentary: '1.1 Slingy yorker dug out by Rohit for one.' },
        { runs: 0, extras: 1, extraType: 'WD', isLegal: false, commentary: '1.1 Wide down the leg side.' },
        { runs: 0, isWicket: true, commentary: '1.2 WICKET! Kishan skies one to deep third!' },
        { runs: 4, commentary: '1.3 FOUR! SKY gets off the mark with a whip over mid-wicket.' },
        { runs: 1, commentary: '1.4 Pushed into the gap at cover.' },
        { runs: 6, commentary: '1.5 SIX! Trademark pull shot by Rohit over deep square!' },
        { runs: 1, commentary: '1.6 Keeps strike with a single to long-on.' },
      ],
      [
        { runs: 1, commentary: '2.1 Jadeja fires it flat, Rohit works it to square leg.' },
        { runs: 2, commentary: '2.2 SKY threads the gap at extra cover for two.' },
        { runs: 4, commentary: '2.3 FOUR! Swept cleanly behind square.' },
        { runs: 0, isWicket: true, commentary: '2.4 WICKET! Jadeja traps SKY lbw!' },
        { runs: 1, commentary: '2.5 Tilak Varma opens his account with a single.' },
        { runs: 0, commentary: '2.6 Sharp turn beats Rohit.' },
      ],
      [
        { runs: 2, commentary: '3.1 Tilak drives Ashwin into the deep for two.' },
        { runs: 1, commentary: '3.2 Worked to mid-wicket for one.' },
        { runs: 4, commentary: '3.3 FOUR! Rohit lofts Ashwin inside-out over extra cover!' },
        { runs: 1, commentary: '3.4 Single down to long-off.' },
        { runs: 0, commentary: '3.5 Carrom ball defended watchfully.' },
        { runs: 1, commentary: '3.6 Quick single to finish the 4th over.' },
      ],
      [
        { runs: 6, commentary: '4.1 SIX! Tilak launches Noor Ahmad over long-on!' },
        { runs: 1, commentary: '4.2 Rotates strike to deep mid-wicket.' },
        { runs: 0, extras: 1, extraType: 'NB', isLegal: false, commentary: '4.2 No-ball! Overstepped by the bowler.' },
        { runs: 2, commentary: '4.3 Free hit! Rohit muscles it to deep cover for two.' },
        { runs: 1, commentary: '4.4 Driven hard to long-off for one.' },
        { runs: 0, commentary: '4.5 Dot ball, clever wrong-un.' },
        { runs: 1, commentary: '4.6 Final ball tucked for one; MI finish on 55/2!' },
      ],
    ]);

    const cskInnings2 = buildRuleCompliantBalls('mi-csk-t20', 2, [
      [
        { runs: 4, commentary: '0.1 FOUR! Gaikwad clips Boult off his pads.' },
        { runs: 1, commentary: '0.2 Tapped to point for a quick single.' },
        { runs: 0, commentary: '0.3 Swing and a miss from Conway.' },
        { runs: 4, commentary: '0.4 FOUR! Conway creams a half-volley through cover.' },
        { runs: 1, commentary: '0.5 Single to fine leg.' },
        { runs: 0, commentary: '0.6 Good length, defended solidly.' },
      ],
      [
        { runs: 1, commentary: '1.1 Bumrah starts with a sharp yorker, Conway digs out one.' },
        { runs: 0, isWicket: true, commentary: '1.2 WICKET! Bumrah cleans up Gaikwad!' },
        { runs: 2, commentary: '1.3 Tripathi flicks off his hips for two.' },
        { runs: 1, commentary: '1.4 Dabbed to third man for one.' },
        { runs: 0, extras: 1, extraType: 'WD', isLegal: false, commentary: '1.4 Wide outside off.' },
        { runs: 4, commentary: '1.5 FOUR! Conway punches past mid-off.' },
        { runs: 1, commentary: '1.6 Single to end a testing Bumrah over.' },
      ],
      [
        { runs: 6, commentary: '2.1 SIX! Conway deposits Chahar over deep mid-wicket!' },
        { runs: 1, commentary: '2.2 Rotates strike to long-on.' },
        { runs: 0, isWicket: true, commentary: '2.3 WICKET! Tripathi holes out to deep square leg!' },
        { runs: 1, commentary: '2.4 Shivam Dube gets off the mark.' },
        { runs: 2, commentary: '2.5 Conway runs hard for two.' },
        { runs: 0, commentary: '2.6 Dot ball to end the 3rd over.' },
      ],
      [
        { runs: 4, commentary: '3.1 FOUR! Dube muscled Pandya down the ground!' },
        { runs: 1, commentary: '3.2 Single to deep cover.' },
        { runs: 0, isWicket: true, commentary: '3.3 WICKET! Pandya removes Conway!' },
        { runs: 1, commentary: '3.4 Jadeja nudges to square leg for one.' },
        { runs: 2, commentary: '3.5 Dube pulls to deep mid-wicket for two.' },
        { runs: 1, commentary: '3.6 Keeps strike for the final over.' },
      ],
      [
        { runs: 1, commentary: '4.1 Santner bowls tight, Dube takes one.' },
        { runs: 2, commentary: '4.2 Jadeja sweeps behind square for two.' },
        { runs: 4, commentary: '4.3 FOUR! Jadeja finds the boundary at deep point!' },
        { runs: 0, commentary: '4.4 Crucial dot ball!' },
        { runs: 1, commentary: '4.5 Single to long-on; 8 needed off the last ball.' },
        { runs: 1, commentary: '4.6 Only a single! MI win by 6 runs!' },
      ],
    ]);

    const allMiCskBalls = [...miInnings1, ...cskInnings2];

    miCskMatch = await prisma.match.create({
      data: {
        id: 'mi-csk-t20',
        title: 'Mumbai vs Chennai — IPL Classic',
        teamA: 'MI',
        teamB: 'CSK',
        status: 'COMPLETED',
        cycle: 1,
        currentInnings: 2,
        currentOver: 5,
        lastSeq: allMiCskBalls.length,
      },
    });

    for (let i = 0; i < allMiCskBalls.length; i += 1) {
      await prisma.ball.create({
        data: { matchId: miCskMatch.id, cycle: 1, seq: i + 1, ...allMiCskBalls[i] },
      });
    }
  }

  return { admin, fan, demoMatch, indEngMatch, miCskMatch };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedDemoData(prisma)
    .then(({ admin, fan, demoMatch, indEngMatch, miCskMatch }) => {
      console.log('Seed completed:', {
        admin: { id: admin.id, email: admin.email, role: admin.role },
        fan: { id: fan.id, email: fan.email, role: fan.role },
        matches: [demoMatch.id, indEngMatch.id, miCskMatch.id],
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
  buildRuleCompliantBalls,
};
