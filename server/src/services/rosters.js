const OVERS_PER_INNINGS_BY_MATCH = {
  demo: 3,
  'ind-eng-t20': 5,
  'mi-csk-t20': 5,
};

const MATCH_ROSTERS = {
  demo: {
    1: {
      team: 'IND',
      batters: [
        'R. Sharma',
        'S. Gill',
        'V. Kohli',
        'S. Yadav',
        'R. Pant',
        'H. Pandya',
        'R. Jadeja',
        'A. Patel',
        'K. Yadav',
        'J. Bumrah',
        'M. Siraj',
      ],
      bowlers: ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell'],
    },
    2: {
      team: 'AUS',
      batters: [
        'T. Head',
        'M. Marsh',
        'S. Smith',
        'G. Maxwell',
        'M. Stoinis',
        'T. David',
        'M. Wade',
        'P. Cummins',
        'M. Starc',
        'A. Zampa',
        'J. Hazlewood',
      ],
      bowlers: ['J. Bumrah', 'M. Siraj', 'H. Pandya', 'R. Jadeja', 'K. Yadav'],
    },
  },
  'ind-eng-t20': {
    1: {
      team: 'IND',
      batters: [
        'Y. Jaiswal',
        'S. Samson',
        'S. Yadav',
        'T. Varma',
        'H. Pandya',
        'R. Singh',
        'A. Patel',
        'W. Sundar',
        'A. Singh',
        'V. Chakravarthy',
        'M. Shami',
      ],
      bowlers: ['J. Archer', 'M. Wood', 'B. Carse', 'A. Rashid', 'L. Livingstone'],
    },
    2: {
      team: 'ENG',
      batters: [
        'P. Salt',
        'B. Duckett',
        'J. Buttler',
        'H. Brook',
        'L. Livingstone',
        'J. Bethell',
        'J. Overton',
        'B. Carse',
        'J. Archer',
        'A. Rashid',
        'M. Wood',
      ],
      bowlers: ['A. Singh', 'M. Shami', 'H. Pandya', 'A. Patel', 'V. Chakravarthy'],
    },
  },
  'mi-csk-t20': {
    1: {
      team: 'MI',
      batters: [
        'R. Sharma',
        'I. Kishan',
        'S. Yadav',
        'T. Varma',
        'H. Pandya',
        'T. David',
        'N. Dhir',
        'M. Santner',
        'D. Chahar',
        'T. Boult',
        'J. Bumrah',
      ],
      bowlers: ['K. Ahmed', 'M. Pathirana', 'R. Jadeja', 'R. Ashwin', 'N. Ahmad'],
    },
    2: {
      team: 'CSK',
      batters: [
        'R. Gaikwad',
        'D. Conway',
        'R. Tripathi',
        'S. Dube',
        'R. Jadeja',
        'S. Curran',
        'MS Dhoni',
        'R. Ashwin',
        'N. Ahmad',
        'K. Ahmed',
        'M. Pathirana',
      ],
      bowlers: ['T. Boult', 'J. Bumrah', 'D. Chahar', 'H. Pandya', 'M. Santner'],
    },
  },
};

function getMatchOversLimit(matchId) {
  return OVERS_PER_INNINGS_BY_MATCH[matchId] || 3;
}

function getInningsRoster(matchId, innings = 1) {
  const matchRoster = MATCH_ROSTERS[matchId] || MATCH_ROSTERS.demo;
  return matchRoster[innings === 2 ? 2 : 1];
}

module.exports = {
  OVERS_PER_INNINGS_BY_MATCH,
  MATCH_ROSTERS,
  getMatchOversLimit,
  getInningsRoster,
};
