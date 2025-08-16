// game.js
const state = require('./gameState')


function createDeck() {
  const suits = ['♠', '♥', '♦', '♣'];
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  return suits.flatMap(suit => ranks.map(rank => rank + suit));
}

function shuffle(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function rankValue(card) {
  const rank = card.slice(0, -1); // Remove suit
  const map = {
    'J': 11,
    'Q': 12,
    'K': 13,
    'A': 14
  };
  return map[rank] || parseInt(rank, 10);
}

function topOfPile(pile) {
  if (!Array.isArray(state.pile) || state.pile.length === 0) return null;
  return pile[state.pile.length - 1];
}

function validPlay(card, pile) {
  const topCard = topOfPile(pile);

  // If pile is empty → any card can be played
  if (!topCard) return true;

  const rank = card.slice(0, -1);
  const topRank = topCard.slice(0, -1);

  // Special card rules
  if (['2', '3', '10'].includes(rank)) return true; // Wilds
  if (topRank === '2') return true; // Can play anything after a 2

  // Normal rule: must be >= top card
  return rankValue(card) >= rankValue(topCard);
}

function checkBurn(pile) {
  if (!Array.isArray(state.pile) || state.pile.length < 4) return false;
  const lastFourRanks = state.pile.slice(-4).map(c => c.slice(0, -1));
  return new Set(lastFourRanks).size === 1; // All same rank
}

module.exports = {
  createDeck,
  shuffle,
  rankValue,
  topOfPile,
  validPlay,
  checkBurn
};
